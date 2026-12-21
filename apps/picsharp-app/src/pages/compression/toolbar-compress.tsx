import { memo, useRef, useContext, useEffect, useState } from 'react';
import { useUpdate } from 'ahooks';
import { Button } from '@/components/ui/button';
import { Sparkles, LoaderPinwheel } from 'lucide-react';
import useAppStore from '@/store/app';
import useCompressionStore from '@/store/compression';
import useSelector from '@/hooks/useSelector';
import { SettingsKey, CompressionMode, CompressionOutputMode } from '@/constants';
import { isValidArray, correctFloat, calProgress } from '@/utils';
import Compressor from '@/utils/compressor';
import { imageSpecsFor } from '@/utils/image-exports';
import { humanSize } from '@/utils/fs';
import { isString } from 'radash';
import { useI18n } from '@/i18n';
import useSettingsStore from '@/store/settings';
import { sendTextNotification } from '@/utils/notification';
import { ICompressor } from '@/utils/compressor';
import { cn } from '@/lib/utils';
import { convertFileSrc } from '@tauri-apps/api/core';
import message from '@/components/message';
import { AppContext } from '@/routes';
import { openSettingsWindow } from '@/utils/window';
import { useReport } from '@/hooks/useReport';
import { open } from '@tauri-apps/plugin-dialog';
import { stat } from '@tauri-apps/plugin-fs';
import { captureError } from '@/utils';

