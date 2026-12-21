import { CompressionOutputMode, CompressionType, SettingsKey } from '@/constants';
import useAppStore from '@/store/app';
import useCompressionStore from '@/store/compression';
import useSettingsStore from '@/store/settings';
import { convertFileSrc } from '@tauri-apps/api/core';
import type { ICompressor } from './compressor';

export interface ImageExportSpec {
  id: string;
  name?: string;
  width: number;
  height: number;
  fit: 'cover' | 'contain' | 'fill';
  format?: 'png' | 'source' | 'jpeg' | 'webp';
  cropPosition?: [number, number];
  zoom?: number;
  background?: string;
}

export interface ImageExportResult {
  id: string;
  status: 'completed' | 'failed';
  outputPath?: string;
  error?: string;
  size?: number;
}

const running = new WeakMap<FileInfo, Set<string>>();
const attempted = new WeakMap<FileInfo, ImageExportSpec[]>();

export function imageSpecsFor(file: FileInfo): ImageExportSpec[] {
  const state = useSettingsStore.getState();
  const configured = file.imageExportSpecs ?? useCompressionStore.getState().imageExportSpecs;
  if (configured?.length) return configured;
  if (state[SettingsKey.CompressionImageOutputFormat] !== 'png') return [];
  const custom = file.customSettings;
  const resize = custom?.resizeEnable ?? state[SettingsKey.CompressionResizeEnable];
  const [width, height] = resize
    ? custom?.resizeDimensions ?? state[SettingsKey.CompressionResizeDimensions]
    : [0, 0];
  const fit = custom?.resizeFit ?? state[SettingsKey.CompressionResizeFit];
  return [{ id: 'default', width, height, fit: fit === 'contain' || fit === 'fill' ? fit : 'cover', format: 'png', cropPosition: custom?.cropPosition }];
}

async function exportOne(file: FileInfo, spec: ImageExportSpec): Promise<ImageExportResult> {
  const state = useSettingsStore.getState();
  const domain = useAppStore.getState().sidecar?.origin;
  const outputMode = file.customSettings?.outputMode ?? state[SettingsKey.CompressionOutput];
  const directory = outputMode === CompressionOutputMode.SaveToNewFolder
    ? file.customSettings?.saveToFolder ?? state[SettingsKey.CompressionOutputSaveToFolder]
    : undefined;
  if (!domain) throw new Error('Image service is unavailable');
  if (outputMode === CompressionOutputMode.SaveToNewFolder && !directory) throw new Error('Missing image output directory');
  const response = await fetch(`${domain}/api/image-export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      inputPath: file.path,
      outputDirectory: directory,
      watchVersion: file.watchVersion,
      keepMetadata: state[SettingsKey.CompressionKeepMetadata],
      lossless: (file.customSettings?.compressionType ?? state[SettingsKey.CompressionType]) === CompressionType.Lossless,
      spec: { ...spec, format: spec.format ?? state[SettingsKey.CompressionImageOutputFormat] ?? 'png' },
      watermark: {
        watermark_type: state[SettingsKey.CompressionWatermarkType],
        watermark_position: state[SettingsKey.CompressionWatermarkPosition],
        watermark_text: state[SettingsKey.CompressionWatermarkText],
        watermark_text_color: state[SettingsKey.CompressionWatermarkTextColor],
        watermark_font_size: state[SettingsKey.CompressionWatermarkFontSize],
        watermark_image_path: state[SettingsKey.CompressionWatermarkImagePath],
        watermark_image_opacity: state[SettingsKey.CompressionWatermarkImageOpacity],
        watermark_image_scale: state[SettingsKey.CompressionWatermarkImageScale],
      },
    }),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.err_msg || response.statusText);
  return { id: spec.id, status: 'completed', outputPath: body.outputPath, size: body.size };
}

async function runSpec(file: FileInfo, spec: ImageExportSpec) {
  const active = running.get(file) ?? new Set<string>();
  if (active.has(spec.id)) return;
  active.add(spec.id);
  running.set(file, active);
  let result: ImageExportResult;
  try {
    result = await exportOne(file, spec);
  } catch (error) {
    result = { id: spec.id, status: 'failed', error: error instanceof Error ? error.message : String(error) };
  } finally {
    active.delete(spec.id);
  }
  const results = file.imageExportResults ?? [];
  const index = results.findIndex((item) => item.id === spec.id);
  file.imageExportResults = index === -1 ? [...results, result] : results.map((item, i) => i === index ? result : item);
  useCompressionStore.getState().eventEmitter.emit('update_file_item', file.path);
}

export async function exportImageSpecs(file: FileInfo, specs: ImageExportSpec[]): Promise<ICompressor.ResultItem> {
  attempted.set(file, specs);
  file.imageExportResults = [];
  for (const spec of specs) await runSpec(file, spec);
  const first = file.imageExportResults.find((result) => result.status === 'completed');
  if (!first) throw { input_path: file.path, error: file.imageExportResults[0]?.error ?? 'Image export failed' };
  return {
    input_path: file.path, input_size: file.bytesSize, output_path: first.outputPath,
    output_size: first.size, compression_rate: 1 - first.size / Math.max(1, file.bytesSize),
    output_converted_path: '', original_temp_path: '', original_temp_converted_path: '',
    available_compress_rate: true, hash: '', ssim: 0,
  };
}

export async function retryImageExport(file: FileInfo, specId: string): Promise<void> {
  const spec = (attempted.get(file) ?? imageSpecsFor(file)).find((item) => item.id === specId);
  if (!spec || !file.imageExportResults?.some((result) => result.id === specId && result.status === 'failed')) return;
  await runSpec(file, spec);
  const output = file.imageExportResults.find((result) => result.id === specId);
  if (output?.status === 'completed') {
    if (!file.outputPath) {
      file.outputPath = output.outputPath;
      file.assetPath = convertFileSrc(output.outputPath);
    }
    file.status = 'completed' as FileInfo['status'];
    if (file.imageExportResults.every((item) => item.status === 'completed')) file.errorMessage = undefined;
    useCompressionStore.getState().eventEmitter.emit('update_file_item', file.path);
  }
}
