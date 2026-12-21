import { memo, useEffect, useRef, useContext, useState } from 'react';
import { openPath, revealItemInDir } from '@tauri-apps/plugin-opener';
import useCompressionStore from '@/store/compression';
import useSelector from '@/hooks/useSelector';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/i18n';
import { useUpdate } from 'ahooks';
import { exists } from '@tauri-apps/plugin-fs';
import { getOSPlatform, isValidArray } from '@/utils';
import { convertFileSrc } from '@tauri-apps/api/core';
import { dirname } from '@tauri-apps/api/path';
import { RefreshCw, Ellipsis, Film, X, Play, SlidersHorizontal } from 'lucide-react';
import { calImageWindowSize, spawnWindow, createWebviewWindow } from '@/utils/window';
import { WebviewWindow, getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { ICompressor } from '@/utils/compressor';
import { undoSave } from '@/utils/fs';
import { Divider, Tooltip } from 'antd';
import { AppContext } from '@/routes';
import {
  ContextMenu,
  ImperativeContextMenuNode,
  ImperativeContextMenuItem,
} from '@/components/context-menu';
import ImageViewer, { ImageViewerRef } from '@/components/image-viewer';
import useAppStore from '@/store/app';
import { copyImage } from '@/utils/clipboard';
import ImgTag from '@/components/img-tag';
import { Button } from '@/components/ui/button';
import FileSettingsDialog from './file-settings-dialog';
import { Progress } from '@/components/ui/progress';
import { cancelVideo, compressVideo, videoTime, requestVideoPreview } from '@/utils/video';
import { retryImageExport } from '@/utils/image-exports';
import { useTranslation } from 'react-i18next';
export interface FileCardProps {
  path: FileInfo['path'];
  selected?: boolean;
  editing?: boolean;
  selectionDisabled?: boolean;
  onSelect?: (next: boolean) => void;
  onEdit?: () => void;
}

function FileCard(props: FileCardProps) {
  const { path, selected, editing, selectionDisabled, onSelect, onEdit } = props;
  const update = useUpdate();
  const t = useI18n();
  const { i18n } = useTranslation();
  const zh = i18n.resolvedLanguage === 'zh-CN';
  const [retrying, setRetrying] = useState('');
  const { eventEmitter, fileMap, imageExportSpecs, inCompressing } = useCompressionStore(
    useSelector(['eventEmitter', 'fileMap', 'imageExportSpecs', 'inCompressing']),
  );
  const file = fileMap.get(path);
  const imgRef = useRef<ImageViewerRef>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { messageApi } = useContext(AppContext);
  const { sidecar } = useAppStore(useSelector(['sidecar']));

  const handleRevealFile = async (event: React.MouseEvent<HTMLDivElement>) => {
    const src = event.currentTarget.dataset.src;
    if (src && (await exists(src))) {
      revealItemInDir(src);
    } else {
      messageApi?.error(t('tips.file_not_exists'));
    }
  };

  const fileContextMenuHandler = async (event: React.MouseEvent<HTMLElement>) => {
    event.preventDefault();
    const FILE_REVEAL_LABELS = {
      macos: t('compression.file_action.reveal_in_finder'),
      windows: t('compression.file_action.reveal_in_exploer'),
      linux: t('compression.file_action.reveal_in_exploer'),
      default: t('compression.file_action.reveal_in_exploer'),
    };
    const osPlatform = getOSPlatform();
    const fileRevealLabel = FILE_REVEAL_LABELS[osPlatform] || FILE_REVEAL_LABELS.default;
    const menuItems: ImperativeContextMenuNode[] = [];
    const compareMenuItem: ImperativeContextMenuItem = {
      type: 'item',
      name: t('compression.file_action.compare_file'),
      onClick: async () => {
        try {
          if (imgRef.current) {
            const dimensions = imgRef.current.getDimensions();
            if (!dimensions) return;
            const [width, height] = calImageWindowSize(dimensions.width, dimensions.height);
            const label = `picsharp_compare_${file.id}`;

            const targetWindow = await WebviewWindow.getByLabel(label);
            if (targetWindow) {
              targetWindow.show();
              targetWindow.setFocus();
            } else {
              const window = await createWebviewWindow(label, {
                url: '/image-compare',
                title: file.name,
                width,
                height,
                minWidth: 460,
                minHeight: 460,
              });
              window.once('loaded', () => {
                window.emitTo(label, 'compare_file', {
                  file,
                });
              });
              // spawnWindow(
              //   {
              //     mode: 'compress:compare',
              //     file,
              //   },
              //   {
              //     label,
              //     title: t('compression.file_action.compare_file', { name: file.name }),
              //     width,
              //     height,
              //     resizable: false,
              //     hiddenTitle: true,
              //   },
              // );
            }
          }
        } catch (err) {
          console.error('image compare error', err);
        }
      },
    };
    const openFileMenuItem: ImperativeContextMenuItem = {
      type: 'item',
      name: t('compression.file_action.open_file'),
      onClick: async () => {
        let path = file.status === ICompressor.Status.Completed ? file.outputPath : file.path;
        if (await exists(path)) {
          openPath(path);
        } else {
          messageApi?.error(t('tips.file_not_exists'));
        }
      },
    };
    const revealMenuItem: ImperativeContextMenuItem = {
      type: 'item',
      name: fileRevealLabel,
      onClick: async () => {
        let path = file.status === ICompressor.Status.Completed ? file.outputPath : file.path;
        if (await exists(path)) {
          revealItemInDir(path);
        } else {
          messageApi?.error(t('tips.file_not_exists'));
        }
      },
    };
    const copyPathMenuItem: ImperativeContextMenuItem = {
      type: 'item',
      name: t('compression.file_action.copy_path'),
      onClick: async () => {
        let path = file.status === ICompressor.Status.Completed ? file.outputPath : file.path;
        await writeText(path);
        messageApi?.success(t('tips.file_path_copied'));
      },
    };
    const copyFileMenuItem: ImperativeContextMenuItem = {
      type: 'item',
      name: t('compression.file_action.copy_file'),
      onClick: async () => {
        try {
          if (!sidecar?.origin) {
            throw new Error('Sidecar not ready');
          }
          let path = file.status === ICompressor.Status.Completed ? file.outputPath : file.path;
          const { status, message } = await copyImage(path, sidecar?.origin);
          if (status === 'success') {
            messageApi?.success(t('tips.file_copied'));
          } else {
            throw new Error(message);
          }
        } catch (error) {
          messageApi?.error(t('tips.file_copy_failed'));
        }
      },
    };
    const copyAsMarkdownMenuItem: ImperativeContextMenuItem = {
      type: 'item',
      name: t('compression.file_action.copy_as_markdown'),
      onClick: async () => {
        let path = file.status === ICompressor.Status.Completed ? file.outputPath : file.path;
        await writeText(`![${file.name}](${path})`);
        messageApi?.success(t('tips.markdown_code_copied'));
      },
    };

    const copyAsBase64MenuItem: ImperativeContextMenuItem = {
      type: 'item',
      name: t('compression.file_action.copy_as_base64'),
      onClick: async () => {
        let path = file.status === ICompressor.Status.Completed ? file.outputPath : file.path;
        if (sidecar?.origin) {
          try {
            messageApi?.loading(t('tips.copying'));
            const response = await fetch(`${sidecar?.origin}/api/codec/base64`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ input_path: path }),
            });
            const data = await response.json();
            await writeText(data.data);
            messageApi?.destroy();
            messageApi?.success(t('tips.copied_success'));
          } catch (error) {
            messageApi?.error(t('tips.copied_failed'));
          }
        } else {
          messageApi?.error(t('tips.copied_failed'));
        }
      },
    };
    const undoMenuItem: ImperativeContextMenuItem = {
      type: 'item',
      name: t('compression.file_action.undo'),
      onClick: async () => {
        const { success, message: undoMessage } = await undoSave(file);
        if (success) {
          file.status = ICompressor.Status.Undone;
          file.compressRate = '';
          file.compressedBytesSize = 0;
          file.compressedDiskSize = 0;
          file.formattedCompressedBytesSize = '';
          file.assetPath = convertFileSrc(file.path);
          file.outputPath = '';
          file.originalTempPath = '';
          file.originalTempPathConverted = '';
          file.saveType = null;
          update();
          messageApi?.success(t(undoMessage as any));
        } else {
          messageApi?.error(t(undoMessage as any));
        }
      },
    };

    if (
      file.status === ICompressor.Status.Completed &&
      file.outputPath &&
      file.originalTempPath &&
      file.originalTempPathConverted &&
      imgRef.current
    ) {
      menuItems.push(compareMenuItem);
      menuItems.push({
        type: 'separator',
      });
    }
    if (
      file.status === ICompressor.Status.Completed &&
      file.outputPath &&
      file.originalTempPath &&
      file.originalTempPathConverted
    ) {
      menuItems.push(undoMenuItem);
      menuItems.push({
        type: 'separator',
      });
    }
    const settingsMenuItem: ImperativeContextMenuItem = {
      type: 'item',
      name: t('compression.file_action.file_settings'),
      onClick: async () => {
        if (onEdit) onEdit();
        else setSettingsOpen(true);
      },
    };
    menuItems.push(settingsMenuItem);
    menuItems.push(openFileMenuItem);
    menuItems.push(revealMenuItem);
    menuItems.push({
      type: 'separator',
    });
    menuItems.push({
      type: 'item',
      name: t('compression.file_action.copy'),
      children:
        file.mediaType === 'video'
          ? [copyPathMenuItem]
          : [copyPathMenuItem, copyFileMenuItem, copyAsMarkdownMenuItem, copyAsBase64MenuItem],
    });
    ContextMenu.open({
      x: event.clientX,
      y: event.clientY,
      items: menuItems,
    });
  };

  useEffect(() => {
    const updateFn = (signal: FileInfo['path'] | 'all') => {
      if (signal === path || signal === 'all') {
        update();
      }
    };
    eventEmitter.on('update_file_item', updateFn);
    return () => {
      eventEmitter.off('update_file_item', updateFn);
    };
  }, [path]);

  useEffect(() => {
    if (file?.mediaType !== 'video' || file.videoThumbnail || !cardRef.current) return;
    let active = true;
    let loaded = false;
    let request: ReturnType<typeof requestVideoPreview> | undefined;
    let nearby = false;
    const refreshPreview = () => {
      if (!nearby || document.visibilityState !== 'visible') {
        request?.cancel();
        request = undefined;
        return;
      }
      if (request || loaded) return;
      const current = requestVideoPreview(path);
      request = current;
      current.promise
        .then((preview) => {
          if (!active || request !== current || !preview) return;
          loaded = true;
          file.videoInfo = preview.info;
          file.videoThumbnail = preview.thumbnail ? convertFileSrc(preview.thumbnail) : '';
          update();
        })
        .catch(() => {
          /* The compression task reports actionable read errors. */
        });
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        nearby = entry.isIntersecting;
        refreshPreview();
      },
      { rootMargin: '200px' },
    );
    document.addEventListener('visibilitychange', refreshPreview);
    observer.observe(cardRef.current);
    return () => {
      active = false;
      observer.disconnect();
      document.removeEventListener('visibilitychange', refreshPreview);
      request?.cancel();
    };
  }, [path, file]);

  if (!file) return null;

  const formattedCompressRate =
    file.compressRate && `${Math.round(Number.parseFloat(file.compressRate))}%`;

  return (
    <div
      ref={cardRef}
      className={cn(
        'bg-background group relative rounded-lg border transition-all duration-300 hover:shadow-lg dark:border-neutral-700',
        editing && 'ring-primary ring-2',
      )}
      onContextMenu={fileContextMenuHandler}
    >
      <div
        className='text-0 relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-md bg-neutral-200/30 dark:bg-neutral-800/80'
        style={{
          backgroundImage: `
            linear-gradient(45deg, rgba(0,0,0,0.4) 25%, transparent 25%),
            linear-gradient(-45deg, rgba(0,0,0,0.4) 25%, transparent 25%),
            linear-gradient(45deg, transparent 75%, rgba(0,0,0,0.4) 75%),
            linear-gradient(-45deg, transparent 75%, rgba(0,0,0,0.4) 75%)
          `,
          backgroundSize: '12px 12px',
          backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
        }}
      >
        {onSelect && (
          <input
            type='checkbox'
            checked={selected}
            disabled={selectionDisabled}
            onChange={(event) => onSelect(event.target.checked)}
            aria-label={file.name}
            className='absolute left-2 top-2 z-10 h-4 w-4 cursor-pointer accent-indigo-600'
          />
        )}
        {onEdit && (
          <Button
            variant='secondary'
            size='icon'
            className='absolute right-9 top-2 z-10 h-6 w-6'
            disabled={selectionDisabled}
            aria-label={t('compression.file_action.file_settings')}
            onClick={onEdit}
          >
            <SlidersHorizontal className='size-3' />
          </Button>
        )}
        <Button
          variant='ghost'
          size='icon'
          className='absolute right-2 top-2 z-10 flex h-6 w-6 items-center justify-center rounded-sm opacity-0 transition-all duration-300 group-hover:bg-neutral-200/30 group-hover:opacity-100 dark:group-hover:bg-neutral-600/70'
          onClick={fileContextMenuHandler}
        >
          <Ellipsis className='h-4 w-4' />
        </Button>
        {file.mediaType === 'video' ? (
          <button
            className='relative flex h-full w-full items-center justify-center'
            aria-label={t('compression.file_action.open_file')}
            onClick={() =>
              openPath(file.outputPath || file.path).catch((error) =>
                messageApi?.error(String(error)),
              )
            }
          >
            {file.videoThumbnail ? (
              <img
                src={file.videoThumbnail}
                alt={file.name}
                className='h-full w-full object-contain'
              />
            ) : (
              <Film className='h-10 w-10 text-neutral-400' />
            )}
            <Play className='absolute h-8 w-8 rounded-full bg-black/50 p-2 text-white' />
            {file.videoInfo && (
              <span className='absolute bottom-2 right-2 rounded bg-black/60 px-1 text-xs text-white'>
                {videoTime(file.videoInfo.duration)}
              </span>
            )}
          </button>
        ) : (
          <ImageViewer
            src={file.assetPath}
            size={
              file.status === ICompressor.Status.Completed
                ? file.compressedBytesSize
                : file.bytesSize
            }
            path={file.status === ICompressor.Status.Completed ? file.outputPath : file.path}
            ext={file.ext}
            ref={imgRef}
            imgClassName='aspect-[4/3]'
          />
        )}
      </div>
      <div className='px-1 pb-1'>
        <Tooltip title={file.path} arrow={false}>
          <div className='flex items-center gap-1'>
            <ImgTag type={file.ext} />
            <div
              className='text-foreground text-md min-w-0 flex-1 truncate font-normal'
              title={file.name}
            >
              {file.name}
            </div>
          </div>
        </Tooltip>
        <div className='flex flex-wrap items-center justify-between gap-x-1 gap-y-0.5'>
          <div className='flex min-w-0 flex-wrap items-center gap-x-1 whitespace-nowrap'>
            <Tooltip
              title={t('tips.file_size', {
                bytes: file.bytesSize?.toLocaleString(),
                formatted_disk_size: file.formattedDiskSize,
              })}
            >
              <span
                className={cn(
                  'text-[12px] text-gray-500',
                  file.status === ICompressor.Status.Completed &&
                    file.compressedBytesSize &&
                    'line-through',
                )}
              >
                {file.formattedBytesSize}
              </span>
            </Tooltip>
            {file.status === ICompressor.Status.Completed && file.compressedBytesSize && (
              <span className='text-[12px] text-gray-500'>{file.formattedCompressedBytesSize}</span>
            )}
          </div>
          {file.status === ICompressor.Status.Completed && file.compressRate ? (
            <div className='flex items-center gap-1'>
              <span
                className={cn(
                  'text-[12px] font-bold text-gray-500',
                  file.compressedBytesSize <= file.bytesSize ? 'text-green-500' : 'text-red-500',
                )}
              >
                {file.compressedBytesSize <= file.bytesSize
                  ? `-${formattedCompressRate}`
                  : `+${formattedCompressRate}`}
              </span>
            </div>
          ) : (
            <StatusBadge
              status={file.status}
              errorMessage={file.errorMessage}
              videoPhase={file.videoPhase}
            />
          )}
        </div>
        {file.mediaType === 'video' && (
          <div className='mt-1 space-y-1 text-xs text-neutral-500'>
            {file.videoInfo && (
              <div>
                {file.videoInfo.width} × {file.videoInfo.height} ·{' '}
                {Number(file.videoInfo.fps.toFixed(2))} fps{file.videoInfo.hdr ? ' · HDR' : ''}
              </div>
            )}
            {file.status === ICompressor.Status.Processing && (
              <>
                <Progress value={(file.videoProgress?.fraction || 0) * 100} className='h-1' />
                <div className='flex items-center justify-between gap-1'>
                  <span>
                    {file.videoPhase === 'processing'
                      ? `${Math.floor((file.videoProgress?.fraction || 0) * 100)}% · ${file.videoProgress?.speed?.toFixed(2) || '0.00'}×`
                      : '0%'}
                  </span>
                  <Button
                    size='icon'
                    variant='ghost'
                    className='h-6 w-6'
                    aria-label={t('cancel')}
                    disabled={!['pending', 'processing'].includes(file.videoPhase)}
                    onClick={() =>
                      cancelVideo(path).catch((error) => messageApi?.error(String(error)))
                    }
                  >
                    <X className='h-3 w-3' />
                  </Button>
                </div>
                {file.videoProgress?.remaining != null && (
                  <div>
                    {t('video.remaining', { time: videoTime(file.videoProgress.remaining) })}
                  </div>
                )}
              </>
            )}
            {[ICompressor.Status.Failed, ICompressor.Status.Cancelled].includes(file.status) && (
              <Button
                variant='ghost'
                size='sm'
                className='h-6 w-full'
                onClick={() =>
                  compressVideo(file).catch((error) => messageApi?.error(String(error)))
                }
              >
                <RefreshCw className='h-3 w-3' />
                {t('video.retry')}
              </Button>
            )}
          </div>
        )}
        {isValidArray(file.convertResults) && file.status === ICompressor.Status.Completed && (
          <>
            <Divider className='!my-0' plain>
              <span className='text-xs text-neutral-500'>
                {t('settings.compression.convert.enable.title')}
              </span>
            </Divider>
            <div className='mt-1 flex flex-wrap items-center justify-center gap-[2px]'>
              {file.convertResults.map((item) => (
                <Tooltip
                  title={
                    <span className='break-all'>
                      {item.success ? item.output_path : item.error_msg}
                    </span>
                  }
                  key={item.format}
                  arrow={false}
                >
                  <Badge
                    variant={item.success ? 'midnight' : 'destructive'}
                    className='cursor-pointer px-[4px] py-[2px] text-[10px]'
                    data-src={item.output_path}
                    onClick={handleRevealFile}
                  >
                    <span className='uppercase'>{item.format}</span>
                  </Badge>
                </Tooltip>
              ))}
            </div>
          </>
        )}
        {!!file.imageExportResults?.length && (
          <div className='mt-2 grid gap-1 border-t pt-1 text-xs'>
            {file.imageExportResults.map((result) => {
              const spec = (file.imageExportSpecs ?? imageExportSpecs).find(
                (item) => item.id === result.id,
              );
              const label = spec
                ? `${spec.width}×${spec.height} · ${(spec.format ?? 'png').toUpperCase()}`
                : result.id;
              return (
                <div className='bg-muted/60 min-w-0 rounded px-1 py-0.5' key={result.id}>
                  <span className='block truncate font-medium' title={label}>
                    {label}
                  </span>
                  {result.status === 'failed' ? (
                    <div className='flex flex-wrap items-center justify-between gap-x-1'>
                      <span className='text-destructive' title={result.error}>
                        {zh ? '失败' : 'Failed'}
                      </span>
                      <Button
                        size='sm'
                        variant='ghost'
                        className='h-6 px-1 text-xs'
                        disabled={inCompressing || !!retrying}
                        onClick={async () => {
                          setRetrying(result.id);
                          try {
                            await retryImageExport(file, result.id);
                          } catch (error) {
                            messageApi?.error(String(error));
                          } finally {
                            setRetrying('');
                          }
                        }}
                      >
                        {retrying === result.id
                          ? zh
                            ? '重试中…'
                            : 'Retrying…'
                          : zh
                            ? '重试'
                            : 'Retry'}
                      </Button>
                    </div>
                  ) : (
                    <button
                      type='button'
                      className='text-primary max-w-full truncate underline'
                      title={result.outputPath}
                      onClick={() => {
                        if (result.outputPath)
                          revealItemInDir(result.outputPath).catch((error) =>
                            messageApi?.error(String(error)),
                          );
                      }}
                    >
                      {zh ? '查看成品' : 'Show output'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {onEdit && file.outputPath && file.status === ICompressor.Status.Completed && (
          <Button
            variant='link'
            size='sm'
            className='mt-1 h-6 max-w-full px-0 text-xs'
            onClick={async () => {
              try {
                await openPath(await dirname(file.outputPath));
              } catch (error) {
                messageApi?.error(String(error));
              }
            }}
          >
            {t('workspace.open_output_folder')}
          </Button>
        )}
      </div>
      <FileSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} path={path} />
    </div>
  );
}

export default memo(FileCard);

const StatusBadge = ({
  status,
  errorMessage,
  videoPhase,
}: Pick<FileInfo, 'status' | 'errorMessage' | 'videoPhase'>) => {
  const t = useI18n();
  const className = 'h-[18px] rounded-sm px-[6px] py-[0px] text-[12px] border-none select-none';
  return (
    <div>
      {status === ICompressor.Status.Processing && (
        <Badge variant='processing' className={className}>
          <RefreshCw className='mr-1 h-3 w-3 animate-spin' />
          {videoPhase === 'pending' || videoPhase === 'submitting'
            ? t('video.queued')
            : t('processing')}
        </Badge>
      )}
      {status === ICompressor.Status.Failed && (
        <Tooltip title={errorMessage} arrow={false} placement='bottom'>
          <Badge variant='error' className={`${className} cursor-help`}>
            {t('failed')}
          </Badge>
        </Tooltip>
      )}
      {status === ICompressor.Status.Completed && (
        <Badge variant='success' className={className}>
          {t('saved')}
        </Badge>
      )}
      {status === ICompressor.Status.Cancelled && (
        <Badge variant='minor' className={className}>
          {t('video.cancelled')}
        </Badge>
      )}
      {status === ICompressor.Status.Undone && (
        <Badge variant='minor' className={className}>
          {t('undo.undone')}
        </Badge>
      )}
    </div>
  );
};
