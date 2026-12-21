import type { ICompressor } from '../utils/compressor';
import type {
  CompressionOutputMode,
  ConvertFormat,
  ResizeFit,
  CompressionType,
  VideoEncodeSettings,
} from '../constants';

declare global {
  interface ConvertResult {
    success: boolean;
    output_path: string;
    format: string;
    error_msg?: string;
    info: {
      format: string;
      width: number;
      height: number;
      channels: number;
      premultiplied: boolean;
      size: number;
    };
  }

  /** Per-file image compression overrides; unset fields fall back to the
   *  batch settings from the settings store. */
  interface ImageFileCustomSettings {
    compressionType?: CompressionType;
    compressionLevel?: number;
    outputMode?: CompressionOutputMode;
    saveAsFileSuffix?: string;
    saveToFolder?: string;
    resizeEnable?: boolean;
    resizeDimensions?: [number, number];
    resizeFit?: ResizeFit;
    cropPosition?: [number, number];
    convertEnable?: boolean;
    convertTypes?: ConvertFormat[];
  }

  interface FileInfo {
    watchVersion?: string;
    mediaType?: 'image' | 'video';
    videoInfo?: import('../utils/video').VideoInfo;
    videoThumbnail?: string;
    videoPhase?: string;
    videoProgress?: import('../utils/video').VideoProgress;
    /** Full per-file video settings; unset fields fall back to batch settings. */
    videoSettings?: Partial<VideoEncodeSettings>;
    /** Per-file image compression overrides. */
    customSettings?: ImageFileCustomSettings;
    imageExportSpecs?: import('../utils/image-exports').ImageExportSpec[];
    imageExportResults?: import('../utils/image-exports').ImageExportResult[];
    id: string;
    name: string;
    path: string;
    parentDir: string;
    assetPath: string;
    bytesSize: number;
    formattedBytesSize: string;
    diskSize: number;
    formattedDiskSize: string;
    ext: string;
    mimeType: string;
    compressedBytesSize: number;
    formattedCompressedBytesSize: string;
    compressedDiskSize: number;
    formattedCompressedDiskSize: string;
    compressRate: string;
    outputPath: string;
    status: ICompressor.Status;
    originalTempPath: string;
    originalTempPathConverted: string;
    errorMessage?: string;
    saveType?: CompressionOutputMode;
    convertResults?: ConvertResult[];
    ssim: number;
  }
}

export {};
