import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { listen, UnlistenFn } from '@tauri-apps/api/event';
import useCompressionStore from '@/store/compression';
import useSettingsStore from '@/store/settings';
import { ICompressor } from './compressor';
import { humanSize } from './fs';
import { correctFloat } from '.';

export interface VideoInfo {
  duration: number;
  width: number;
  height: number;
  fps: number;
  audio: string[];
  hdr: boolean;
}
export interface VideoProgress {
  fraction: number;
  seconds: number;
  speed: number;
  remaining: number | null;
}
interface VideoOutput {
  path: string;
  bytes: number;
  elapsed: number;
  log: string;
}
interface VideoJob {
  id: string;
  path: string;
  status: string;
  input_bytes: number;
  progress: VideoProgress;
  info?: VideoInfo;
  thumbnail?: string;
  output?: VideoOutput;
  error?: string;
}
export const videoTime = (seconds: number) => {
  const value = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
};
const activeRequests = new Map<string, FileInfo>();
const cancellationRequests = new Set<string>();

// Check only the incoming paths against durable output records, without loading all history.
export async function excludeVideoOutputs(paths: string[]): Promise<string[]> {
  if (!paths.some((path) => /\.mp4$/i.test(path))) return paths;
  return invoke<string[]>('ipc_filter_video_inputs', { paths });
}

export function requestVideoPreview(path: string) {
  let requestId: string | undefined;
  let cancelled = false;
  const cancel = () => {
    cancelled = true;
    if (requestId) void invoke('ipc_cancel_video_preview', { requestId }).catch(console.error);
  };
  // Register first: cancelling before registration resolves must also cancel the future work.
  const promise = invoke<string>('ipc_prepare_video_preview').then(async (id) => {
    requestId = id;
    if (cancelled) {
      await invoke('ipc_cancel_video_preview', { requestId });
      return null;
    }
    try {
      return await invoke<{ info: VideoInfo; thumbnail?: string }>('ipc_video_preview', {
        path,
        requestId,
      });
    } finally {
      cancel();
    }
  });
  return { promise, cancel };
}

export const cancelVideo = (path: string) => {
  if (activeRequests.has(path)) cancellationRequests.add(path);
  return invoke('ipc_cancel_video', { path });
};

export function applyJob(file: FileInfo, job: VideoJob) {
  if (job.input_bytes > 0) {
    file.bytesSize = job.input_bytes;
    file.formattedBytesSize = humanSize(job.input_bytes);
  }
  file.videoPhase = job.status;
  file.videoProgress = job.progress;
  file.videoInfo = job.info || file.videoInfo;
  file.status =
    job.status === 'ready'
      ? ICompressor.Status.Pending
      : job.status === 'pending'
        ? ICompressor.Status.Processing
        : (job.status as ICompressor.Status);
  file.errorMessage = job.error || '';
  if (job.output) {
    file.outputPath = job.output.path;
    file.compressedBytesSize = job.output.bytes;
    file.compressedDiskSize = job.output.bytes;
    file.formattedCompressedBytesSize = humanSize(job.output.bytes);
    file.compressRate = `${correctFloat(Math.abs(1 - job.output.bytes / Math.max(1, file.bytesSize)) * 100)}%`;
  }
}

