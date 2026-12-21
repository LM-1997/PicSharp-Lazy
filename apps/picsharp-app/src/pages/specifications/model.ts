import {
  CompressionType,
  ConvertFormat,
  ResizeFit,
  SettingsKey,
  VideoQualityMode,
} from '@/constants';
import type { useI18n } from '@/i18n';
import useSettingsStore, { DEFAULT_IMAGE_PROCESSING, DEFAULT_VIDEO_PROCESSING } from '@/store/settings';
import { IMAGE_PLATFORM_PRESETS } from '@/utils/image-platform-presets';
import { VIDEO_PLATFORM_PRESETS, VIDEO_PRESET_SETTING_KEYS } from '@/utils/video-platform-presets';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type SpecificationKind = 'image' | 'video';
type Translate = ReturnType<typeof useI18n>;
type SettingsValues = Parameters<ReturnType<typeof useSettingsStore.getState>['setMany']>[0];

export interface Specification {
  id: string;
  kind: SpecificationKind;
  labelKey?: Parameters<Translate>[0];
  name?: string;
  values: SettingsValues;
}

const processingDefaults = { image: DEFAULT_IMAGE_PROCESSING, video: DEFAULT_VIDEO_PROCESSING };

export const defaultSpecifications: Specification[] = [
  ...IMAGE_PLATFORM_PRESETS.map(
    ({ value, width, height }): Specification => ({
      id: `image:${value}`,
      kind: 'image',
      labelKey: `settings.compression.resize.preset.option.${value}`,
      values: {
        ...DEFAULT_IMAGE_PROCESSING,
        [SettingsKey.CompressionResizeEnable]: true,
        [SettingsKey.CompressionResizeDimensions]: [width, height],
        [SettingsKey.CompressionResizeFit]: ResizeFit.Cover,
      },
    }),
  ),
  ...VIDEO_PLATFORM_PRESETS.map(
    ({ value, legacyPreset, settings }): Specification => ({
      id: `video:${value}`,
      kind: 'video',
      labelKey: `video.settings.platform.option.${value}`,
      values: {
        ...Object.fromEntries(
          Object.entries(VIDEO_PRESET_SETTING_KEYS).map(([key, setting]) => [
            setting,
            settings[key as keyof typeof settings],
          ]),
        ),
        [SettingsKey.VideoPreset]: legacyPreset,
        [SettingsKey.VideoCustomArgs]: '',
      },
    }),
  ),
];

interface Library {
  saved: Specification[];
  favorites: string[];
  recent: string[];
  toggleFavorite: (id: string) => void;
  addRecent: (id: string) => void;
  save: (item: Specification) => void;
  remove: (id: string) => void;
}

export const useSpecificationLibrary = create<Library>()(
  persist(
    (set) => ({
      saved: [],
      favorites: [],
      recent: [],
      toggleFavorite: (id) =>
        set(({ favorites }) => ({
          favorites: favorites.includes(id)
            ? favorites.filter((value) => value !== id)
            : [...favorites, id],
        })),
      addRecent: (id) =>
        set(({ recent }) => ({
          recent: [id, ...recent.filter((value) => value !== id)].slice(0, 12),
        })),
      save: (item) =>
        set(({ saved }) => ({
          saved: saved.some(({ id }) => id === item.id)
            ? saved.map((entry) => (entry.id === item.id ? item : entry))
            : [...saved, item],
        })),
      remove: (id) =>
        set(({ saved, favorites, recent }) => ({
          saved: saved.filter((item) => item.id !== id),
          favorites: favorites.filter((value) => value !== id),
          recent: recent.filter((value) => value !== id),
        })),
    }),
    { name: 'picsharp:specifications' },
  ),
);

export function currentSpecificationValues(kind: SpecificationKind): SettingsValues {
  const settings = useSettingsStore.getState();
  const keys = Object.keys(processingDefaults[kind]) as (keyof SettingsValues)[];
  return Object.fromEntries(keys.map((key) => [key, settings[key]]));
}

export function captureSpecification(kind: SpecificationKind, name: string): Specification {
  return {
    id: `custom:${crypto.randomUUID()}`,
    kind,
    name,
    values: currentSpecificationValues(kind),
  };
}

export function specificationName(item: Specification, t: Translate) {
  return item.labelKey ? t(item.labelKey) : item.name;
}

export function specificationValues(specification: Specification): SettingsValues {
  return { ...processingDefaults[specification.kind], ...specification.values };
}

export function specificationDetails(specification: Specification, t: Translate) {
  const { kind } = specification;
  const values = specificationValues(specification);
  if (kind === 'image') {
    const dimensions = values[SettingsKey.CompressionResizeEnable]
      ? values[SettingsKey.CompressionResizeDimensions]?.map((size) => size || '—').join(' × ')
      : t('specifications.sourceSize');
    const type = values[SettingsKey.CompressionType];
    const pngOutput = values[SettingsKey.CompressionImageOutputFormat] === 'png';
    const format = values[SettingsKey.CompressionConvertEnable]
      ? values[SettingsKey.CompressionConvert]
          ?.map((value: ConvertFormat) => value.toUpperCase())
          .join(', ')
      : '';
    return [
      dimensions,
      pngOutput && 'PNG',
      !pngOutput && type &&
        t(type === CompressionType.Lossless ? 'specifications.lossless' : 'specifications.lossy'),
      !pngOutput && type === CompressionType.Lossy &&
        `${t('specifications.level')} ${values[SettingsKey.CompressionLevel]}`,
      format,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  if (values[SettingsKey.VideoCustomArgs]?.trim()) return t('specifications.customArgs');
  return [
    values[SettingsKey.VideoContainer]?.toUpperCase(),
    values[SettingsKey.VideoCodec]?.toUpperCase(),
    values[SettingsKey.VideoResolution] === 'source'
      ? t('specifications.sourceSize')
      : values[SettingsKey.VideoResolution],
    values[SettingsKey.VideoAspect] !== 'source' && values[SettingsKey.VideoAspect],
    values[SettingsKey.VideoFramerate] && `${values[SettingsKey.VideoFramerate]} fps`,
    values[SettingsKey.VideoQualityMode] === VideoQualityMode.Bitrate
      ? `${values[SettingsKey.VideoBitrateKbps]} kbps`
      : `CRF ${values[SettingsKey.VideoCrf]}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

export async function applySpecification(specification: Specification) {
  await useSettingsStore.getState().setMany(specificationValues(specification));
  useSpecificationLibrary.getState().addRecent(specification.id);
}

export async function restoreSpecificationDefaults(kind: SpecificationKind) {
  await useSettingsStore.getState().setMany(processingDefaults[kind]);
}
