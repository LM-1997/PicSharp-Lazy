import { memo } from 'react';
import { useI18n } from '@/i18n';
import useSettingsStore from '@/store/settings';
import useSelector from '@/hooks/useSelector';
import {
  SettingsKey,
  VideoContainer,
  VideoCodec,
  VideoQualityMode,
  VideoResolution,
  VideoRotation,
  VideoAspect,
  VideoAudio,
  VideoSpeed,
} from '@/constants';
import SettingItem from '../setting-item';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { buildVideoCommandPreview } from '@/utils/video';

import { VIDEO_PLATFORM_PRESETS, VIDEO_PRESET_SETTING_KEYS } from '@/utils/video-platform-presets';

export { VIDEO_PLATFORM_PRESETS } from '@/utils/video-platform-presets';

function Platform() {
  const t = useI18n();
  const presets = VIDEO_PLATFORM_PRESETS;
  const { set, ...state } = useSettingsStore(
    useSelector([
      'set',
      SettingsKey.VideoContainer,
      SettingsKey.VideoCodec,
      SettingsKey.VideoQualityMode,
      SettingsKey.VideoCrf,
      SettingsKey.VideoBitrateKbps,
      SettingsKey.VideoFramerate,
      SettingsKey.VideoResolution,
      SettingsKey.VideoRotation,
      SettingsKey.VideoAspect,
      SettingsKey.VideoAudio,
      SettingsKey.VideoSpeed,
    ]),
  );


  const matched = presets.find((preset) =>
    Object.entries(VIDEO_PRESET_SETTING_KEYS).every(
      ([key, setting]) => state[setting] === preset.settings[key as keyof typeof preset.settings],
    ),
  );

  const handleSelect = async (value: string) => {
    const preset = presets.find((item) => item.value === value);
    if (!preset) return;
    await set(SettingsKey.VideoPreset, preset.legacyPreset);
    await set(SettingsKey.VideoContainer, preset.settings.container);
    await set(SettingsKey.VideoCodec, preset.settings.codec);
    await set(SettingsKey.VideoQualityMode, preset.settings.quality_mode);
    await set(SettingsKey.VideoCrf, preset.settings.crf);
    await set(SettingsKey.VideoBitrateKbps, preset.settings.bitrate_kbps);
    await set(SettingsKey.VideoFramerate, preset.settings.framerate);
    await set(SettingsKey.VideoResolution, preset.settings.resolution);
    await set(SettingsKey.VideoRotation, VideoRotation.R0);
    await set(SettingsKey.VideoAspect, VideoAspect.Source);
    await set(SettingsKey.VideoAudio, preset.settings.audio);
    await set(SettingsKey.VideoSpeed, preset.settings.speed);
  };

  return (
    <SettingItem
      title={t('video.settings.platform.title')}
      description={t('video.settings.platform.description')}
    >
      <Select value={matched?.value} onValueChange={handleSelect}>
        <SelectTrigger className='w-[220px]'>
          <SelectValue placeholder={t('video.settings.platform.placeholder')} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {presets.map((preset) => (
              <SelectItem key={preset.value} value={preset.value}>
                {t(`video.settings.platform.option.${preset.value}`)}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </SettingItem>
  );
}

function Container() {
  const t = useI18n();
  const { video_container: value, set } = useSettingsStore(
    useSelector([SettingsKey.VideoContainer, 'set']),
  );
  const options = [
    { value: VideoContainer.Mp4, label: t('video.settings.container.option.mp4') },
    { value: VideoContainer.Mov, label: t('video.settings.container.option.mov') },
    { value: VideoContainer.Mkv, label: t('video.settings.container.option.mkv') },
    { value: VideoContainer.Webm, label: t('video.settings.container.option.webm') },
  ];
  return (
    <SettingItem
      title={t('video.settings.container.title')}
      description={t('video.settings.container.description')}
    >
      <Select
        value={value}
        onValueChange={(value: VideoContainer) => set(SettingsKey.VideoContainer, value)}
      >
        <SelectTrigger className='w-[160px]'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </SettingItem>
  );
}

function Codec() {
  const t = useI18n();
  const { video_codec: value, video_container: container, set } = useSettingsStore(
    useSelector([SettingsKey.VideoCodec, SettingsKey.VideoContainer, 'set']),
  );
  const options = [
    { value: VideoCodec.H264, label: t('video.settings.codec.option.h264') },
    { value: VideoCodec.Hevc, label: t('video.settings.codec.option.hevc') },
    { value: VideoCodec.Av1, label: t('video.settings.codec.option.av1') },
    { value: VideoCodec.Vp9, label: t('video.settings.codec.option.vp9') },
  ];
  return (
    <SettingItem
      title={t('video.settings.codec.title')}
      description={t('video.settings.codec.description')}
    >
      <Select
        value={value}
        onValueChange={(value: VideoCodec) => set(SettingsKey.VideoCodec, value)}
      >
        <SelectTrigger className='w-[200px]'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem
                key={option.value}
                value={option.value}
                disabled={
                  container === VideoContainer.Webm &&
                  (option.value === VideoCodec.H264 || option.value === VideoCodec.Hevc)
                }
              >
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </SettingItem>
  );
}

function Quality() {
  const t = useI18n();
  const {
    video_quality_mode: mode,
    video_crf: crf,
    video_bitrate_kbps: bitrate,
    video_codec: codec,
    set,
  } = useSettingsStore(
    useSelector([
      SettingsKey.VideoQualityMode,
      SettingsKey.VideoCrf,
      SettingsKey.VideoBitrateKbps,
      SettingsKey.VideoCodec,
      'set',
    ]),
  );

  const crfMax = codec === VideoCodec.Av1 || codec === VideoCodec.Vp9 ? 63 : 51;

  return (
    <SettingItem
      title={t('video.settings.quality.title')}
      description={t('video.settings.quality.description')}
    >
      <div className='flex items-center gap-x-2'>
        <Select
          value={mode}
          onValueChange={(value: VideoQualityMode) => set(SettingsKey.VideoQualityMode, value)}
        >
          <SelectTrigger className='w-[130px]'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value={VideoQualityMode.Crf}>
                {t('video.settings.quality.option.crf')}
              </SelectItem>
              <SelectItem value={VideoQualityMode.Bitrate}>
                {t('video.settings.quality.option.bitrate')}
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        {mode === VideoQualityMode.Crf ? (
          <div>
            <Input
              className='w-[90px]'
              type='number'
              min={0}
              max={crfMax}
              value={crf}
              onChange={(e) => {
                const value = parseInt(e.target.value, 10);
                if (!Number.isNaN(value)) set(SettingsKey.VideoCrf, value);
              }}
            />
          </div>
        ) : (
          <div>
            <Input
              className='w-[110px]'
              type='number'
              min={100}
              max={100000}
              value={bitrate}
              onChange={(e) => {
                const value = parseInt(e.target.value, 10);
                if (!Number.isNaN(value)) set(SettingsKey.VideoBitrateKbps, value);
              }}
            />
          </div>
        )}
      </div>
    </SettingItem>
  );
}

function Framerate() {
  const t = useI18n();
  const { video_framerate: value, set } = useSettingsStore(
    useSelector([SettingsKey.VideoFramerate, 'set']),
  );
  const options = [0, 60, 50, 30, 25, 24];
  return (
    <SettingItem
      title={t('video.settings.framerate.title')}
      description={t('video.settings.framerate.description')}
    >
      <Select
        value={String(value)}
        onValueChange={(value: string) => set(SettingsKey.VideoFramerate, parseInt(value, 10))}
      >
        <SelectTrigger className='w-[160px]'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option} value={String(option)}>
                {option === 0 ? t('video.settings.framerate.source') : `${option} fps`}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </SettingItem>
  );
}

function Resolution() {
  const t = useI18n();
  const { video_resolution: value, set } = useSettingsStore(
    useSelector([SettingsKey.VideoResolution, 'set']),
  );
  const options = [
    { value: VideoResolution.Source, label: t('video.settings.resolution.option.source') },
    { value: VideoResolution.P2160, label: t('video.settings.resolution.option.2160p') },
    { value: VideoResolution.P1440, label: t('video.settings.resolution.option.1440p') },
    { value: VideoResolution.P1080, label: t('video.settings.resolution.option.1080p') },
    { value: VideoResolution.P720, label: t('video.settings.resolution.option.720p') },
    { value: VideoResolution.P480, label: t('video.settings.resolution.option.480p') },
  ];
  return (
    <SettingItem
      title={t('video.settings.resolution.title')}
      description={t('video.settings.resolution.description')}
    >
      <Select
        value={value}
        onValueChange={(value: VideoResolution) => set(SettingsKey.VideoResolution, value)}
      >
        <SelectTrigger className='w-[160px]'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </SettingItem>
  );
}

function Rotation() {
  const t = useI18n();
  const { video_rotation: value, set } = useSettingsStore(
    useSelector([SettingsKey.VideoRotation, 'set']),
  );
  const options = [
    { value: VideoRotation.R0, label: t('video.settings.rotation.option.0') },
    { value: VideoRotation.R90, label: t('video.settings.rotation.option.90') },
    { value: VideoRotation.R180, label: t('video.settings.rotation.option.180') },
    { value: VideoRotation.R270, label: t('video.settings.rotation.option.270') },
  ];
  return (
    <SettingItem
      title={t('video.settings.rotation.title')}
      description={t('video.settings.rotation.description')}
    >
      <Select
        value={value}
        onValueChange={(value: VideoRotation) => set(SettingsKey.VideoRotation, value)}
      >
        <SelectTrigger className='w-[160px]'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </SettingItem>
  );
}

function Aspect() {
  const t = useI18n();
  const { video_aspect: value, set } = useSettingsStore(
    useSelector([SettingsKey.VideoAspect, 'set']),
  );
  const options = [
    { value: VideoAspect.Source, label: t('video.settings.aspect.option.source') },
    { value: VideoAspect.Landscape, label: t('video.settings.aspect.option.16:9') },
    { value: VideoAspect.Portrait, label: t('video.settings.aspect.option.9:16') },
    { value: VideoAspect.Square, label: t('video.settings.aspect.option.1:1') },
    { value: VideoAspect.Classic, label: t('video.settings.aspect.option.4:3') },
    { value: VideoAspect.PortraitClassic, label: t('video.settings.aspect.option.3:4') },
  ];
  return (
    <SettingItem
      title={t('video.settings.aspect.title')}
      description={t('video.settings.aspect.description')}
    >
      <Select
        value={value}
        onValueChange={(value: VideoAspect) => set(SettingsKey.VideoAspect, value)}
      >
        <SelectTrigger className='w-[160px]'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </SettingItem>
  );
}

function Audio() {
  const t = useI18n();
  const { video_audio: value, set } = useSettingsStore(
    useSelector([SettingsKey.VideoAudio, 'set']),
  );
  const options = [
    { value: VideoAudio.Auto, label: t('video.settings.audio.option.auto') },
    { value: VideoAudio.Aac192, label: t('video.settings.audio.option.aac192') },
    { value: VideoAudio.Aac128, label: t('video.settings.audio.option.aac128') },
    { value: VideoAudio.Mute, label: t('video.settings.audio.option.mute') },
  ];
  return (
    <SettingItem
      title={t('video.settings.audio.title')}
      description={t('video.settings.audio.description')}
    >
      <Select
        value={value}
        onValueChange={(value: VideoAudio) => set(SettingsKey.VideoAudio, value)}
      >
        <SelectTrigger className='w-[170px]'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </SettingItem>
  );
}

function Speed() {
  const t = useI18n();
  const { video_speed: value, set } = useSettingsStore(
    useSelector([SettingsKey.VideoSpeed, 'set']),
  );
  const options = [
    { value: VideoSpeed.Slow, label: t('video.settings.speed.option.slow') },
    { value: VideoSpeed.Medium, label: t('video.settings.speed.option.medium') },
    { value: VideoSpeed.Fast, label: t('video.settings.speed.option.fast') },
  ];
  return (
    <SettingItem
      title={t('video.settings.speed.title')}
      description={t('video.settings.speed.description')}
    >
      <Select
        value={value}
        onValueChange={(value: VideoSpeed) => set(SettingsKey.VideoSpeed, value)}
      >
        <SelectTrigger className='w-[160px]'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </SettingItem>
  );
}

function CustomArgs() {
  const t = useI18n();
  const { video_custom_args: value, set } = useSettingsStore(
    useSelector([SettingsKey.VideoCustomArgs, 'set']),
  );
  return (
    <SettingItem
      title={t('video.settings.custom_args.title')}
      description={t('video.settings.custom_args.description')}
    >
      <Input
        className='w-[260px] font-mono text-xs'
        placeholder='-tune animation -maxrate 5M ...'
        value={value}
        onChange={(e) => set(SettingsKey.VideoCustomArgs, e.target.value)}
      />
    </SettingItem>
  );
}

function CommandPreview() {
  const t = useI18n();
  const state = useSettingsStore(
    useSelector([
      SettingsKey.VideoContainer,
      SettingsKey.VideoCodec,
      SettingsKey.VideoQualityMode,
      SettingsKey.VideoCrf,
      SettingsKey.VideoBitrateKbps,
      SettingsKey.VideoFramerate,
      SettingsKey.VideoResolution,
      SettingsKey.VideoRotation,
      SettingsKey.VideoAspect,
      SettingsKey.VideoAudio,
      SettingsKey.VideoSpeed,
      SettingsKey.VideoCustomArgs,
    ]),
  );
  const command = buildVideoCommandPreview({
    container: state.video_container,
    codec: state.video_codec,
    quality_mode: state.video_quality_mode,
    crf: state.video_crf,
    bitrate_kbps: state.video_bitrate_kbps,
    framerate: state.video_framerate,
    resolution: state.video_resolution,
    rotation: state.video_rotation,
    aspect: state.video_aspect,
    audio: state.video_audio,
    speed: state.video_speed,
    custom_args: state.video_custom_args,
  });
  return (
    <SettingItem
      title={t('video.settings.command.title')}
      description={t('video.settings.command.description')}
    >
      <code className='block max-w-[300px] select-text break-all rounded-md bg-neutral-100 p-2 font-mono text-[11px] leading-relaxed text-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'>
        {command}
      </code>
    </SettingItem>
  );
}

function VideoAdvancedSettings() {
  return (
    <Card>
      <Platform />
      <Container />
      <Codec />
      <Quality />
      <Framerate />
      <Resolution />
      <Rotation />
      <Aspect />
      <Audio />
      <Speed />
      <CustomArgs />
      <CommandPreview />
    </Card>
  );
}

export default memo(VideoAdvancedSettings);