export async function compressVideo(file: FileInfo): Promise<ICompressor.ResultItem> {
  if (activeRequests.has(file.path)) throw new Error('此视频已经在压缩队列中。');
  const { eventEmitter } = useCompressionStore.getState();
  const state = useSettingsStore.getState();
  const { video_preset, video_output_folder } = state;
  // Per-file settings fully replace the batch settings when present.
  const custom = file.videoSettings;
  const settings = custom
    ? {
        container: custom.container ?? state.video_container,
        codec: custom.codec ?? state.video_codec,
        quality_mode: custom.quality_mode ?? state.video_quality_mode,
        crf: custom.crf ?? state.video_crf,
        bitrate_kbps: custom.bitrate_kbps ?? state.video_bitrate_kbps,
        framerate: custom.framerate ?? state.video_framerate,
        resolution: custom.resolution ?? state.video_resolution,
        rotation: custom.rotation ?? state.video_rotation,
        aspect: custom.aspect ?? state.video_aspect,
        crop_position: custom.crop_position,
        audio: custom.audio ?? state.video_audio,
        speed: custom.speed ?? state.video_speed,
        custom_args: custom.custom_args ?? state.video_custom_args,
      }
    : {
        container: state.video_container,
        codec: state.video_codec,
        quality_mode: state.video_quality_mode,
        crf: state.video_crf,
        bitrate_kbps: state.video_bitrate_kbps,
        framerate: state.video_framerate,
        resolution: state.video_resolution,
        rotation: state.video_rotation,
        aspect: state.video_aspect,
        audio: state.video_audio,
        speed: state.video_speed,
        custom_args: state.video_custom_args,
      };
  activeRequests.set(file.path, file);
  cancellationRequests.delete(file.path);
  file.status = ICompressor.Status.Processing;
  file.videoPhase = 'submitting';
  file.errorMessage = '';
  file.videoProgress = { fraction: 0, seconds: 0, speed: 0, remaining: null };
  eventEmitter.emit('update_file_item', file.path);
  let unlisten: UnlistenFn | undefined;
  try {
    unlisten = await listenVideoJobs();
    if (cancellationRequests.has(file.path)) {
      file.videoPhase = 'cancelled';
      throw new Error('已取消，未完成的文件已清理。');
    }
    const output = await invoke<VideoOutput>('ipc_compress_video', {
      path: file.path,
      preset: video_preset,
      settings,
      directory: video_output_folder || null,
      watchVersion: file.watchVersion || null,
    });
    applyJob(file, {
      id: file.id,
      path: file.path,
      input_bytes: file.bytesSize,
      status: 'completed',
      progress: { fraction: 1, seconds: file.videoInfo?.duration || 0, speed: 0, remaining: 0 },
      output,
    });
    return {
      input_path: file.path,
      input_size: file.bytesSize,
      output_path: output.path,
      output_size: output.bytes,
      compression_rate: 1 - output.bytes / Math.max(1, file.bytesSize),
      output_converted_path: '',
      original_temp_path: '',
      original_temp_converted_path: '',
      available_compress_rate: true,
      hash: '',
      ssim: 0,
    };
  } catch (error) {
    if (file.watchVersion && String(error) === 'PICSHARP_WATCH_INPUT_CHANGED') {
      file.status = ICompressor.Status.Cancelled;
      file.videoPhase = 'cancelled';
      return { input_path: file.path, skipped: true } as ICompressor.ResultItem;
    }
    file.status =
      file.videoPhase === 'cancelled' || cancellationRequests.has(file.path)
        ? ICompressor.Status.Cancelled
        : ICompressor.Status.Failed;
    file.videoPhase = file.status;
    file.errorMessage = String(error);
    throw error;
  } finally {
    activeRequests.delete(file.path);
    cancellationRequests.delete(file.path);
    unlisten?.();
    eventEmitter.emit('update_file_item', file.path);
  }
}

export async function restoreVideoHistory(): Promise<FileInfo[]> {
  const jobs = await invoke<VideoJob[]>('ipc_video_history');
  return jobs.map((job) => {
    const file: FileInfo = {
      id: job.id,
      mediaType: 'video',
      path: job.path,
      name: job.path.split(/[/\\]/).pop(),
      parentDir: job.path.replace(/[/\\][^/\\]+$/, ''),
      assetPath: convertFileSrc(job.path),
      ext: job.path.split('.').pop().toLowerCase(),
      mimeType: 'video/*',
      bytesSize: job.input_bytes,
      diskSize: job.input_bytes,
      formattedBytesSize: humanSize(job.input_bytes),
      formattedDiskSize: humanSize(job.input_bytes),
      compressedBytesSize: 0,
      compressedDiskSize: 0,
      formattedCompressedBytesSize: '',
      formattedCompressedDiskSize: '',
      compressRate: '',
      outputPath: '',
      originalTempPath: '',
      originalTempPathConverted: '',
      ssim: 0,
      status: ICompressor.Status.Pending,
    };
    applyJob(file, job);
    return file;
  });
}

let jobListener: Promise<UnlistenFn> | undefined;
let listenerUsers = 0;

// The page and all queued jobs share one native event subscription.
export async function listenVideoJobs(): Promise<UnlistenFn> {
  listenerUsers += 1;
  const listening = (jobListener ??= listen<VideoJob>('video-job', ({ payload }) => {
    const { fileMap, eventEmitter } = useCompressionStore.getState();
    const targets = new Set([activeRequests.get(payload.path), fileMap.get(payload.path)]);
    for (const file of targets) {
      if (file?.mediaType === 'video') applyJob(file, payload);
    }
    if (['completed', 'failed', 'cancelled'].includes(payload.status)) {
      useCompressionStore.getState().trimWatchHistory();
    }
    if (payload.status === 'pending' && cancellationRequests.has(payload.path)) {
      void invoke('ipc_cancel_video', { path: payload.path }).catch(console.error);
    }
    eventEmitter.emit('update_file_item', payload.path);
  }));
  let unlisten: UnlistenFn;
  try {
    unlisten = await listening;
  } catch (error) {
    if (--listenerUsers === 0 && jobListener === listening) jobListener = undefined;
    throw error;
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--listenerUsers === 0 && jobListener === listening) {
      jobListener = undefined;
      unlisten();
    }
  };
}

