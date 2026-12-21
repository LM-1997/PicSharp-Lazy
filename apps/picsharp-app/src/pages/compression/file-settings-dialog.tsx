import { memo, useMemo } from 'react';
import { useUpdate } from 'ahooks';
import { useI18n } from '@/i18n';
import useCompressionStore from '@/store/compression';
import useSettingsStore from '@/store/settings';
import useSelector from '@/hooks/useSelector';
import type { VideoEncodeSettings } from '@/constants';
import {
  SettingsKey,
  CompressionType,
  CompressionOutputMode,
  ResizeFit,
  VideoContainer,
  VideoCodec,
  VideoQualityMode,
  VideoResolution,
  VideoRotation,
  VideoAspect,
  VideoAudio,
  VideoSpeed,
} from '@/constants';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { buildVideoCommandPreview } from '@/utils/video';
import { VIDEO_PLATFORM_PRESETS } from '@/pages/settings/video/advanced';
import CropPreview from './crop-preview';

export interface FileSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  path: string;
}

function Row({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className='flex flex-row items-center justify-between gap-x-6 border-b py-3 last:border-b-0 dark:border-neutral-700/60'>
      <div className='grid min-w-0 gap-1'>
        <span className='text-md font-medium'>{title}</span>
        {description && (
          <span className='text-sm text-neutral-500 dark:text-neutral-400'>{description}</span>
        )}
      </div>
      <div className='flex shrink-0 items-center justify-end'>{children}</div>
    </div>
  );
}

function FileSettingsDialog({ open, onOpenChange, path }: FileSettingsDialogProps) {
  const t = useI18n();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='flex max-h-[85vh] w-full max-w-[560px] flex-col gap-0 sm:max-w-[560px]'>
        <DialogHeader className='border-b px-6 pb-3'>
          <DialogTitle>{t('compression.file_action.file_settings')}</DialogTitle>
          <DialogDescription className='sr-only'>
            {t('compress_settings.description')}
          </DialogDescription>
        </DialogHeader>
        <FileSettings path={path} />
      </DialogContent>
    </Dialog>
  );
}

export function FileSettings({ path }: { path: string }) {
  const t = useI18n();
  const { fileMap, eventEmitter } = useCompressionStore(useSelector(['fileMap', 'eventEmitter']));
  const file = fileMap.get(path);
  const isVideo = file?.mediaType === 'video';
  const hasOverride = isVideo ? !!file?.videoSettings : !!file?.customSettings;
  // Settings are mutated in place on the store file object, which neither
  // changes the fileMap reference nor this memoized component's props —
  // bump a local counter so the controlled selects and preview refresh.
  const update = useUpdate();
  const global = useSettingsStore();

  const commit = () => {
    if (file) {
      eventEmitter.emit('update_file_item', file.path);
    }
    update();
  };

  const setVideo = (key: string, value: unknown) => {
    if (!file) return;
    file.videoSettings = { ...(file.videoSettings || {}), [key]: value };
    commit();
  };
  const setImage = (key: string, value: unknown) => {
    if (!file) return;
    file.customSettings = { ...(file.customSettings || {}), [key]: value };
    commit();
  };
  const resetOverride = () => {
    if (!file) return;
    if (isVideo) delete file.videoSettings;
    else delete file.customSettings;
    commit();
  };

  if (!file) return null;

  return (
    <div className='flex min-h-0 flex-1 flex-col overflow-auto'>
      <div className='border-b px-3 py-3'>
        <div className='flex items-center gap-2 truncate text-sm font-semibold'>
          <span className='truncate'>{file.name}</span>
          {hasOverride && <Badge variant='third'>{t('file_settings.active')}</Badge>}
        </div>
        <p className='text-muted-foreground text-xs'>
          {isVideo ? t('file_settings.video.description') : t('file_settings.image.description')}
        </p>
      </div>
      <CropPreview
        file={file}
        global={global}
        onPositionChange={(position) => {
          if (isVideo) setVideo('crop_position', position);
          else setImage('cropPosition', position);
        }}
      />
      {isVideo ? (
        <VideoForm file={file} global={global} onChange={setVideo} onReset={resetOverride} />
      ) : (
        <ImageForm file={file} global={global} onChange={setImage} onReset={resetOverride} />
      )}
    </div>
  );
}

