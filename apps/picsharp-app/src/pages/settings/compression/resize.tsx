import { memo, useEffect, useState } from 'react';
import { useI18n } from '@/i18n';
import useSettingsStore from '@/store/settings';
import useSelector from '@/hooks/useSelector';
import { SettingsKey, ResizeFit } from '@/constants';
import SettingItem from '../setting-item';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { X, Info } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';

function Enabled() {
  const t = useI18n();
  const { compression_resize_enable: enable, set } = useSettingsStore(
    useSelector([SettingsKey.CompressionResizeEnable, 'set']),
  );

  const handleCheckedChange = (checked: boolean) => {
    set(SettingsKey.CompressionResizeEnable, checked);
  };

  return (
    <SettingItem
      title={
        <>
          <span>{t('settings.compression.resize.enable.title')}</span>
          <Badge variant='third'>{t(`settings.compression.mode.option.local`)}</Badge>
          <Badge variant='third'>TinyPNG</Badge>
        </>
      }
      titleClassName='flex flex-row items-center gap-x-2'
      description={t('settings.compression.resize.enable.description')}
    >
      <Switch checked={enable} onCheckedChange={handleCheckedChange} />
    </SettingItem>
  );
}

function Preset() {
  const t = useI18n();
  const { compression_resize_dimensions: resizeDimensions = [0, 0], set } = useSettingsStore(
    useSelector([SettingsKey.CompressionResizeDimensions, 'set']),
  );

  const presets = [
    { value: 'xhs_note', width: 1080, height: 1440 },
    { value: 'xhs_square', width: 1080, height: 1080 },
    { value: 'xhs_long', width: 1080, height: 1920 },
    { value: 'douyin_cover', width: 1080, height: 1920 },
    { value: 'wechat_first', width: 900, height: 383 },
    { value: 'wechat_second', width: 500, height: 500 },
    { value: 'bili_cover', width: 1146, height: 717 },
    { value: 'weibo', width: 1080, height: 810 },
    { value: 'square', width: 1080, height: 1080 },
    { value: 'widescreen', width: 1920, height: 1080 },
    { value: 'four_three', width: 1440, height: 1080 },
    { value: 'three_two', width: 1500, height: 1000 },
  ] as const;

  const matched = presets.find(
    (preset) => preset.width === resizeDimensions[0] && preset.height === resizeDimensions[1],
  );

  const handleChange = async (value: string) => {
    const preset = presets.find((item) => item.value === value);
    if (preset) {
      await set(SettingsKey.CompressionResizeDimensions, [preset.width, preset.height]);
    }
  };

  return (
    <SettingItem
      title={t('settings.compression.resize.preset.title')}
      description={t('settings.compression.resize.preset.description')}
    >
      <Select value={matched?.value} onValueChange={handleChange}>
        <SelectTrigger className='w-[240px]'>
          <SelectValue placeholder={t('settings.compression.resize.preset.placeholder')} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {presets.map((preset) => (
              <SelectItem key={preset.value} value={preset.value}>
                {t(`settings.compression.resize.preset.option.${preset.value}`)}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </SettingItem>
  );
}

function Diamensions() {
  const t = useI18n();
  const { compression_resize_dimensions: resizeDimensions = [0, 0], set } = useSettingsStore(
    useSelector([SettingsKey.CompressionResizeDimensions, 'set']),
  );

  const [width, setWidth] = useState(resizeDimensions[0]);
  const [height, setHeight] = useState(resizeDimensions[1]);

  useEffect(() => {
    setWidth(resizeDimensions[0]);
    setHeight(resizeDimensions[1]);
  }, [resizeDimensions]);

  const autoText = t('settings.compression.resize.dimensions.auto');

  const handleWidthChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replaceAll(autoText, '');
    if (/^\d*$/.test(value)) {
      setWidth(value === '' ? 0 : parseInt(value, 10));
    }
  };

  const handleHeightChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replaceAll(autoText, '');
    if (/^\d*$/.test(value)) {
      setHeight(value === '' ? 0 : parseInt(value, 10));
    }
  };

  const handleBlur = () => {
    if (width !== resizeDimensions[0] || height !== resizeDimensions[1]) {
      set(SettingsKey.CompressionResizeDimensions, [width, height]);
    }
  };

  return (
    <SettingItem
      title={
        <>
          <span>{t('settings.compression.resize.dimensions.title')}</span>
          {/* <Badge variant='third'>{t(`settings.compression.mode.option.local`)}</Badge>
          <Badge variant='third'>TinyPNG</Badge> */}
        </>
      }
      titleClassName='flex flex-row items-center gap-x-2'
      description={t('settings.compression.resize.dimensions.description')}
    >
      <div className='flex flex-row items-center gap-x-2'>
        <div>
          <Label className='text-[12px] text-neutral-500'>
            {t('settings.compression.resize.dimensions.width')}
          </Label>
          <Input
            value={width === 0 ? autoText : width}
            onChange={handleWidthChange}
            onBlur={handleBlur}
          />
        </div>
        <X className='mt-5 h-6 w-7' />
        <div>
          <Label className='text-[12px] text-neutral-500'>
            {t('settings.compression.resize.dimensions.height')}
          </Label>
          <Input
            value={height === 0 ? autoText : height}
            onChange={handleHeightChange}
            onBlur={handleBlur}
          />
        </div>
      </div>
    </SettingItem>
  );
}

function Fit() {
  const t = useI18n();
  const { compression_resize_fit: resizeFit = ResizeFit.Cover, set } = useSettingsStore(
    useSelector([SettingsKey.CompressionResizeFit, 'set']),
  );

  const options = [
    { value: ResizeFit.Contain, label: t('settings.compression.resize.fit.option.contain') },
    { value: ResizeFit.Cover, label: t('settings.compression.resize.fit.option.cover') },
    { value: ResizeFit.Fill, label: t('settings.compression.resize.fit.option.fill') },
    { value: ResizeFit.Inside, label: t('settings.compression.resize.fit.option.inside') },
    { value: ResizeFit.Outside, label: t('settings.compression.resize.fit.option.outside') },
  ];

  const handleChange = async (value: string) => {
    await set(SettingsKey.CompressionResizeFit, value);
  };

  return (
    <SettingItem
      title={
        <>
          <span>{t('settings.compression.resize.fit.title')}</span>
          {/* <Badge variant='third'>{t(`settings.compression.mode.option.local`)}</Badge>
          <Badge variant='third'>TinyPNG</Badge> */}
        </>
      }
      titleClassName='flex flex-row items-center gap-x-2'
      description={t('settings.compression.resize.fit.description')}
    >
      <div className='flex flex-row items-center gap-x-2'>
        <Popover>
          <PopoverTrigger>
            <Info className='h-4 w-4' />
          </PopoverTrigger>
          <PopoverContent className='max-h-[250px] overflow-y-auto p-3'>
            <ul className='space-y-2 text-sm'>
              <li>{t('settings.compression.resize.fit.tooltip.contain')}</li>
              <li>{t('settings.compression.resize.fit.tooltip.cover')}</li>
              <li>{t('settings.compression.resize.fit.tooltip.fill')}</li>
              <li>{t('settings.compression.resize.fit.tooltip.inside')}</li>
              <li>{t('settings.compression.resize.fit.tooltip.outside')}</li>
            </ul>
          </PopoverContent>
        </Popover>
        <Select value={resizeFit} onValueChange={handleChange}>
          <SelectTrigger className='w-[160px]'>
            <SelectValue placeholder={t('settings.compression.resize.fit.title')} />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {options.map((action) => (
                <SelectItem key={action.value} value={action.value}>
                  {action.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
    </SettingItem>
  );
}

function SettingsCompressionResize() {
  const { compression_resize_enable: enable } = useSettingsStore(
    useSelector([SettingsKey.CompressionResizeEnable]),
  );

  return (
    <>
      <Enabled />
      {enable && (
        <>
          <Preset />
          <Diamensions />
          <Fit />
        </>
      )}
    </>
  );
}

export default memo(SettingsCompressionResize);