function ToolbarCompress() {
  const { sidecar, imageTempDir } = useAppStore(useSelector(['sidecar', 'imageTempDir']));
  const { selectedFiles, fileMap, setInCompressing, inCompressing, eventEmitter } =
    useCompressionStore(
      useSelector([
        'selectedFiles',
        'fileMap',
        'setInCompressing',
        'inCompressing',
        'eventEmitter',
      ]),
    );
  const {
    [SettingsKey.TinypngApiKeys]: tinypngApiKeys,
    [SettingsKey.CompressionMode]: compressionMode,
    [SettingsKey.CompressionOutput]: outputMode,
    [SettingsKey.CompressionOutputSaveToFolder]: saveToFolder,
    [SettingsKey.CompressionOutputSaveAsFileSuffix]: saveAsFileSuffix,
    [SettingsKey.CompressionThresholdEnable]: thresholdEnable,
    [SettingsKey.CompressionThresholdValue]: thresholdValue,
    [SettingsKey.CompressionConvertEnable]: convertEnable,
    [SettingsKey.CompressionType]: compressionType,
    [SettingsKey.CompressionLevel]: compressionLevel,
    [SettingsKey.CompressionConvert]: convertTypes,
    [SettingsKey.CompressionConvertAlpha]: convertAlpha,
    [SettingsKey.CompressionResizeDimensions]: resizeDimensions,
    [SettingsKey.CompressionResizeEnable]: resizeEnable,
    [SettingsKey.CompressionResizeFit]: resizeFit,
    [SettingsKey.CompressionWatermarkType]: watermarkType,
    [SettingsKey.CompressionWatermarkPosition]: watermarkPosition,
    [SettingsKey.CompressionWatermarkText]: watermarkText,
    [SettingsKey.CompressionWatermarkTextColor]: watermarkTextColor,
    [SettingsKey.CompressionWatermarkFontSize]: watermarkFontSize,
    [SettingsKey.CompressionWatermarkImagePath]: watermarkImagePath,
    [SettingsKey.CompressionWatermarkImageOpacity]: watermarkImageOpacity,
    [SettingsKey.CompressionWatermarkImageScale]: watermarkImageScale,
    [SettingsKey.CompressionKeepMetadata]: keepMetadata,
  } = useSettingsStore(
    useSelector([
      SettingsKey.TinypngApiKeys,
      SettingsKey.CompressionMode,
      SettingsKey.CompressionOutput,
      SettingsKey.CompressionOutputSaveToFolder,
      SettingsKey.CompressionOutputSaveAsFileSuffix,
      SettingsKey.CompressionThresholdEnable,
      SettingsKey.CompressionThresholdValue,
      SettingsKey.CompressionConvertEnable,
      SettingsKey.CompressionType,
      SettingsKey.CompressionLevel,
      SettingsKey.CompressionConvert,
      SettingsKey.CompressionConvertAlpha,
      SettingsKey.CompressionResizeDimensions,
      SettingsKey.CompressionResizeEnable,
      SettingsKey.CompressionResizeFit,
      SettingsKey.CompressionWatermarkType,
      SettingsKey.CompressionWatermarkPosition,
      SettingsKey.CompressionWatermarkText,
      SettingsKey.CompressionWatermarkTextColor,
      SettingsKey.CompressionWatermarkFontSize,
      SettingsKey.CompressionWatermarkImagePath,
      SettingsKey.CompressionWatermarkImageOpacity,
      SettingsKey.CompressionWatermarkImageScale,
      SettingsKey.CompressionKeepMetadata,
    ]),
  );
  const t = useI18n();
  const r = useReport();
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const { messageApi } = useContext(AppContext);
  const update = useUpdate();
  useEffect(() => {
    eventEmitter.on('update_file_item', update);
    return () => {
      eventEmitter.off('update_file_item', update);
    };
  }, [eventEmitter]);
  const [checking, setChecking] = useState(false);
  const [issue, setIssue] = useState<{ keys: boolean; imagePaths: string[]; videoFolder: boolean }>();
  const exportLock = useRef(false);
  const disabledCompress =
    checking ||
    inCompressing ||
    !selectedFiles.some(
      (file) =>
        fileMap.get(file)?.status === ICompressor.Status.Pending ||
        fileMap.get(file)?.status === ICompressor.Status.Failed ||
        fileMap.get(file)?.status === ICompressor.Status.Undone ||
        fileMap.get(file)?.status === ICompressor.Status.Cancelled,
    );

  const handleCompress = async (local = false) => {
    if (exportLock.current) return;
    exportLock.current = true;
    setChecking(true);
    const { selectedFiles, fileMap } = useCompressionStore.getState();
    const candidates = selectedFiles.map((path) => fileMap.get(path)).filter((file) =>
      file && [ICompressor.Status.Pending, ICompressor.Status.Failed, ICompressor.Status.Undone, ICompressor.Status.Cancelled].includes(file.status),
    );
    const outputFor = (file: FileInfo) => file.customSettings?.outputMode ?? outputMode;
    const folderFor = (file: FileInfo) => file.customSettings?.saveToFolder ?? saveToFolder;
    const isDirectory = async (path: string) => {
      if (!path) return false;
      try {
        return (await stat(path)).isDirectory;
      } catch {
        return false;
      }
    };
    let fulfilled = 0;
    let rejected = 0;
    let files: FileInfo[] = [];
    const rejectedList = [];
    const startTime = Date.now();
    try {
      const hasKeys = isValidArray(tinypngApiKeys);
      const missingKeys = !local && compressionMode === CompressionMode.Remote && !hasKeys;
      const images = candidates.filter((file) => file.mediaType !== 'video');
      const folders = new Set(images.filter((file) => outputFor(file) === CompressionOutputMode.SaveToNewFolder).map(folderFor));
      const invalid = new Set(
        (await Promise.all([...folders].map(async (path) => [path, await isDirectory(path)] as const)))
          .filter(([, valid]) => !valid).map(([path]) => path),
      );
      const blocked = images.filter((file) => outputFor(file) === CompressionOutputMode.SaveToNewFolder && invalid.has(folderFor(file)));
      const videoFolder = useSettingsStore.getState()[SettingsKey.VideoOutputFolder];
      const invalidVideoFolder = !!videoFolder && candidates.some((file) => file.mediaType === 'video') && !(await isDirectory(videoFolder));
      const keys = missingKeys && images.some((file) => !imageSpecsFor(file).length);
      setIssue(keys || blocked.length || invalidVideoFolder
        ? { keys, imagePaths: blocked.map((file) => file.path), videoFolder: invalidVideoFolder }
        : undefined);
      files = candidates.filter((file) => file.mediaType === 'video' ? !invalidVideoFolder : (!missingKeys || imageSpecsFor(file).length > 0) && !blocked.includes(file));
      const overwrite = files.filter((file) => file.mediaType !== 'video' && !imageSpecsFor(file).length && outputFor(file) === CompressionOutputMode.Overwrite);
      if (overwrite.length) {
        const approved = await message.confirm({
          title: t('export.overwrite_title'),
          description: t('export.overwrite_description', { count: overwrite.length }),
          confirmText: t('export.overwrite'),
          cancelText: t('cancel'),
        });
        if (!approved) files = files.filter((file) => !overwrite.includes(file));
      }
      if (!files.length) return;
      r('classic_compress_start', { files_num: files.length });
      setInCompressing(true);
      for (const file of files) file.status = ICompressor.Status.Processing;

      eventEmitter.emit('update_file_item', 'all');
      await new Compressor({
        compressionMode: local || !hasKeys ? CompressionMode.Local : compressionMode,
        compressionLevel,
        compressionType,
        limitCompressRate: thresholdEnable ? thresholdValue : undefined,
        tinifyApiKeys: tinypngApiKeys.map((key) => key.api_key),
        save: {
          mode: outputMode,
          newFileSuffix: saveAsFileSuffix,
          newFolderPath: saveToFolder,
        },
        tempDir: imageTempDir,
        sidecarDomain: sidecar?.origin,
        convertEnable,
        convertTypes,
        convertAlpha,
        resizeDimensions,
        resizeEnable,
        resizeFit,
        watermarkType,
        watermarkPosition,
        watermarkText,
        watermarkTextColor,
        watermarkFontSize,
        watermarkImagePath,
        watermarkImageOpacity,
        watermarkImageScale,
        keepMetadata: keepMetadata,
      }).compress(
        files,
        (res) => {
          const targetFile = fileMap.get(res.input_path);
          if (targetFile) {
            fulfilled++;
            targetFile.status = ICompressor.Status.Completed;
            if (res.compression_rate > 0 || targetFile.mediaType === 'video') {
              targetFile.compressedBytesSize = res.output_size;
              targetFile.compressedDiskSize = res.output_size;
              targetFile.formattedCompressedBytesSize = humanSize(res.output_size);
              targetFile.compressRate = `${correctFloat(Math.abs(res.compression_rate) * 100)}%`;
              targetFile.ssim = res.ssim;
            } else {
              targetFile.compressedBytesSize = targetFile.bytesSize;
              targetFile.compressedDiskSize = targetFile.diskSize;
              targetFile.formattedCompressedBytesSize = humanSize(targetFile.bytesSize);
              targetFile.compressRate = '0%';
            }
            if (targetFile.mediaType !== 'video')
              targetFile.assetPath = convertFileSrc(res.output_path);
            targetFile.outputPath = res.output_path;
            targetFile.originalTempPath = res.original_temp_path;
            targetFile.originalTempPathConverted = res.original_temp_path
              ? convertFileSrc(res.original_temp_path)
              : '';
            targetFile.saveType = targetFile.imageExportResults?.length ? undefined : outputFor(targetFile);
            if (isValidArray(res.convert_results)) {
              targetFile.convertResults = res.convert_results;
            }
          } else {
            rejected++;
            rejectedList.push(res);
            r('file_not_found_after_compression', {
              success: true,
              data: res,
            });
          }
          eventEmitter.emit('update_file_item', res.input_path);
          if (indicatorRef.current) {
            indicatorRef.current.textContent = `${calProgress(fulfilled + rejected, files.length)}%`;
          }
        },
        (res) => {
          rejected++;
          rejectedList.push(res);
          const targetFile = fileMap.get(res.input_path);
          if (targetFile) {
            targetFile.status =
              targetFile.videoPhase === 'cancelled'
                ? ICompressor.Status.Cancelled
                : ICompressor.Status.Failed;
            if (isString(res.error)) {
              targetFile.errorMessage = res.error;
            } else {
              targetFile.errorMessage = res.error.toString();
            }
            eventEmitter.emit('update_file_item', res.input_path);
          } else {
            r('file_not_found_after_compression', {
              success: false,
              data: res,
            });
          }
          if (indicatorRef.current) {
            indicatorRef.current.textContent = `${calProgress(fulfilled + rejected, files.length)}%`;
          }
        },
      );
      messageApi?.success(
        t('tips.compress_completed', {
          fulfilled,
          rejected,
          total: files.length,
        }),
      );
      sendTextNotification(
        t('common.compress_completed'),
        t('tips.compress_completed', {
          fulfilled,
          rejected,
          total: files.length,
        }),
      );
      r('classic_compress_completed', {
        fulfilled,
        rejected,
        total: files.length,
        rejectedList: rejectedList.slice(0, 10),
        costTime: Date.now() - startTime,
      });
    } catch (error) {
      captureError(error);
      r('classic_compress_failed', {
        fulfilled,
        rejected,
        total: files.length,
        error: error.toString(),
        rejectedList: rejectedList.slice(0, 10),
        costTime: Date.now() - startTime,
      });
      messageApi?.error(t('common.compress_failed_msg'));
      sendTextNotification(t('common.compress_failed'), t('common.compress_failed_msg'));
    } finally {
      if (indicatorRef.current) {
        indicatorRef.current.textContent = '0%';
      }
      setInCompressing(false);
      setChecking(false);
      exportLock.current = false;
    }
  };

  // Triggered by the restart toolbar button after file states are reset
  const handleCompressRef = useRef(handleCompress);
  useEffect(() => {
    handleCompressRef.current = handleCompress;
  });
  useEffect(() => {
    const handler = () => {
      handleCompressRef.current();
    };
    eventEmitter.on('restart_compress', handler);
    return () => {
      eventEmitter.off('restart_compress', handler);
    };
  }, [eventEmitter]);

  const chooseFolder = async (video: boolean) => {
    try {
      const directory = await open({ directory: true, multiple: false });
      if (!directory) return;
      if (video) {
        await useSettingsStore.getState().set(SettingsKey.VideoOutputFolder, directory);
      } else {
        const { fileMap } = useCompressionStore.getState();
        for (const path of issue?.imagePaths ?? []) {
          const file = fileMap.get(path);
          if (file) file.customSettings = { ...file.customSettings, saveToFolder: directory };
        }
      }
      await handleCompress();
    } catch (error) {
      captureError(error);
      messageApi?.error(t('common.compress_failed_msg'));
    }
  };

  return (
    <div className='flex flex-wrap items-center justify-end gap-2'>
      {issue?.keys && (
        <div className='flex flex-wrap items-center gap-2 text-sm' role='status'>
          <span>{t('export.missing_key')}</span>
          <Button size='sm' variant='outline' disabled={checking || inCompressing} onClick={() => handleCompress(true)}>
            {t('export.use_local')}
          </Button>
          <Button size='sm' variant='ghost' onClick={() => openSettingsWindow({ subpath: 'tinypng', hash: 'tinypng-api-keys' })}>
            {t('export.configure_key')}
          </Button>
        </div>
      )}
      {!!issue?.imagePaths.length && (
        <Button size='sm' variant='outline' disabled={checking || inCompressing} onClick={() => chooseFolder(false)}>
          {t('export.choose_image_folder')}
        </Button>
      )}
      {issue?.videoFolder && (
        <Button size='sm' variant='outline' disabled={checking || inCompressing} onClick={() => chooseFolder(true)}>
          {t('export.choose_video_folder')}
        </Button>
      )}
      <Button size='sm' disabled={disabledCompress} onClick={() => handleCompress()} className='relative'>
      <div
        className={cn(
          'absolute inset-0 flex items-center justify-center gap-2 opacity-0 transition-opacity duration-300',
          inCompressing && 'opacity-100',
        )}
      >
        <LoaderPinwheel className='h-4 w-4 animate-spin' />
        <span ref={indicatorRef}>0%</span>
      </div>
      <div
        className={cn(
          'flex items-center justify-center gap-2 transition-opacity duration-300',
          inCompressing && 'opacity-0',
        )}
      >
        <Sparkles className='h-4 w-4' />
        <span>{t('export.start')}</span>
      </div>
      </Button>
    </div>
  );
}

export default memo(ToolbarCompress);
