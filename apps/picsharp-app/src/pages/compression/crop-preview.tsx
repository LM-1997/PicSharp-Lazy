import { useEffect, useRef, useState } from 'react';
import { convertFileSrc } from '@tauri-apps/api/core';
import { useTranslation } from 'react-i18next';
import { ResizeFit, VideoAspect } from '@/constants';
import useSettingsStore from '@/store/settings';
import { requestVideoPreview } from '@/utils/video';

interface Size {
  width: number;
  height: number;
}

const FRAME_SIZE = 168;
const CENTER: [number, number] = [0.5, 0.5];
const clamp = (value: number) => Math.max(0, Math.min(1, value));

function drawFrame(
  canvas: HTMLCanvasElement | null,
  image: HTMLImageElement,
  frame: Size,
  drawn: Size,
  rotation = 0,
  offset: [number, number] = [0, 0],
  drawGuide?: (context: CanvasRenderingContext2D) => void,
) {
  const context = canvas?.getContext('2d');
  if (!canvas || !context) return;
  const scale = Math.min(FRAME_SIZE / frame.width, FRAME_SIZE / frame.height);
  canvas.width = Math.max(1, Math.round(frame.width * scale));
  canvas.height = Math.max(1, Math.round(frame.height * scale));
  context.save();
  context.translate(canvas.width / 2, canvas.height / 2);
  context.scale(scale, scale);
  context.translate(offset[0], offset[1]);
  context.rotate((rotation * Math.PI) / 180);
  const sideways = rotation === 90 || rotation === 270;
  const width = sideways ? drawn.height : drawn.width;
  const height = sideways ? drawn.width : drawn.height;
  context.drawImage(image, -width / 2, -height / 2, width, height);
  context.restore();
  if (drawGuide) {
    context.save();
    context.translate(canvas.width / 2, canvas.height / 2);
    context.scale(scale, scale);
    drawGuide(context);
    context.restore();
  }
}

