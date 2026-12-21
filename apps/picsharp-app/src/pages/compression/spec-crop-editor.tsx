import { useEffect, useRef, useState } from 'react';
import type { ImageExportSpec } from '@/utils/image-exports';
import { convertFileSrc } from '@tauri-apps/api/core';

export default function SpecCropEditor({
  file,
  spec,
  zh,
  onChange,
}: {
  file: FileInfo;
  spec: ImageExportSpec;
  zh: boolean;
  onChange: (patch: Partial<ImageExportSpec>) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [bounds, setBounds] = useState({ width: 0, height: 0 });
  const [source, setSource] = useState({ width: 0, height: 0 });
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
    width: number;
    height: number;
    corner?: string;
  }>();
  const center: [number, number] = [0.5, 0.5];
  const position = spec.cropPosition ?? center;
  const zoom = spec.fit === 'cover' ? (spec.zoom ?? 1) : 1;
  const targetWidth = spec.width || source.width;
  const targetHeight = spec.height || source.height;
  const fill = spec.fit === 'fill';
  const cover = spec.fit === 'cover';
  const frameWidth = cover ? source.width : targetWidth;
  const frameHeight = cover ? source.height : targetHeight;
  const scale =
    frameWidth && frameHeight
      ? Math.min(bounds.width / frameWidth, bounds.height / frameHeight)
      : 0;
  const width = frameWidth * scale;
  const height = frameHeight * scale;
  const imageScale =
    source.width && source.height ? Math.min(width / source.width, height / source.height) : 0;
  const drawnWidth = cover || fill ? width : source.width * imageScale;
  const drawnHeight = cover || fill ? height : source.height * imageScale;
  const ratio = targetWidth > 0 && targetHeight > 0 ? targetWidth / targetHeight : 1;
  const maxCropWidth = Math.min(width, height * ratio);
  const cropWidth = maxCropWidth / zoom;
  const cropHeight = cropWidth / ratio;
  const left = (width - cropWidth) * position[0];
  const top = (height - cropHeight) * position[1];
  const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));
  const setCrop = (x: number, y: number, nextWidth: number) => {
    const xRange = Math.max(0, width - nextWidth);
    const yRange = Math.max(0, height - nextWidth / ratio);
    if (!nextWidth) return;
    onChange({
      zoom: clamp(maxCropWidth / nextWidth, 1, 3),
      cropPosition: [xRange ? clamp(x / xRange) : 0.5, yRange ? clamp(y / yRange) : 0.5],
    });
  };
  const reset = () => onChange({ cropPosition: center, zoom: 1 });
  const changeZoom = (value: number) => {
    const nextWidth = maxCropWidth / clamp(value, 1, 3);
    setCrop(
      left + (cropWidth - nextWidth) / 2,
      top + (cropHeight - nextWidth / ratio) / 2,
      nextWidth,
    );
  };

  useEffect(() => {
    if (!stage.current) return;
    const observer = new ResizeObserver(([entry]) => {
      setBounds({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const image = imageRef.current;
    if (!image) return;
    let active = true;
    const readSize = () => {
      if (active && image.naturalWidth && image.naturalHeight) {
        setSource({ width: image.naturalWidth, height: image.naturalHeight });
      }
    };
    readSize();
    image.decode().then(readSize, readSize);
    return () => { active = false; };
  }, [file.path]);

  useEffect(() => {
    const element = frame.current;
    if (!element || !cover) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      changeZoom(zoom * Math.exp(-event.deltaY * 0.0015));
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [cover, zoom, onChange, width, height, left, top]);

  return (
    <section className='bg-muted/30 flex min-h-0 min-w-0 flex-1 flex-col border-b'>
      <div className='flex shrink-0 flex-wrap items-center justify-between gap-1 px-3 py-2 text-sm'>
        <strong className='min-w-0 truncate' title={file.name}>
          {file.name}
        </strong>
        <span className='text-muted-foreground whitespace-nowrap text-xs'>
          {targetWidth} × {targetHeight}
        </span>
      </div>
      <div ref={stage} className='flex min-h-0 flex-1 items-center justify-center overflow-hidden'>
        <div
          ref={frame}
          role='group'
          tabIndex={0}
          aria-label={zh ? '裁剪编辑器' : 'Crop editor'}
          className='ring-border relative max-h-full max-w-full touch-none overflow-hidden outline-offset-2 ring-1'
          style={{
            width,
            height,
            backgroundColor: spec.background || 'transparent',
            backgroundImage:
              spec.fit === 'contain' && (!spec.background || spec.background === 'transparent')
                ? 'conic-gradient(#ddd 25%, #fff 0 50%, #ddd 0 75%, #fff 0)'
                : undefined,
            backgroundSize: '16px 16px',
          }}
          onDoubleClick={() => {
            if (cover) reset();
          }}
          onPointerDown={(event) => {
            if (!cover || event.button !== 0 || !event.isPrimary) return;
            const box = (event.target as HTMLElement).closest<HTMLElement>('[data-crop-box]');
            if (!box || !cropWidth) return;
            event.currentTarget.focus();
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = {
              x: event.clientX,
              y: event.clientY,
              left,
              top,
              width: cropWidth,
              height: cropHeight,
              corner: (event.target as HTMLElement).dataset.corner,
            };
          }}
          onLostPointerCapture={() => {
            drag.current = undefined;
          }}
          onPointerMove={(event) => {
            if (!drag.current || !event.isPrimary) return;
            const start = drag.current;
            const dx = event.clientX - start.x;
            const dy = event.clientY - start.y;
            if (!start.corner) {
              setCrop(start.left + dx, start.top + dy, start.width);
              return;
            }
            const east = start.corner.endsWith('e');
            const south = start.corner.startsWith('s');
            const anchorX = start.left + (east ? 0 : start.width);
            const anchorY = start.top + (south ? 0 : start.height);
            const signX = east ? 1 : -1;
            const signY = south ? 1 : -1;
            const step = (dx * signX + (dy * signY) / ratio) / (1 + 1 / (ratio * ratio));
            const limit = Math.min(
              east ? width - anchorX : anchorX,
              (south ? height - anchorY : anchorY) * ratio,
            );
            const nextWidth = clamp(
              start.width + step,
              maxCropWidth / 3,
              Math.max(maxCropWidth / 3, limit),
            );
            setCrop(
              east ? anchorX : anchorX - nextWidth,
              south ? anchorY : anchorY - nextWidth / ratio,
              nextWidth,
            );
          }}
          onKeyDown={(event) => {
            if (!cover) return;
            const step = event.shiftKey ? 0.1 : 0.02;
            const directions: Record<string, [number, number]> = {
              ArrowLeft: [-step, 0],
              ArrowRight: [step, 0],
              ArrowUp: [0, -step],
              ArrowDown: [0, step],
            };
            const direction = directions[event.key];
            if (direction) {
              event.preventDefault();
              onChange({
                cropPosition: [
                  clamp(position[0] + direction[0]),
                  clamp(position[1] + direction[1]),
                ],
              });
            } else if (['+', '=', '-', '0', 'Home'].includes(event.key)) {
              event.preventDefault();
              if (event.key === '0' || event.key === 'Home') reset();
              else changeZoom(zoom + (event.key === '-' ? -0.1 : 0.1));
            }
          }}
        >
          <img
            ref={imageRef}
            draggable={false}
            src={convertFileSrc(file.path)}
            alt={file.name}
            className='pointer-events-none absolute max-w-none select-none'
            style={{
              width: drawnWidth || 1,
              height: drawnHeight || 1,
              left: (width - drawnWidth) / 2,
              top: (height - drawnHeight) / 2,
            }}
            onLoad={(event) =>
              setSource({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              })
            }
          />
          {cover && cropWidth > 0 && (
            <div
              data-crop-box
              className='absolute cursor-move border border-white shadow-[0_0_0_200vmax_rgba(0,0,0,0.58)]'
              style={{ left, top, width: cropWidth, height: cropHeight }}
            >
              <div
                aria-hidden='true'
                className='pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3'
              >
                {Array.from({ length: 9 }, (_, index) => (
                  <div
                    key={index}
                    className={`${index % 3 < 2 ? 'border-r' : ''} ${index < 6 ? 'border-b' : ''} border-white/65`}
                  />
                ))}
              </div>
              {[
                ['nw', 'left-0 top-0 cursor-nwse-resize'],
                ['ne', 'right-0 top-0 cursor-nesw-resize'],
                ['sw', 'left-0 bottom-0 cursor-nesw-resize'],
                ['se', 'right-0 bottom-0 cursor-nwse-resize'],
              ].map(([corner, classes]) => (
                <span
                  key={corner}
                  data-corner={corner}
                  aria-hidden='true'
                  className={`absolute size-3 border border-neutral-700 bg-white ${classes}`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      {cover && (
        <div className='text-muted-foreground flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs'>
          <span>
            {zh
              ? '拖动裁剪框移动 · 拖动四角或滚轮缩放 · 双击复位'
              : 'Drag the crop box · Resize with its corners or scroll · Double-click to reset'}
          </span>
          <button type='button' className='underline' onClick={reset}>
            {Math.round(zoom * 100)}% · {zh ? '复位' : 'Reset'}
          </button>
        </div>
      )}
    </section>
  );
}