interface FormProps {
  file: FileInfo;
  global: ReturnType<typeof useSettingsStore.getState>;
  onChange: (key: string, value: unknown) => void;
  onReset: () => void;
}

function VideoForm({ file, global, onChange, onReset }: FormProps) {
  const t = useI18n();
  const v = <K extends keyof VideoEncodeSettings>(key: K) =>
    file.videoSettings
      ? (file.videoSettings[key] as VideoEncodeSettings[K] | undefined)
      : undefined;
  const container = v('container') ?? global.video_container;
  const codec = v('codec') ?? global.video_codec;
  const qualityMode = v('quality_mode') ?? global.video_quality_mode;
  const crf = v('crf') ?? global.video_crf;
  const bitrate = v('bitrate_kbps') ?? global.video_bitrate_kbps;
  const framerate = v('framerate') ?? global.video_framerate;
  const resolution = v('resolution') ?? global.video_resolution;
  const rotation = v('rotation') ?? global.video_rotation;
  const aspect = v('aspect') ?? global.video_aspect;
  const audio = v('audio') ?? global.video_audio;
  const speed = v('speed') ?? global.video_speed;
  const customArgs = v('custom_args') ?? global.video_custom_args;
  const cropPosition = v('crop_position');

  const crfMax = codec === VideoCodec.Av1 || codec === VideoCodec.Vp9 ? 63 : 51;
  const command = useMemo(
    () =>
      buildVideoCommandPreview({
        container,
        codec,
        quality_mode: qualityMode,
        crf,
        bitrate_kbps: bitrate,
        framerate,
        resolution,
        rotation,
        aspect,
        audio,
        speed,
        custom_args: customArgs,
        crop_position: cropPosition,
      }),
    [
      container,
      codec,
      qualityMode,
      crf,
      bitrate,
      framerate,
      resolution,
      rotation,
      aspect,
      audio,
      speed,
      customArgs,
      cropPosition,
    ],
  );

  const applyPlatformPreset = (value: string) => {
    const preset = VIDEO_PLATFORM_PRESETS.find((item) => item.value === value);
    if (!preset) return;
    Object.entries(preset.settings).forEach(([key, value]) => onChange(key, value));
  };

  return (
    <ScrollArea className='min-h-0 flex-1'>
      <div className='space-y-1 px-6 py-3'>
        <Row
          title={t('video.settings.platform.title')}
          description={t('file_settings.platform.description')}
        >
          <Select value='' onValueChange={applyPlatformPreset}>
            <SelectTrigger className='w-[220px]'>
              <SelectValue placeholder={t('video.settings.platform.placeholder')} />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {VIDEO_PLATFORM_PRESETS.map((preset) => (
                  <SelectItem key={preset.value} value={preset.value}>
                    {t(`video.settings.platform.option.${preset.value}`)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Row>
        <Row
          title={t('video.settings.container.title')}
          description={t('video.settings.container.description')}
        >
          <Select value={container} onValueChange={(value) => onChange('container', value)}>
            <SelectTrigger className='w-[150px]'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.values(VideoContainer).map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`video.settings.container.option.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row
          title={t('video.settings.codec.title')}
          description={t('video.settings.codec.description')}
        >
          <Select value={codec} onValueChange={(value) => onChange('codec', value)}>
            <SelectTrigger className='w-[180px]'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.values(VideoCodec).map((value) => (
                <SelectItem
                  key={value}
                  value={value}
                  disabled={
                    container === VideoContainer.Webm &&
                    (value === VideoCodec.H264 || value === VideoCodec.Hevc)
                  }
                >
                  {t(`video.settings.codec.option.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row
          title={t('video.settings.quality.title')}
          description={t('video.settings.quality.description')}
        >
          <div className='flex items-center gap-x-2'>
            <Select value={qualityMode} onValueChange={(value) => onChange('quality_mode', value)}>
              <SelectTrigger className='w-[120px]'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.values(VideoQualityMode).map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`video.settings.quality.option.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {qualityMode === VideoQualityMode.Crf ? (
              <Input
                className='w-[80px]'
                type='number'
                min={0}
                max={crfMax}
                value={crf}
                onChange={(e) => {
                  const value = parseInt(e.target.value, 10);
                  if (!Number.isNaN(value)) onChange('crf', value);
                }}
              />
            ) : (
              <Input
                className='w-[100px]'
                type='number'
                min={100}
                value={bitrate}
                onChange={(e) => {
                  const value = parseInt(e.target.value, 10);
                  if (!Number.isNaN(value)) onChange('bitrate_kbps', value);
                }}
              />
            )}
          </div>
        </Row>
        <Row
          title={t('video.settings.framerate.title')}
          description={t('video.settings.framerate.description')}
        >
          <Select
            value={String(framerate)}
            onValueChange={(value) => onChange('framerate', parseInt(value, 10))}
          >
            <SelectTrigger className='w-[150px]'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[0, 60, 50, 30, 25, 24].map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {value === 0 ? t('video.settings.framerate.source') : `${value} fps`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row
          title={t('video.settings.resolution.title')}
          description={t('video.settings.resolution.description')}
        >
          <Select value={resolution} onValueChange={(value) => onChange('resolution', value)}>
            <SelectTrigger className='w-[150px]'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.values(VideoResolution).map((value) => (
                <SelectItem key={value} value={value}>
                  {value === VideoResolution.Source
                    ? t('video.settings.resolution.option.source')
                    : value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row
          title={t('video.settings.rotation.title')}
          description={t('video.settings.rotation.description')}
        >
          <Select value={rotation} onValueChange={(value) => onChange('rotation', value)}>
            <SelectTrigger className='w-[150px]'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.values(VideoRotation).map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`video.settings.rotation.option.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row
          title={t('video.settings.aspect.title')}
          description={t('video.settings.aspect.description')}
        >
          <Select value={aspect} onValueChange={(value) => onChange('aspect', value)}>
            <SelectTrigger className='w-[150px]'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.values(VideoAspect).map((value) => (
                <SelectItem key={value} value={value}>
                  {value === VideoAspect.Source
                    ? t('video.settings.aspect.option.source')
                    : t(`video.settings.aspect.option.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row
          title={t('video.settings.audio.title')}
          description={t('video.settings.audio.description')}
        >
          <Select value={audio} onValueChange={(value) => onChange('audio', value)}>
            <SelectTrigger className='w-[160px]'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.values(VideoAudio).map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`video.settings.audio.option.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row
          title={t('video.settings.speed.title')}
          description={t('video.settings.speed.description')}
        >
          <Select value={speed} onValueChange={(value) => onChange('speed', value)}>
            <SelectTrigger className='w-[150px]'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.values(VideoSpeed).map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`video.settings.speed.option.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row
          title={t('video.settings.custom_args.title')}
          description={t('video.settings.custom_args.description')}
        >
          <Input
            className='w-[240px] font-mono text-xs'
            placeholder='-map 0:v -c:v libx264 ...'
            value={customArgs}
            onChange={(e) => onChange('custom_args', e.target.value)}
          />
        </Row>
        <Row
          title={t('video.settings.command.title')}
          description={t('video.settings.command.description')}
        >
          <code className='block max-w-[260px] select-text break-all rounded-md bg-neutral-100 p-2 font-mono text-[11px] leading-relaxed text-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'>
            {command}
          </code>
        </Row>
        <div className='flex justify-end pt-3'>
          <Button variant='outline' size='sm' onClick={onReset}>
            {t('file_settings.reset')}
          </Button>
        </div>
      </div>
    </ScrollArea>
  );
}

function ImageForm({ file, global, onChange, onReset }: FormProps) {
  const t = useI18n();
  const c = <K extends keyof ImageFileCustomSettings>(
    key: K,
  ): ImageFileCustomSettings[K] | undefined => file.customSettings?.[key];
  const type = c('compressionType') ?? global.compression_type;
  const level = c('compressionLevel') ?? global.compression_level;
  const outputMode = c('outputMode') ?? global.compression_output;
  const suffix = c('saveAsFileSuffix') ?? global.compression_output_save_as_file_suffix;
  const folder = c('saveToFolder') ?? global.compression_output_save_to_folder;
  const resizeEnable = c('resizeEnable') ?? global.compression_resize_enable;
  const resizeDimensions = c('resizeDimensions') ?? global.compression_resize_dimensions;
  const resizeFit = c('resizeFit') ?? global.compression_resize_fit;

  return (
    <ScrollArea className='min-h-0 flex-1'>
      <div className='space-y-1 px-6 py-3'>
        <Row title={t('settings.compression.type.title')}>
          <Select value={type} onValueChange={(value) => onChange('compressionType', value)}>
            <SelectTrigger className='w-[140px]'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.values(CompressionType).map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`settings.compression.type.option.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row
          title={t('settings.compression.level.title')}
          description={t('settings.compression.level.description')}
        >
          <Select
            value={String(level)}
            onValueChange={(value) => onChange('compressionLevel', parseInt(value, 10))}
          >
            <SelectTrigger className='w-[120px]'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {([1, 2, 3, 4, 5] as const).map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {t(`settings.compression.level.option.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row
          title={t('settings.compression.output.title')}
          description={t('settings.compression.output.description')}
        >
          <Select value={outputMode} onValueChange={(value) => onChange('outputMode', value)}>
            <SelectTrigger className='w-[170px]'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.values(CompressionOutputMode).map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`settings.compression.output.option.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        {outputMode === CompressionOutputMode.SaveAsNewFile && (
          <Row
            title={t('settings.compression.output.option.save_as_new_file.title')}
            description={t('settings.compression.output.option.save_as_new_file.description')}
          >
            <Input
              className='w-[140px]'
              value={suffix}
              onChange={(e) => onChange('saveAsFileSuffix', e.target.value)}
            />
          </Row>
        )}
        {outputMode === CompressionOutputMode.SaveToNewFolder && (
          <Row
            title={t('settings.compression.output.option.save_to_new_folder.title')}
            description={t('settings.compression.output.option.save_to_new_folder.description')}
          >
            <Input
              className='w-[240px]'
              value={folder}
              onChange={(e) => onChange('saveToFolder', e.target.value)}
            />
          </Row>
        )}
        <Row
          title={t('settings.compression.resize.enable.title')}
          description={t('settings.compression.resize.enable.description')}
        >
          <Switch
            checked={resizeEnable}
            onCheckedChange={(value) => onChange('resizeEnable', value)}
          />
        </Row>
        {resizeEnable && (
          <>
            <Row
              title={t('settings.compression.resize.dimensions.title')}
              description={t('settings.compression.resize.dimensions.description')}
            >
              <div className='flex items-center gap-x-2'>
                <Input
                  className='w-[80px]'
                  type='number'
                  min={0}
                  value={resizeDimensions[0] === 0 ? '' : resizeDimensions[0]}
                  placeholder={t('settings.compression.resize.dimensions.auto')}
                  onChange={(e) => {
                    const value = parseInt(e.target.value, 10);
                    onChange('resizeDimensions', [
                      Number.isNaN(value) ? 0 : value,
                      resizeDimensions[1],
                    ]);
                  }}
                />
                <span className='text-neutral-400'>×</span>
                <Input
                  className='w-[80px]'
                  type='number'
                  min={0}
                  value={resizeDimensions[1] === 0 ? '' : resizeDimensions[1]}
                  placeholder={t('settings.compression.resize.dimensions.auto')}
                  onChange={(e) => {
                    const value = parseInt(e.target.value, 10);
                    onChange('resizeDimensions', [
                      resizeDimensions[0],
                      Number.isNaN(value) ? 0 : value,
                    ]);
                  }}
                />
              </div>
            </Row>
            <Row
              title={t('settings.compression.resize.fit.title')}
              description={t('settings.compression.resize.fit.description')}
            >
              <Select value={resizeFit} onValueChange={(value) => onChange('resizeFit', value)}>
                <SelectTrigger className='w-[140px]'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.values(ResizeFit).map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(`settings.compression.resize.fit.option.${value}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Row>
          </>
        )}
        <div className='flex justify-end pt-3'>
          <Button variant='outline' size='sm' onClick={onReset}>
            {t('file_settings.reset')}
          </Button>
        </div>
      </div>
    </ScrollArea>
  );
}

export default memo(FileSettingsDialog);
