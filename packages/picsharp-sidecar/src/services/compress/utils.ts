import sharp, { Metadata, FormatEnum } from 'sharp';
import { Dimensions } from '../resize';
import { WatermarkType } from '../../constants';
import { addTextWatermark, addImageWatermark } from '../watermark';
import { exactResizeTarget, resizeFromSharpStream } from '../resize';
import { bulkConvert } from '../convert';
import { isValidArray, isWindows, getFileSize, hashFile } from '../../utils';
import path from 'node:path';
import { ConvertFormat, SaveMode } from '../../constants';
import { createOutputPath, copyFileToTemp, createOutputPathTempPath } from '../../utils';
import { rm, copyFile } from 'node:fs/promises';
import { calCompressionRate } from '../../utils';
import { imageOutputRecords, assertWatchInput } from '../output-records';

type Format = keyof FormatEnum;

export function shouldSaveImage(compressionRate: number, options: any) {
  if (options.limit_compress_rate !== undefined) {
    return compressionRate >= options.limit_compress_rate;
  }
  return compressionRate >= 0 || Boolean(exactResizeTarget(options));
}

export async function applyImageTransformations(
  stream: sharp.Sharp,
  originalMetadata: Dimensions,
  options: any,
) {
  let dimensions: Dimensions = originalMetadata;
  if (options.resize_enable) {
    dimensions = await resizeFromSharpStream({
      stream,
      originalMetadata: dimensions,
      options,
    });
  }
  if (options.watermark_type !== WatermarkType.None) {
    if (options.watermark_type === WatermarkType.Text && options.watermark_text) {
      await addTextWatermark({
        stream: stream,
        text: options.watermark_text,
        color: options.watermark_text_color,
        fontSize: options.watermark_font_size,
        position: options.watermark_position,
        container: dimensions,
      });
    } else if (options.watermark_type === WatermarkType.Image && options.watermark_image_path) {
      await addImageWatermark({
        stream: stream,
        imagePath: options.watermark_image_path,
        opacity: options.watermark_image_opacity,
        scale: options.watermark_image_scale,
        position: options.watermark_position,
        container: dimensions,
      });
    }
  }
}

export async function applyImageConversion(
  stream: sharp.Sharp,
  outputPath: string,
  enable: boolean,
  convertTypes: ConvertFormat[],
  convertAlpha: string,
) {
  if (enable && isValidArray(convertTypes)) {
    const ext = path.extname(outputPath);
    return bulkConvert(
      stream,
      ext,
      path.basename(outputPath, ext),
      path.dirname(outputPath),
      convertTypes,
      convertAlpha,
    );
  }
  return [];
}

export async function saveImage(
  stream: sharp.Sharp,
  inputPath: string,
  format: Format,
  originalSize: number,
  options: any,
  process_options: any,
) {
  // 获取输出路径
  let outputPath = await createOutputPath(inputPath, {
    mode: options.save.mode,
    new_file_suffix: options.save.new_file_suffix,
    new_folder_path: options.save.new_folder_path,
  });
  // 复制原始文件到临时文件
  const originalEctypePath = await copyFileToTemp(inputPath, options.temp_dir);
  // 创建输出临时文件
  const outputTempPath = createOutputPathTempPath(outputPath);
  try {
    const { size: compressedSize } = await stream
      .toFormat(format, process_options)
      .toFile(outputTempPath);
    const compressionRate = calCompressionRate(originalSize, compressedSize);
    const availableCompressRate = shouldSaveImage(compressionRate, options);
    if (availableCompressRate) {
      outputPath = await imageOutputRecords().commit(
        outputPath,
        outputTempPath,
        inputPath === outputPath ? options.watch_version : undefined,
        inputPath === outputPath,
      );
    } else if (inputPath !== outputPath) {
      const saved = await imageOutputRecords().publish(
        outputPath, (temporary) => copyFile(inputPath, temporary), undefined, false,
      );
      outputPath = saved.path;
    }
    return { availableCompressRate, originalEctypePath, compressedSize, compressionRate, outputPath };
  } finally {
    await rm(outputTempPath, { force: true });
  }
}

export interface ImageTaskPayload {
  input_path: string;
  options: any;
  process_options: any;
}

export async function processImage(
  transformer: sharp.Sharp,
  format: Format,
  payload: ImageTaskPayload,
  originalSize: number,
  originalMetadata: Metadata,
) {
  const { input_path, options, process_options } = payload;
  await assertWatchInput(input_path, options.watch_version);
  if (isWindows && options.save.mode === SaveMode.Overwrite) {
    sharp.cache(false);
  }
  if (options.keep_metadata) transformer.keepMetadata();
  await applyImageTransformations(transformer, originalMetadata, options);
  const outputPath = await createOutputPath(input_path, {
    mode: options.save.mode,
    new_file_suffix: options.save.new_file_suffix,
    new_folder_path: options.save.new_folder_path,
  });
  const convert_results: any[] = await applyImageConversion(
    transformer,
    outputPath,
    options.convert_enable,
    options.convert_types,
    options.convert_alpha,
  );
  const { availableCompressRate, originalEctypePath, compressedSize, compressionRate, outputPath: savedPath } =
    await saveImage(transformer, input_path, format, originalSize, options, process_options);

  return {
    input_path,
    input_size: originalSize,
    output_path: savedPath,
    output_size: availableCompressRate ? compressedSize : originalSize,
    compression_rate: availableCompressRate ? compressionRate : 0,
    original_temp_path: originalEctypePath,
    available_compress_rate: availableCompressRate,
    hash: await hashFile(savedPath),
    convert_results,
    original_metadata: originalMetadata,
  };
}