export default function CropPreview({
  file,
  global,
  onPositionChange,
}: {
  file: FileInfo;
  global: ReturnType<typeof useSettingsStore.getState>;
  onPositionChange: (position: [number, number]) => void;
}) {
  const isVideo = file.mediaType === 'video';
  const { i18n } = useTranslation();
  const zh = i18n.resolvedLanguage === 'zh-CN';
  const [src, setSrc] = useState(isVideo ? file.videoThumbnail : file.assetPath);
  const [image, setImage] = useState<HTMLImageElement>();
  const [unavailable, setUnavailable] = useState(false);
  const sourceRef = useRef<HTMLCanvasElement>(null);
  const resultRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; position: [number, number] }>();
  const aspect = file.videoSettings?.aspect ?? global.video_aspect;
  const rotation = isVideo ? Number(file.videoSettings?.rotation ?? global.video_rotation) : 0;
  const customArgs = file.videoSettings?.custom_args ?? global.video_custom_args;
  const resize = file.customSettings?.resizeEnable ?? global.compression_resize_enable;
  const [width, height] =
    file.customSettings?.resizeDimensions ?? global.compression_resize_dimensions;
  const fit = file.customSettings?.resizeFit ?? global.compression_resize_fit;
  const position =
    (isVideo ? file.videoSettings?.crop_position : file.customSettings?.cropPosition) ?? CENTER;

  useEffect(() => {
    if (!isVideo || src) return;
    let active = true;
    const request = requestVideoPreview(file.path);
    request.promise
      .then((preview) => {
        if (!active) return;
        if (preview?.thumbnail) setSrc(convertFileSrc(preview.thumbnail));
        else setUnavailable(true);
      })
      .catch(() => {
        if (active) setUnavailable(true);
      });
    return () => {
      active = false;
      request.cancel();
    };
  }, [file.path, isVideo, src]);

  useEffect(() => {
    if (!src) return;
    let active = true;
    const loaded = new Image();
    loaded.onload = () => {
      if (active) setImage(loaded);
    };
    loaded.onerror = () => {
      if (active) setUnavailable(true);
    };
    loaded.src = src;
    return () => {
      active = false;
    };
  }, [src]);

  const sideways = rotation === 90 || rotation === 270;
  const source = {
    width: (sideways ? image?.naturalHeight : image?.naturalWidth) || 0,
    height: (sideways ? image?.naturalWidth : image?.naturalHeight) || 0,
  };
  let frame = source;
  let drawn = source;
  let guide: Size | undefined;

  if (source.width && source.height) {
    if (isVideo && !customArgs?.trim() && aspect !== VideoAspect.Source) {
      const [numerator, denominator] = aspect.split(':').map(Number);
      if (numerator > 0 && denominator > 0) {
        const ratio = numerator / denominator;
        frame = {
          width: Math.min(source.width, source.height * ratio),
          height: Math.min(source.height, source.width / ratio),
        };
        guide = frame;
      }
    } else if (!isVideo && resize && width > 0 && height > 0) {
      frame = { width, height };
      if (fit === ResizeFit.Fill) {
        drawn = frame;
      } else {
        const widthScale = width / source.width;
        const heightScale = height / source.height;
        const crop = fit === ResizeFit.Cover;
        const scale =
          crop || fit === ResizeFit.Outside
            ? Math.max(widthScale, heightScale)
            : Math.min(widthScale, heightScale);
        drawn = { width: source.width * scale, height: source.height * scale };
        if (crop) guide = { width: width / scale, height: height / scale };
        if (fit === ResizeFit.Inside || fit === ResizeFit.Outside) frame = drawn;
      }
    }
  }

  const travelX = guide ? Math.max(0, source.width - guide.width) : 0;
  const travelY = guide ? Math.max(0, source.height - guide.height) : 0;
  const movable = travelX > 0.01 || travelY > 0.01;

  useEffect(() => {
    if (!image || !source.width || !source.height || (isVideo && customArgs?.trim())) return;
    drawFrame(
      sourceRef.current,
      image,
      source,
      source,
      rotation,
      [0, 0],
      guide &&
        ((context) => {
          const x = -source.width / 2 + travelX * position[0];
          const y = -source.height / 2 + travelY * position[1];
          context.fillStyle = 'rgba(0, 0, 0, .55)';
          context.beginPath();
          context.rect(-source.width / 2, -source.height / 2, source.width, source.height);
          context.rect(x, y, guide.width, guide.height);
          context.fill('evenodd');
          context.strokeStyle = '#fff';
          context.lineWidth = Math.max(source.width, source.height) / FRAME_SIZE;
          context.strokeRect(x, y, guide.width, guide.height);
        }),
    );
    const offset: [number, number] = guide
      ? [
          (0.5 - position[0]) * (drawn.width - frame.width),
          (0.5 - position[1]) * (drawn.height - frame.height),
        ]
      : [0, 0];
    drawFrame(resultRef.current, image, frame, drawn, rotation, offset);
  });

  if (isVideo && customArgs?.trim()) {
    return (
      <p className='text-muted-foreground px-3 py-2 text-xs'>
        {zh
          ? '使用自定义命令时无法预览构图。'
          : 'Framing preview is unavailable with custom arguments.'}
      </p>
    );
  }
  if (!image) {
    return (
      <p className='text-muted-foreground px-3 py-2 text-xs'>
        {unavailable
          ? zh
            ? '无法读取预览画面'
            : 'Preview unavailable'
          : zh
            ? '正在读取预览画面…'
            : 'Loading preview…'}
      </p>
    );
  }
  return (
    <div className='text-muted-foreground grid shrink-0 grid-cols-2 gap-2 border-b px-3 py-3 text-xs'>
      <figure className='min-w-0'>
        <figcaption>{zh ? '源画面' : 'Source frame'}</figcaption>
        <div className='bg-muted mt-1 flex h-28 items-center justify-center rounded'>
          <canvas
            ref={sourceRef}
            className={
              movable
                ? 'max-h-full max-w-full cursor-grab touch-none object-contain active:cursor-grabbing'
                : 'max-h-full max-w-full object-contain'
            }
            onPointerDown={(event) => {
              if (!movable || event.button !== 0 || !event.isPrimary) return;
              drag.current = { x: event.clientX, y: event.clientY, position };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              if (!drag.current || !event.isPrimary) return;
              const rect = event.currentTarget.getBoundingClientRect();
              const { x, y, position: start } = drag.current;
              const nextX =
                travelX > 0.01
                  ? clamp(start[0] + ((event.clientX - x) * source.width) / rect.width / travelX)
                  : start[0];
              const nextY =
                travelY > 0.01
                  ? clamp(start[1] + ((event.clientY - y) * source.height) / rect.height / travelY)
                  : start[1];
              onPositionChange([nextX, nextY]);
            }}
            onLostPointerCapture={() => {
              drag.current = undefined;
            }}
          />
        </div>
      </figure>
      {movable && (
        <div className='col-span-2 space-y-1'>
          <div className='flex items-center justify-between gap-2'>
            <span>{zh ? '拖动源画面中的裁切框' : 'Drag the crop frame on the source'}</span>
            <button type='button' className='underline' onClick={() => onPositionChange(CENTER)}>
              {zh ? '居中' : 'Center'}
            </button>
          </div>
          {travelX > 0.01 && (
            <label className='flex items-center gap-2'>
              <span>{zh ? '水平' : 'Horizontal'}</span>
              <input
                type='range'
                min={0}
                max={1}
                step={0.01}
                value={position[0]}
                className='min-w-0 flex-1'
                onChange={(event) => onPositionChange([event.target.valueAsNumber, position[1]])}
              />
            </label>
          )}
          {travelY > 0.01 && (
            <label className='flex items-center gap-2'>
              <span>{zh ? '垂直' : 'Vertical'}</span>
              <input
                type='range'
                min={0}
                max={1}
                step={0.01}
                value={position[1]}
                className='min-w-0 flex-1'
                onChange={(event) => onPositionChange([position[0], event.target.valueAsNumber])}
              />
            </label>
          )}
        </div>
      )}
      <figure className='min-w-0'>
        <figcaption>{zh ? '输出构图' : 'Output framing'}</figcaption>
        <div className='bg-muted mt-1 flex h-28 items-center justify-center rounded'>
          <canvas ref={resultRef} className='max-h-full max-w-full object-contain' />
        </div>
      </figure>
    </div>
  );
}
