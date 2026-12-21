import { useEffect, useState, useMemo, useRef } from 'react';
import FileCard from './file-card';
import useCompressionStore from '@/store/compression';
import useSelector from '@/hooks/useSelector';
import Toolbar from './toolbar';
import ToolbarPagination from './toolbar-pagination';
import { Empty } from 'antd';
import { isValidArray, preventDefault } from '@/utils';
import { useI18n } from '@/i18n';
import { ScrollArea, ScrollAreaRef } from '@/components/ui/scroll-area';
import { useUpdateEffect, useUpdate } from 'ahooks';
import { useReport } from '@/hooks/useReport';
import { Button } from '@/components/ui/button';
import { useTranslation } from 'react-i18next';
import { ICompressor } from '@/utils/compressor';

function FileManager({
  activePath,
  onFileSettings,
}: {
  activePath: string;
  onFileSettings: (path: string) => void;
}) {
  const { files, selectedFiles, setSelectedFiles, inCompressing, eventEmitter } =
    useCompressionStore(
      useSelector(['files', 'selectedFiles', 'setSelectedFiles', 'inCompressing', 'eventEmitter']),
    );
  const [pageIndex, setPageIndex] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [onlyFailed, setOnlyFailed] = useState(false);
  const t = useI18n();
  const { i18n } = useTranslation();
  const zh = i18n.resolvedLanguage === 'zh-CN';
  const scrollAreaRef = useRef<ScrollAreaRef>(null);
  const r = useReport();
  const update = useUpdate();

  useEffect(() => {
    if (!onlyFailed) return;
    eventEmitter.on('update_file_item', update);
    return () => {
      eventEmitter.off('update_file_item', update);
    };
  }, [eventEmitter, onlyFailed, update]);

  const visibleFiles = onlyFailed
    ? files.filter(
        (file) =>
          file.status === ICompressor.Status.Failed ||
          file.imageExportResults?.some((result) => result.status === 'failed'),
      )
    : files;
  const currentPage = Math.max(1, Math.min(pageIndex, Math.ceil(visibleFiles.length / pageSize)));
  const dataList = visibleFiles.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  useUpdateEffect(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollToTop();
    }
  }, [currentPage]);

  useEffect(() => {
    const state = useCompressionStore.getState();
    r('classic_workspace_imp', {
      files_num: state.files.length,
    });
  }, []);

  const hasPagination = visibleFiles.length > pageSize;

  const selection = useMemo(() => new Set(selectedFiles), [selectedFiles]);

  return (
    <>
      <div className='flex shrink-0 flex-wrap items-center gap-1 border-b px-3 py-1 text-xs'>
        <span className='text-muted-foreground mr-2'>
          {zh ? '已选' : 'Selected'} {selectedFiles.length} / {files.length}
        </span>
        <Button
          size='sm'
          variant='ghost'
          disabled={inCompressing}
          onClick={() => setSelectedFiles(files.map((file) => file.path))}
        >
          {zh ? '全选' : 'Select all'}
        </Button>
        <Button
          size='sm'
          variant='ghost'
          disabled={inCompressing}
          onClick={() =>
            setSelectedFiles(
              files.filter((file) => !selection.has(file.path)).map((file) => file.path),
            )
          }
        >
          {zh ? '反选' : 'Invert'}
        </Button>
        <Button
          size='sm'
          variant='ghost'
          disabled={inCompressing}
          onClick={() => setSelectedFiles([])}
        >
          {zh ? '清空选择' : 'Deselect all'}
        </Button>
        <Button
          size='sm'
          variant={onlyFailed ? 'secondary' : 'ghost'}
          aria-pressed={onlyFailed}
          onClick={() => {
            setOnlyFailed(!onlyFailed);
            setPageIndex(1);
          }}
        >
          {zh ? '仅看失败' : 'Failed only'}
        </Button>
      </div>
      <ScrollArea
        className='relative min-h-0 min-w-0 flex-1'
        onContextMenu={preventDefault}
        ref={scrollAreaRef}
      >
        {isValidArray(dataList) ? (
          <div className='w-full px-3 py-3'>
            <div
              className='grid grid-cols-[repeat(auto-fill,minmax(min(100%,135px),1fr))] gap-3 contain-layout'
              style={{
                contentVisibility: 'auto',
              }}
            >
              {dataList.map((file) => (
                <FileCard
                  key={file.path}
                  path={file.path}
                  editing={file.path === activePath}
                  selected={selection.has(file.path)}
                  selectionDisabled={inCompressing}
                  onEdit={() => onFileSettings(file.path)}
                  onSelect={(next) => {
                    const state = useCompressionStore.getState();
                    state.setSelectedFiles(
                      next
                        ? [...state.selectedFiles, file.path]
                        : state.selectedFiles.filter((path) => path !== file.path),
                    );
                  }}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className='flex h-full items-center justify-center'>
            <Empty description={t('no_data')} />
          </div>
        )}
      </ScrollArea>
      <div className='flex shrink-0 flex-col items-center gap-1 border-t px-2 py-2'>
        {hasPagination && (
          <ToolbarPagination
            total={visibleFiles.length}
            current={currentPage}
            pageSize={pageSize}
            onChange={(pageIndex, pageSize) => {
              if (pageIndex) {
                setPageIndex(pageIndex);
              }
              if (pageSize) {
                setPageSize(pageSize);
              }
            }}
          />
        )}
        <Toolbar mode='classic' />
      </div>
    </>
  );
}

export default FileManager;
