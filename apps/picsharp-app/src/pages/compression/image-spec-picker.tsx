import { useI18n } from '@/i18n';
import { SettingsKey } from '@/constants';
import { Button } from '@/components/ui/button';
import {
  defaultSpecifications,
  specificationName,
  useSpecificationLibrary,
} from '@/pages/specifications/model';
import type { ImageExportSpec } from '@/utils/image-exports';

const BILI_SET = ['portrait', 'landscape', 'square'].map((key) => `image:bili_ticket_${key}`);

export default function ImageSpecPicker({
  specs,
  activeId,
  onSelect,
  onChange,
  zh,
  disabled,
  inherited,
  onInherit,
}: {
  specs: ImageExportSpec[];
  activeId?: string;
  onSelect: (id: string) => void;
  onChange: (specs: ImageExportSpec[]) => void;
  zh: boolean;
  disabled: boolean;
  inherited?: boolean;
  onInherit?: () => void;
}) {
  const t = useI18n();
  const saved = useSpecificationLibrary((state) => state.saved);
  const library = [...saved, ...defaultSpecifications].filter((item) => item.kind === 'image');
  const byId = new Map(library.map((item) => [item.id, item]));
  const make = (id: string): ImageExportSpec | undefined => {
    const item = byId.get(id);
    const dimensions = item?.values[SettingsKey.CompressionResizeDimensions];
    if (!item || !dimensions) return;
    const fit = item.values[SettingsKey.CompressionResizeFit];
    return {
      id,
      name: BILI_SET.includes(id)
        ? (zh ? ['竖版', '横版', '方形'] : ['Portrait', 'Landscape', 'Square'])[BILI_SET.indexOf(id)]
        : specificationName(item, t),
      width: dimensions[0],
      height: dimensions[1],
      fit: fit === 'contain' || fit === 'fill' ? fit : 'cover',
      format: 'png',
    };
  };
  const active = specs.find((spec) => spec.id === activeId);
  const edit = (patch: Partial<ImageExportSpec>) =>
    onChange(specs.map((spec) => (spec.id === activeId ? { ...spec, ...patch } : spec)));

  return (
    <fieldset disabled={disabled} className='min-w-0 space-y-3 border-b px-3 py-3 text-sm'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <strong>
          {onInherit
            ? zh
              ? '此图片的导出规格'
              : 'Image export specs'
            : zh
              ? '本批次图片规格'
              : 'Batch image specs'}
        </strong>
        {onInherit && (
          <Button size='sm' variant='ghost' onClick={onInherit} disabled={inherited}>
            {inherited ? (zh ? '继承批次' : 'Inherited') : zh ? '恢复批次规格' : 'Use batch specs'}
          </Button>
        )}
      </div>
      <div className='flex flex-wrap gap-2'>
        <Button
          size='sm'
          variant='secondary'
          onClick={() => {
            const additions = BILI_SET.filter(
              (id) => !specs.some((spec) => spec.id === id),
            ).flatMap((id) => make(id) ?? []);
            onChange([...specs, ...additions]);
            if (additions.length) onSelect(additions[0].id);
          }}
        >
          {zh ? 'B站三件套' : 'Bilibili set'}
        </Button>
        <Button size='sm' variant='outline' onClick={() => onChange([])} disabled={!specs.length}>
          {zh ? '清空规格' : 'Clear specs'}
        </Button>
      </div>
      <details>
        <summary className='cursor-pointer'>{zh ? '选择规格' : 'Choose specs'}</summary>
        <div className='mt-1 max-h-44 space-y-1 overflow-y-auto pl-1'>
          {library.map(
            (item) =>
              make(item.id) && (
                <label className='flex min-w-0 gap-2' key={item.id}>
                  <input
                    className='shrink-0'
                    type='checkbox'
                    checked={specs.some((spec) => spec.id === item.id)}
                    onChange={(event) => {
                      if (!event.target.checked) {
                        onChange(specs.filter((spec) => spec.id !== item.id));
                        return;
                      }
                      const spec = make(item.id);
                      if (spec) {
                        onChange([...specs, spec]);
                        onSelect(spec.id);
                      }
                    }}
                  />
                  <span className='truncate' title={specificationName(item, t)}>
                    {specificationName(item, t)}
                  </span>
                </label>
              ),
          )}
        </div>
      </details>
      <div className='flex max-h-28 flex-wrap content-start gap-1 overflow-y-auto'>
        {specs.map((spec) => (
          <Button
            size='sm'
            key={spec.id}
            variant={spec.id === activeId ? 'default' : 'outline'}
            aria-pressed={spec.id === activeId}
            onClick={() => onSelect(spec.id)}
          >
            {spec.width}×{spec.height} · {(spec.format ?? 'png').toUpperCase()}
          </Button>
        ))}
      </div>
      {active && (
        <div className='flex flex-wrap items-center gap-2'>
          <label className='flex items-center gap-1'>
            {zh ? '格式' : 'Format'}
            <select
              className='bg-background rounded border px-1 py-1'
              value={active.format}
              onChange={(event) =>
                edit({ format: event.target.value as ImageExportSpec['format'] })
              }
            >
              {['png', 'jpeg', 'webp', 'source'].map((format) => (
                <option key={format} value={format}>
                  {format.toUpperCase()}
                </option>
              ))}
            </select>
          </label>
          <label className='flex items-center gap-1'>
            {zh ? '构图' : 'Framing'}
            <select
              className='bg-background rounded border px-1 py-1'
              value={active.fit}
              onChange={(event) => edit({ fit: event.target.value as ImageExportSpec['fit'] })}
            >
              <option value='cover'>{zh ? '裁剪' : 'Crop'}</option>
              <option value='contain'>{zh ? '留白' : 'Pad'}</option>
              <option value='fill'>{zh ? '拉伸' : 'Stretch'}</option>
            </select>
          </label>
          {active.fit === 'contain' && (
            <label className='flex items-center gap-1'>
              {zh ? '留白' : 'Padding'}
              <input
                type='checkbox'
                checked={active.background === 'transparent' || !active.background}
                aria-label={zh ? '透明留白' : 'Transparent padding'}
                onChange={(event) =>
                  edit({ background: event.target.checked ? 'transparent' : '#ffffff' })
                }
              />
              <span>{zh ? '透明' : 'Transparent'}</span>
              {active.background && active.background !== 'transparent' && (
                <input
                  type='color'
                  value={active.background}
                  aria-label={zh ? '留白颜色' : 'Padding color'}
                  onChange={(event) => edit({ background: event.target.value })}
                />
              )}
            </label>
          )}
          <Button
            size='sm'
            variant='ghost'
            onClick={() => {
              const id = crypto.randomUUID();
              onChange([...specs, { ...active, id }]);
              onSelect(id);
            }}
          >
            {zh ? '复制规格' : 'Duplicate'}
          </Button>
          <Button
            size='sm'
            variant='ghost'
            onClick={() => onChange(specs.filter((spec) => spec.id !== active.id))}
          >
            {zh ? '移除' : 'Remove'}
          </Button>
        </div>
      )}
    </fieldset>
  );
}
