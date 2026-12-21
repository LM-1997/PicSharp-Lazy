import {
  SettingsKey,
  VideoContainer,
  VideoCodec,
  VideoQualityMode,
  VideoResolution,
  VideoRotation,
  VideoAspect,
  VideoAudio,
  VideoSpeed,
} from '@/constants';

interface PlatformPreset {
  value: string;
  legacyPreset: 'compact' | 'balanced' | 'compatible';
  settings: {
    container: VideoContainer;
    codec: VideoCodec;
    quality_mode: VideoQualityMode;
    crf: number;
    bitrate_kbps: number;
    framerate: number;
    resolution: VideoResolution;
    rotation: VideoRotation;
    aspect: VideoAspect;
    audio: VideoAudio;
    speed: VideoSpeed;
  };
}

/** Platform quick-fill bundles; labels resolve via i18n by value. */
export const VIDEO_PLATFORM_PRESETS = [
  {
    value: 'douyin',
    legacyPreset: 'compatible',
    settings: {
      container: VideoContainer.Mp4,
      codec: VideoCodec.H264,
      quality_mode: VideoQualityMode.Crf,
      crf: 23,
      bitrate_kbps: 4000,
      framerate: 30,
      resolution: VideoResolution.P1080,
      rotation: VideoRotation.R0,
      aspect: VideoAspect.Source,
      audio: VideoAudio.Aac128,
      speed: VideoSpeed.Medium,
    },
  },
  {
    value: 'xhs',
    legacyPreset: 'compatible',
    settings: {
      container: VideoContainer.Mp4,
      codec: VideoCodec.H264,
      quality_mode: VideoQualityMode.Crf,
      crf: 25,
      bitrate_kbps: 3000,
      framerate: 30,
      resolution: VideoResolution.P1080,
      rotation: VideoRotation.R0,
      aspect: VideoAspect.Source,
      audio: VideoAudio.Aac128,
      speed: VideoSpeed.Medium,
    },
  },
  {
    value: 'bili',
    legacyPreset: 'compatible',
    settings: {
      container: VideoContainer.Mp4,
      codec: VideoCodec.H264,
      quality_mode: VideoQualityMode.Crf,
      crf: 23,
      bitrate_kbps: 5000,
      framerate: 30,
      resolution: VideoResolution.P1080,
      rotation: VideoRotation.R0,
      aspect: VideoAspect.Source,
      audio: VideoAudio.Aac192,
      speed: VideoSpeed.Medium,
    },
  },
  {
    value: 'wechat',
    legacyPreset: 'compatible',
    settings: {
      container: VideoContainer.Mp4,
      codec: VideoCodec.H264,
      quality_mode: VideoQualityMode.Bitrate,
      crf: 28,
      bitrate_kbps: 1000,
      framerate: 30,
      resolution: VideoResolution.P720,
      rotation: VideoRotation.R0,
      aspect: VideoAspect.Source,
      audio: VideoAudio.Aac128,
      speed: VideoSpeed.Fast,
    },
  },
  {
    value: 'kuaishou',
    legacyPreset: 'compatible',
    settings: {
      container: VideoContainer.Mp4,
      codec: VideoCodec.H264,
      quality_mode: VideoQualityMode.Bitrate,
      crf: 23,
      bitrate_kbps: 4000,
      framerate: 30,
      resolution: VideoResolution.P1080,
      rotation: VideoRotation.R0,
      aspect: VideoAspect.Source,
      audio: VideoAudio.Aac128,
      speed: VideoSpeed.Medium,
    },
  },
  {
    value: 'weibo',
    legacyPreset: 'compatible',
    settings: {
      container: VideoContainer.Mp4,
      codec: VideoCodec.H264,
      quality_mode: VideoQualityMode.Bitrate,
      crf: 25,
      bitrate_kbps: 2000,
      framerate: 30,
      resolution: VideoResolution.P1080,
      rotation: VideoRotation.R0,
      aspect: VideoAspect.Source,
      audio: VideoAudio.Aac128,
      speed: VideoSpeed.Fast,
    },
  },
  {
    value: 'xigua',
    legacyPreset: 'compatible',
    settings: {
      container: VideoContainer.Mp4,
      codec: VideoCodec.H264,
      quality_mode: VideoQualityMode.Bitrate,
      crf: 23,
      bitrate_kbps: 3000,
      framerate: 30,
      resolution: VideoResolution.P1080,
      rotation: VideoRotation.R0,
      aspect: VideoAspect.Source,
      audio: VideoAudio.Aac192,
      speed: VideoSpeed.Medium,
    },
  },
  {
    value: 'youtube',
    legacyPreset: 'compatible',
    settings: {
      container: VideoContainer.Mp4,
      codec: VideoCodec.H264,
      quality_mode: VideoQualityMode.Bitrate,
      crf: 20,
      bitrate_kbps: 8000,
      framerate: 0,
      resolution: VideoResolution.P1080,
      rotation: VideoRotation.R0,
      aspect: VideoAspect.Source,
      audio: VideoAudio.Aac192,
      speed: VideoSpeed.Medium,
    },
  },
  {
    value: 'compact',
    legacyPreset: 'compact',
    settings: {
      container: VideoContainer.Mp4,
      codec: VideoCodec.Av1,
      quality_mode: VideoQualityMode.Crf,
      crf: 47,
      bitrate_kbps: 2000,
      framerate: 0,
      resolution: VideoResolution.Source,
      rotation: VideoRotation.R0,
      aspect: VideoAspect.Source,
      audio: VideoAudio.Auto,
      speed: VideoSpeed.Medium,
    },
  },
  {
    value: 'balanced',
    legacyPreset: 'balanced',
    settings: {
      container: VideoContainer.Mp4,
      codec: VideoCodec.Av1,
      quality_mode: VideoQualityMode.Crf,
      crf: 35,
      bitrate_kbps: 2000,
      framerate: 0,
      resolution: VideoResolution.Source,
      rotation: VideoRotation.R0,
      aspect: VideoAspect.Source,
      audio: VideoAudio.Auto,
      speed: VideoSpeed.Medium,
    },
  },
  {
    value: 'compatible',
    legacyPreset: 'compatible',
    settings: {
      container: VideoContainer.Mp4,
      codec: VideoCodec.H264,
      quality_mode: VideoQualityMode.Crf,
      crf: 28,
      bitrate_kbps: 2000,
      framerate: 0,
      resolution: VideoResolution.Source,
      rotation: VideoRotation.R0,
      aspect: VideoAspect.Source,
      audio: VideoAudio.Auto,
      speed: VideoSpeed.Slow,
    },
  },
] as const satisfies readonly PlatformPreset[];

export const VIDEO_PRESET_SETTING_KEYS = {
  container: SettingsKey.VideoContainer,
  codec: SettingsKey.VideoCodec,
  quality_mode: SettingsKey.VideoQualityMode,
  crf: SettingsKey.VideoCrf,
  bitrate_kbps: SettingsKey.VideoBitrateKbps,
  framerate: SettingsKey.VideoFramerate,
  resolution: SettingsKey.VideoResolution,
  rotation: SettingsKey.VideoRotation,
  aspect: SettingsKey.VideoAspect,
  audio: SettingsKey.VideoAudio,
  speed: SettingsKey.VideoSpeed,
} as const;
