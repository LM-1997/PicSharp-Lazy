export const SETTINGS_FILE_NAME = 'settings.json';

export const DEFAULT_SETTINGS_FILE_NAME = 'settings.default.json';

export const VALID_TINYPNG_IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'avif'];

export const VALID_IMAGE_EXTS = [...VALID_TINYPNG_IMAGE_EXTS, 'svg', 'gif', 'tiff', 'tif'];

export const VALID_VIDEO_EXTS = [
  'mp4',
  'mov',
  'm4v',
  'mkv',
  'webm',
  'avi',
  'mpg',
  'mpeg',
  'mts',
  'm2ts',
  'ts',
  'wmv',
  'flv',
  '3gp',
  'ogv',
];
export const VALID_MEDIA_EXTS = [...VALID_IMAGE_EXTS, ...VALID_VIDEO_EXTS];
export type VideoPreset = 'compact' | 'balanced' | 'compatible';

export enum VideoContainer {
  Mp4 = 'mp4',
  Mov = 'mov',
  Mkv = 'mkv',
  Webm = 'webm',
}

export enum VideoCodec {
  H264 = 'h264',
  Hevc = 'hevc',
  Av1 = 'av1',
  Vp9 = 'vp9',
}

export enum VideoQualityMode {
  Crf = 'crf',
  Bitrate = 'bitrate',
}

export enum VideoResolution {
  Source = 'source',
  P2160 = '2160p',
  P1440 = '1440p',
  P1080 = '1080p',
  P720 = '720p',
  P480 = '480p',
}

export enum VideoRotation {
  R0 = '0',
  R90 = '90',
  R180 = '180',
  R270 = '270',
}

export enum VideoAspect {
  Source = 'source',
  Landscape = '16:9',
  Portrait = '9:16',
  Square = '1:1',
  Classic = '4:3',
  PortraitClassic = '3:4',
}

export enum VideoAudio {
  Auto = 'auto',
  Aac192 = 'aac192',
  Aac128 = 'aac128',
  Mute = 'mute',
}

export enum VideoSpeed {
  Slow = 'slow',
  Medium = 'medium',
  Fast = 'fast',
}

export interface VideoEncodeSettings {
  container: VideoContainer;
  codec: VideoCodec;
  quality_mode: VideoQualityMode;
  crf: number;
  bitrate_kbps: number;
  framerate: number;
  resolution: VideoResolution;
  rotation: VideoRotation;
  aspect: VideoAspect;
  crop_position?: [number, number];
  audio: VideoAudio;
  speed: VideoSpeed;
  custom_args: string;
}

export const VALID_IMAGE_MIME_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  gif: 'image/gif',
  tiff: 'image/tiff',
  tif: 'image/tiff',
};

export enum SettingsKey {
  Language = 'language',
  Autostart = 'autostart',
  AutoCheckUpdate = 'auto_check_update',
  PrivacyMode = 'privacy_mode',
  VideoPreset = 'video_preset',
  VideoOutputFolder = 'video_output_folder',
  VideoContainer = 'video_container',
  VideoCodec = 'video_codec',
  VideoQualityMode = 'video_quality_mode',
  VideoCrf = 'video_crf',
  VideoBitrateKbps = 'video_bitrate_kbps',
  VideoFramerate = 'video_framerate',
  VideoResolution = 'video_resolution',
  VideoRotation = 'video_rotation',
  VideoAspect = 'video_aspect',
  VideoAudio = 'video_audio',
  VideoSpeed = 'video_speed',
  VideoCustomArgs = 'video_custom_args',
  CompressionMode = 'compression_mode',
  CompressionImageOutputFormat = 'compression_image_output_format',
  CompressionType = 'compression_type',
  CompressionLevel = 'compression_level',
  CompressionKeepMetadata = 'compression_keep_metadata',
  Concurrency = 'concurrency',
  CompressionThresholdEnable = 'compression_threshold_enable',
  CompressionThresholdValue = 'compression_threshold_value',
  CompressionOutput = 'compression_output',
  CompressionOutputSaveAsFileSuffix = 'compression_output_save_as_file_suffix',
  CompressionOutputSaveToFolder = 'compression_output_save_to_folder',
  CompressionConvertEnable = 'compression_convert_enable',
  CompressionConvert = 'compression_convert',
  CompressionConvertAlpha = 'compression_convert_alpha',
  CompressionResizeEnable = 'compression_resize_enable',
  CompressionResizeDimensions = 'compression_resize_dimensions',
  CompressionResizeFit = 'compression_resize_fit',
  CompressionWatermarkType = 'compression_watermark_type',
  CompressionWatermarkPosition = 'compression_watermark_position',
  CompressionWatermarkText = 'compression_watermark_text',
  CompressionWatermarkTextColor = 'compression_watermark_text_color',
  CompressionWatermarkFontSize = 'compression_watermark_text_font_size',
  CompressionWatermarkImagePath = 'compression_watermark_image_path',
  CompressionWatermarkImageOpacity = 'compression_watermark_image_opacity',
  CompressionWatermarkImageScale = 'compression_watermark_image_scale',
  CompressionWatchFileIgnore = 'compression_watch_file_ignore',
  CompressionWatchIgnoreNinePatch = 'compression_watch_ignore_nine_patch',
  TinypngApiKeys = 'tinypng_api_keys',
  TinypngPreserveMetadata = 'tinypng_preserve_metadata',
  CloseBehavior = 'close_behavior',
}

export enum CloseBehavior {
  Ask = 'ask',
  Minimize = 'minimize',
  Exit = 'exit',
}

export enum CompressionMode {
  Auto = 'auto',
  Remote = 'remote',
  Local = 'local',
}

export enum CompressionType {
  Lossless = 'lossless',
  Lossy = 'lossy',
}

export enum CompressionOutputMode {
  Overwrite = 'overwrite',
  SaveAsNewFile = 'save_as_new_file',
  SaveToNewFolder = 'save_to_new_folder',
}

export enum TinypngMetadata {
  Copyright = 'copyright',
  Creator = 'creator',
  Location = 'location',
}

export enum ConvertFormat {
  Avif = 'avif',
  Webp = 'webp',
  Jpg = 'jpg',
  Png = 'png',
}

export enum ResizeFit {
  Contain = 'contain',
  Cover = 'cover',
  Fill = 'fill',
  Inside = 'inside',
  Outside = 'outside',
}

export enum WatermarkType {
  None = 'none',
  Text = 'text',
  Image = 'image',
}

export enum WatermarkPosition {
  Top = 'north',
  TopLeft = 'northwest',
  TopRight = 'northeast',
  Bottom = 'south',
  BottomRight = 'southeast',
  BottomLeft = 'southwest',
  Left = 'west',
  Right = 'east',
  Center = 'center',
}
