import { useRef, useState, type FormEvent } from 'react';
import { Copy, Pencil, RefreshCw, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/i18n';
import {
  applySpecification,
  captureSpecification,
  currentSpecificationValues,
  defaultSpecifications,
  specificationDetails,
  specificationName,
  useSpecificationLibrary,
  type Specification,
  type SpecificationKind,
} from './model';

type Filter = 'all' | 'favorites' | 'recent';
type NameEdit = { action: 'copy' | 'rename'; item: Specification };

export default function SpecificationsPage({ onApplied }: { onApplied?: () => void }) {
  const t = useI18n();
  const { saved, favorites, recent, toggleFavorite, save, remove } = useSpecificationLibrary();
  const [kind, setKind] = useState<SpecificationKind>('image');
  const [filter, setFilter] = useState<Filter>('all');
  const [name, setName] = useState('');
  const [nameEdit, setNameEdit] = useState<NameEdit>();
  const nameInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const items = [...saved, ...defaultSpecifications].filter((item) => item.kind === kind);
  const byId = new Map(items.map((item) => [item.id, item]));
  const visibleItems =
    filter === 'all'
      ? items
      : (filter === 'favorites' ? favorites : recent).flatMap((id) => byId.get(id) ?? []);

  const editName = (action: NameEdit['action'], item: Specification) => {
    const itemName = specificationName(item, t);
    setNameEdit({ action, item });
    setName(
      action === 'copy'
        ? String(t('specifications.copyName', { name: itemName })).slice(0, 80)
        : (itemName ?? ''),
    );
    nameInput.current?.focus();
  };

  const apply = async (item: Specification) => {
    setPending(true);
    try {
      await applySpecification(item);
      toast.success(t('specifications.applied', { name: specificationName(item, t) }));
      onApplied?.();
    } catch (error) {
      toast.error(t('specifications.failed'), { description: String(error) });
    } finally {
      setPending(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;
    if (nameEdit?.action === 'rename') {
      const currentItem = byId.get(nameEdit.item.id);
      if (currentItem) save({ ...currentItem, name: trimmedName });
    } else if (nameEdit?.action === 'copy') {
      save({
        id: `custom:${crypto.randomUUID()}`,
        kind: nameEdit.item.kind,
        name: trimmedName,
        values: nameEdit.item.values,
      });
    } else {
      save(captureSpecification(kind, trimmedName));
    }
    setName('');
    setNameEdit(undefined);
    setFilter('all');
  };

  return (
    <section className='mx-auto flex w-full max-w-5xl flex-col gap-4 overflow-auto p-4'>
      <h1 className='text-xl font-semibold'>{t('specifications.title')}</h1>
      <Tabs
        value={kind}
        onValueChange={(value) => {
          setKind(value as SpecificationKind);
          setName('');
          setNameEdit(undefined);
        }}
      >
        <TabsList>
          <TabsTrigger value='image'>{t('specifications.image')}</TabsTrigger>
          <TabsTrigger value='video'>{t('specifications.video')}</TabsTrigger>
        </TabsList>
      </Tabs>
      <form className='flex flex-wrap items-center gap-2' onSubmit={submit}>
        <Input
          ref={nameInput}
          className='max-w-60'
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-label={t('specifications.name')}
          placeholder={t('specifications.name')}
          maxLength={80}
        />
        <Button type='submit' disabled={!name.trim()}>
          {t(nameEdit ? `specifications.${nameEdit.action}` : 'specifications.saveCurrent')}
        </Button>
        {nameEdit && (
          <Button
            type='button'
            variant='ghost'
            onClick={() => {
              setName('');
              setNameEdit(undefined);
            }}
          >
            {t('specifications.cancel')}
          </Button>
        )}
      </form>
      <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)}>
        <TabsList>
          <TabsTrigger value='all'>{t('specifications.all')}</TabsTrigger>
          <TabsTrigger value='favorites'>{t('specifications.favorites')}</TabsTrigger>
          <TabsTrigger value='recent'>{t('specifications.recent')}</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className='grid grid-cols-[repeat(auto-fit,minmax(min(100%,25rem),1fr))] gap-2'>
        {visibleItems.map((item) => {
          const favorite = favorites.includes(item.id);
          const title = specificationName(item, t);
          return (
            <Card
              key={item.id}
              className='flex min-w-0 flex-wrap items-center justify-between gap-2 p-3'
            >
              <div className='min-w-0 flex-1 basis-36'>
                <h2 className='truncate font-medium' title={title}>
                  {title}
                </h2>
                <p className='text-muted-foreground break-words text-xs'>
                  {specificationDetails(item, t)}
                </p>
              </div>
              <div className='flex max-w-full flex-wrap items-center gap-1'>
                <Button
                  variant='ghost'
                  size='icon'
                  aria-pressed={favorite}
                  aria-label={t('specifications.favorite')}
                  title={t('specifications.favorite')}
                  onClick={() => toggleFavorite(item.id)}
                >
                  <Star className={favorite ? 'h-4 w-4 fill-current text-amber-500' : 'h-4 w-4'} />
                </Button>
                <Button
                  variant='ghost'
                  size='icon'
                  aria-label={t('specifications.copy')}
                  title={t('specifications.copy')}
                  onClick={() => editName('copy', item)}
                >
                  <Copy className='h-4 w-4' />
                </Button>
                {item.name && (
                  <>
                    <Button
                      variant='ghost'
                      size='icon'
                      aria-label={t('specifications.rename')}
                      title={t('specifications.rename')}
                      onClick={() => editName('rename', item)}
                    >
                      <Pencil className='h-4 w-4' />
                    </Button>
                    <Button
                      variant='ghost'
                      size='icon'
                      aria-label={t('specifications.update')}
                      title={t('specifications.update')}
                      onClick={() => {
                        save({ ...item, values: currentSpecificationValues(item.kind) });
                        toast.success(t('specifications.updated', { name: title }));
                      }}
                    >
                      <RefreshCw className='h-4 w-4' />
                    </Button>
                    <Button
                      variant='ghost'
                      size='icon'
                      aria-label={t('specifications.remove')}
                      title={t('specifications.remove')}
                      onClick={() => {
                        remove(item.id);
                        if (nameEdit?.item.id === item.id) {
                          setNameEdit(undefined);
                          setName('');
                        }
                      }}
                    >
                      <Trash2 className='h-4 w-4' />
                    </Button>
                  </>
                )}
                <Button
                  variant='outline'
                  size='sm'
                  disabled={pending}
                  onClick={() => void apply(item)}
                >
                  {t('specifications.apply')}
                </Button>
              </div>
            </Card>
          );
        })}
        {visibleItems.length === 0 && (
          <p className='text-muted-foreground text-sm'>{t('specifications.empty')}</p>
        )}
      </div>
    </section>
  );
}
