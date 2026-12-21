import { useEffect, useRef, useContext } from 'react';
import { UnlistenFn } from '@tauri-apps/api/event';
import { open } from '@tauri-apps/plugin-dialog';
import { parsePaths } from '../../utils/fs';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { Folder, Upload, History } from 'lucide-react';
import useCompressionStore from '../../store/compression';
import { CompressionContext } from '.';
import { isValidArray } from '@/utils';
import { VALID_MEDIA_EXTS } from '@/constants';
import { useI18n } from '@/i18n';
import { Button } from '@/components/ui/button';
import message from '@/components/message';
import { parseClipboardImages } from '@/utils/clipboard';
import { downloadDir } from '@tauri-apps/api/path';
import { AppContext } from '@/routes';
import UploadWidget from '@/components/animated-icon/upload-widget';
import FormatsTips from './formats-tips';
import { restoreVideoHistory } from '@/utils/video';
import { useReport } from '@/hooks/useReport';

function ClassicCompressionGuide({ compact = false }: { compact?: boolean }) {
  const { progressRef } = useContext(CompressionContext);
  const dropzoneRef = useRef<HTMLDivElement>(null);
  const t = useI18n();
  const { messageApi } = useContext(AppContext);
  const r = useReport();

  const handleFiles = async (paths: string[] | null) => {
    if (!isValidArray(paths)) return;
    progressRef.current?.show(true);
    try {
      const files = await parsePaths(paths!, VALID_MEDIA_EXTS);
      if (!isValidArray(files)) {
        progressRef.current?.done();
        message.info({
          title: t('common.no_image_to_compress'),
        });
        return;
      }
      useCompressionStore.getState().appendFiles(files);
      setTimeout(() => {
        progressRef.current?.done();
      }, 100);
    } catch (error) {
      messageApi?.error(String(error));
      progressRef.current?.done();
    }
  };

  const handleSelectFile = async () => {
    const files = await open({
      multiple: true,
      directory: false,
      filters: [
        {
          name: 'Images & Videos',
          extensions: VALID_MEDIA_EXTS,
        },
      ],
    });
    handleFiles(files);
  };

  const handleSelectDirectory = async () => {
    const directory = await open({
      multiple: true,
      directory: true,
      recursive: true,
    });

    if (directory) {
      handleFiles(Array.isArray(directory) ? directory : [directory]);
    }
  };

  useEffect(() => {
    const listening: Promise<UnlistenFn> = getCurrentWebview().onDragDropEvent(async (event) => {
      if (!dropzoneRef.current) return;

      if (event.payload.type === 'enter') {
        dropzoneRef.current.classList.add('drag-active');
      } else if (event.payload.type === 'leave') {
        dropzoneRef.current.classList.remove('drag-active');
      } else if (event.payload.type === 'drop') {
        dropzoneRef.current.classList.remove('drag-active');
        handleFiles(event.payload.paths);
      }
    });
    listening.catch(console.error);

    const handlePaste = async (event: ClipboardEvent) => {
      if (
        event.target instanceof HTMLElement &&
        event.target.closest('input, textarea, [contenteditable]')
      ) {
        return;
      }
      const messageKey = 'parse-clipboard-images';
      try {
        event.preventDefault();
        messageApi?.loading({
          key: messageKey,
          content: t('clipboard.parse_clipboard_images'),
        });
        let candidateFormat = 'png';
        if (event.clipboardData) {
          const items = Array.from(event.clipboardData.items);
          const hasImages = items.some(
            (item) => item.kind === 'file' && item.type.startsWith('image/'),
          );
          if (hasImages) {
            candidateFormat =
              items
                .find((item) => item.kind === 'file' && item.type.startsWith('image/'))
                ?.type.split('/')[1] || 'png';
          }
        }
        const tempDir = await downloadDir();
        const { success, paths, error } = await parseClipboardImages(candidateFormat, tempDir);
        if (success) {
          if (isValidArray(paths)) {
            handleFiles(paths as string[]);
          } else {
            messageApi?.info(t('clipboard.parse_clipboard_images_no_images'));
          }
        } else {
          messageApi?.error(
            t('clipboard.parse_clipboard_images_error', { error: error?.toString() }),
          );
        }
      } catch (error) {
        messageApi?.error(t('clipboard.parse_clipboard_images_error', { error: error.toString() }));
      } finally {
        messageApi?.destroy(messageKey);
      }
    };

    document.addEventListener('paste', handlePaste);

    return () => {
      listening.then((unlisten) => unlisten()).catch(() => {});
      document.removeEventListener('paste', handlePaste);
    };
  }, []);

  useEffect(() => {
    r('classic_guide_imp');
  }, []);

  return (
    <div
      ref={dropzoneRef}
      className={
        compact
          ? 'group relative flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2'
          : 'group relative flex h-full flex-col items-center justify-center p-6'
      }
    >
      {!compact && (
        <>
          <UploadWidget />
          <p className='relative mt-4 max-w-md text-center text-lg'>
            {t('page.compression.classic.upload_description')}
          </p>
        </>
      )}

      <div
        className={
          compact ? 'flex flex-wrap items-center gap-2' : 'flex flex-wrap justify-center gap-3 py-8'
        }
      >
        <Button onClick={handleSelectFile} variant='secondary'>
          <Upload size={18} />
          {t('page.compression.classic.upload_file')}
        </Button>
        <Button onClick={handleSelectDirectory} variant='secondary'>
          <Folder size={18} />
          {t('page.compression.classic.upload_directory')}
        </Button>
        <Button
          variant={compact ? 'ghost' : 'secondary'}
          onClick={async () => {
            try {
              const files = await restoreVideoHistory();
              if (!files.length) {
                messageApi?.info(t('video.history_empty'));
                return;
              }
              useCompressionStore.getState().appendFiles(files);
            } catch (error) {
              messageApi?.error(String(error));
            }
          }}
        >
          <History size={18} />
          {t('video.history')}
        </Button>
      </div>
      <div className={compact ? 'ml-auto' : 'absolute bottom-2 right-2'}>
        <FormatsTips />
      </div>
      <div className='bg-background/90 pointer-events-none absolute inset-0 z-50 flex items-center justify-center gap-2 px-2 text-center text-sm opacity-0 backdrop-blur-sm transition-opacity [.drag-active_&]:opacity-100'>
        <Upload className='size-4 shrink-0' /> {t('page.compression.classic.upload_description')}
      </div>
    </div>
  );
}

export default ClassicCompressionGuide;