/**
 * Builds a representative ffmpeg command from the current video settings,
 * mirroring the argument assembly in src-tauri/src/video/engine.rs. The
 * actual command is constructed per input file at compression time.
 */
export function buildVideoCommandPreview(settings: {
  container: string;
  codec: string;
  quality_mode: string;
  crf: number;
  bitrate_kbps: number;
  framerate: number;
  resolution: string;
  rotation?: string;
  aspect?: string;
  crop_position?: [number, number];
  audio: string;
  speed: string;
  custom_args: string;
}): string {
  const parts: string[] = ['ffmpeg', '-i', '输入视频'];
  if (settings.custom_args.trim()) {
    // Custom args replace every generated argument.
    parts.push(...settings.custom_args.trim().split(/\s+/));
    parts.push(`输出视频.${settings.container || 'mp4'}`);
    return parts.join(' ');
  }
  const speed = settings.speed === 'slow' ? 0 : settings.speed === 'fast' ? 2 : 1;
  const bitrate = `${settings.bitrate_kbps}k`;
  switch (settings.codec) {
    case 'h264':
    case 'hevc':
      parts.push('-c:v', settings.codec === 'h264' ? 'libx264' : 'libx265');
      parts.push('-preset', ['slow', 'medium', 'fast'][speed]);
      if (settings.quality_mode === 'bitrate') parts.push('-b:v', bitrate);
      else parts.push('-crf', String(settings.crf));
      parts.push('-pix_fmt', 'yuv420p');
      break;
    case 'vp9':
      parts.push('-c:v', 'libvpx-vp9', '-deadline', 'good', '-cpu-used', ['2', '4', '5'][speed]);
      if (settings.quality_mode === 'bitrate') parts.push('-b:v', bitrate);
      else parts.push('-crf', String(settings.crf), '-b:v', '0');
      parts.push('-pix_fmt', 'yuv420p', '-row-mt', '1');
      break;
    default:
      parts.push('-c:v', 'libsvtav1', '-preset', ['4', '6', '9'][speed]);
      if (settings.quality_mode === 'bitrate') parts.push('-b:v', bitrate);
      else parts.push('-crf', String(settings.crf));
      parts.push('-pix_fmt', 'yuv420p10le', '-svtav1-params', 'lp=3');
      break;
  }
  const filters: string[] = [];
  if (settings.rotation === '90') filters.push('transpose=1');
  else if (settings.rotation === '180') filters.push('transpose=1,transpose=1');
  else if (settings.rotation === '270') filters.push('transpose=2');
  const fractions: Record<string, [string, string]> = {
    '16:9': ['16/9', '9/16'],
    '9:16': ['9/16', '16/9'],
    '1:1': ['1', '1'],
    '4:3': ['4/3', '3/4'],
    '3:4': ['3/4', '4/3'],
  };
  if (fractions[settings.aspect || '']) {
    const [a, inv] = fractions[settings.aspect];
    const geometry = `crop=min(iw\\,ih*${a}):min(iw*${inv}\\,ih)`;
    const position = settings.crop_position?.map((value) =>
      Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.5,
    );
    filters.push(position ? `${geometry}:(in_w-out_w)*${position[0]}:(in_h-out_h)*${position[1]}` : geometry);
  }
  const targets: Record<string, number> = { '1080p': 1080, '720p': 720, '480p': 480 };
  if (targets[settings.resolution]) {
    const target = targets[settings.resolution];
    filters.push(
      `scale=trunc(min(1\,${target}/min(iw\,ih))*iw/2)*2:trunc(min(1\,${target}/min(iw\,ih))*ih/2)*2`,
    );
  }
  if (filters.length) parts.push('-vf', filters.join(','));
  if (settings.audio === 'mute') {
    parts.push('-an');
  } else {
    const webm = settings.container === 'webm';
    const [encoder, audioBitrate] =
      settings.audio === 'aac192'
        ? webm
          ? ['libopus', '160k']
          : ['aac', '192k']
        : settings.audio === 'aac128'
          ? webm
            ? ['libopus', '96k']
            : ['aac', '128k']
          : webm
            ? ['libopus', '128k']
            : ['aac', '192k'];
    parts.push('-c:a:0', encoder, '-b:a:0', audioBitrate);
  }
  if (settings.framerate > 0) parts.push('-r', String(settings.framerate));
  else parts.push('-fps_mode', 'passthrough');
  if (settings.container === 'mp4' || settings.container === 'mov') {
    parts.push('-movflags', '+faststart');
  }
  if (settings.custom_args.trim()) parts.push(...settings.custom_args.trim().split(/\s+/));
  parts.push(`输出视频.${settings.container || 'mp4'}`);
  return parts.join(' ');
}
