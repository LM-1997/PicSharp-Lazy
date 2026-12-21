import { useState } from 'react';
import { useI18n } from '@/i18n';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import {
  applySpecification,
  defaultSpecifications,
  restoreSpecificationDefaults,
  specificationName,
  useSpecificationLibrary,
  type Specification,
  type SpecificationKind,
} from './model';

export default function SpecificationSelector({
  kind,
  onApplied,
}: {
  kind?: SpecificationKind;
  onApplied?: () => void;
}) {
  const t = useI18n();
  const { saved, favorites, recent } = useSpecificationLibrary();
  const [pending, setPending] = useState(false);
  const available = [...saved, ...defaultSpecifications].filter(
    (item) => !kind || kind === item.kind,
  );
  const byId = new Map(available.map((item) => [item.id, item]));
  const last = recent.map((id) => byId.get(id)).find(Boolean);
  const favoriteItems = favorites.flatMap((id) => byId.get(id) ?? []);
  const recentItems = recent.flatMap((id) => (!favorites.includes(id) ? (byId.get(id) ?? []) : []));
  const remaining = available.filter(
    (item) => !favorites.includes(item.id) && !recent.includes(item.id),
  );
  const groups = [
    { label: t('specifications.favorites'), items: favoriteItems },
    { label: t('specifications.recent'), items: recentItems },
    { label: t('specifications.image'), items: remaining.filter((item) => item.kind === 'image') },
    { label: t('specifications.video'), items: remaining.filter((item) => item.kind === 'video') },
  ];

  const apply = async (item?: Specification) => {
    setPending(true);
    try {
      if (item) {
        await applySpecification(item);
        toast.success(t('specifications.applied', { name: specificationName(item, t) }));
      } else if (kind) {
        await restoreSpecificationDefaults(kind);
        toast.success(t('specifications.defaultsRestored'));
      }
      onApplied?.();
    } catch (error) {
      toast.error(t('specifications.failed'), { description: String(error) });
    } finally {
      setPending(false);
    }
  };

  return (
    <Select
      value=''
      disabled={pending}
      onValueChange={(id) => {
        if (id === 'restore-defaults') {
          void apply();
          return;
        }
        const item = id === 'reuse-last' ? last : byId.get(id);
        if (item) void apply(item);
      }}
    >
      <SelectTrigger className='w-auto max-w-[240px]' aria-label={t('specifications.select')}>
        <SelectValue placeholder={t('specifications.select')} />
      </SelectTrigger>
      <SelectContent>
        {last && (
          <SelectItem value='reuse-last'>
            {t('specifications.lastUsed', { name: specificationName(last, t) })}
          </SelectItem>
        )}
        {kind && <SelectItem value='restore-defaults'>{t('specifications.restoreDefaults')}</SelectItem>}
        {groups
          .filter(({ items }) => items.length)
          .map(({ label, items }) => (
            <SelectGroup key={label}>
              <SelectLabel>{label}</SelectLabel>
              {items.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {specificationName(item, t)}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
      </SelectContent>
    </Select>
  );
}
