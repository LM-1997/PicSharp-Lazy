import path from 'node:path';
import sharp from 'sharp';
import { z } from 'zod';
import { applyImageTransformations } from './compress/utils';
import { assertWatchInput, imageOutputRecords } from './output-records';

const fraction = z.number().min(0).max(1);
export const imageExportRequest = z.object({
  inputPath: z.string().min(1),
  outputDirectory: z.string().optional(),
  watchVersion: z.string().optional(),
  keepMetadata: z.boolean().optional(),
  lossless: z.boolean().optional(),
  quality: z.number().int().min(1).max(100).optional(),
  watermark: z.record(z.unknown()).optional(),
  spec: z.object({
    name: z.string().max(128).optional(),
    width: z.number().int().min(0).max(16384),
    height: z.number().int().min(0).max(16384),
    fit: z.enum(['cover', 'contain', 'fill']),
    format: z.enum(['png', 'source', 'jpeg', 'webp']),
    cropPosition: z.tuple([fraction, fraction]).optional(),
    zoom: z.number().min(1).max(3).optional(),
    background: z.string().regex(/^(transparent|#[0-9a-f]{6})$/i).optional(),
  }),
});

export async function exportImage(request: z.infer<typeof imageExportRequest>) {
  const { inputPath, spec, watchVersion } = request;
  await assertWatchInput(inputPath, watchVersion);
  const source = sharp(inputPath, { page: 0, pages: 1 });
  const metadata = await source.metadata();
  const inputWidth = metadata.autoOrient.width;
  const inputHeight = metadata.autoOrient.height;
  if (!inputWidth || !inputHeight) throw new Error('Unable to read the source image dimensions');
  const width = spec.width || (spec.height ? Math.max(1, Math.round(inputWidth * spec.height / inputHeight)) : inputWidth);
  const height = spec.height || (spec.width ? Math.max(1, Math.round(inputHeight * spec.width / inputWidth)) : inputHeight);
  if (width > 16384 || height > 16384 || width * height > 100_000_000) {
    throw new Error('Export size exceeds the supported pixel count');
  }
  const format = spec.format === 'source'
    ? metadata.format === 'svg' ? 'png' : (metadata.format ?? 'png')
    : spec.format;
  const extension = format === 'jpeg' ? 'jpg' : format;
  const background = spec.background === 'transparent' || !spec.background ? '#00000000' : spec.background;
  const zoom = spec.zoom ?? 1;
  const [x, y] = spec.cropPosition ?? [0.5, 0.5];
  const ratio = width / height;
  const cropWidth = Math.max(1, Math.round((spec.fit === 'cover' ? Math.min(inputWidth, inputHeight * ratio) : inputWidth) / zoom));
  const cropHeight = Math.max(1, Math.round((spec.fit === 'cover' ? Math.min(inputHeight, inputWidth / ratio) : inputHeight) / zoom));
  const stream = source.autoOrient();
  if (cropWidth !== inputWidth || cropHeight !== inputHeight) {
    stream.extract({
      left: Math.round((inputWidth - cropWidth) * x),
      top: Math.round((inputHeight - cropHeight) * y),
      width: cropWidth,
      height: cropHeight,
    });
  }
  stream.resize(width, height, { fit: spec.fit === 'cover' ? 'fill' : spec.fit, background });
  if (request.keepMetadata) stream.keepMetadata();
  if (background !== '#00000000' || format === 'jpeg') {
    stream.flatten({ background: background === '#00000000' ? '#ffffff' : background });
  }
  if (request.watermark) {
    await applyImageTransformations(stream, { width, height }, request.watermark);
  }
  switch (format) {
    case 'png': stream.png({ compressionLevel: 9, palette: false }); break;
    case 'jpeg': stream.jpeg({ quality: request.quality ?? 95 }); break;
    case 'webp': stream.webp({ lossless: request.lossless ?? true, quality: request.quality ?? 95 }); break;
    default: stream.toFormat(format as keyof sharp.FormatEnum); break;
  }
  const parsed = path.parse(inputPath);
  const safeName = (spec.name ?? '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 36);
  const suffix = [`${width}x${height}`];
  if (safeName) suffix.unshift(safeName);
  if (spec.fit !== 'cover') suffix.push(spec.fit);
  if (x !== 0.5 || y !== 0.5) suffix.push(`crop${Math.round(x * 100)}-${Math.round(y * 100)}`);
  if (zoom !== 1) suffix.push(`zoom${zoom.toFixed(2)}`);
  if (spec.background && spec.background !== 'transparent') suffix.push(spec.background.slice(1).toLowerCase());
  const requestedPath = path.join(request.outputDirectory || parsed.dir, `${parsed.name}_${suffix.join('_')}.${extension}`);
  const saved = await imageOutputRecords().publish(requestedPath, async (temporary) => {
    const output = await stream.toFile(temporary);
    await assertWatchInput(inputPath, watchVersion);
    return output;
  }, undefined, false);
  return { outputPath: saved.path, size: saved.result.size, width, height };
}
