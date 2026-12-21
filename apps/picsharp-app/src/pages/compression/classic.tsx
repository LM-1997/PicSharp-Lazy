import { useState } from 'react';
import FileManager from './classic-file-manager';
import ClassicCompressionGuide from './classic-guide';
import { WorkspaceSettings } from './toolbar-settings';
import { FileSettings } from './file-settings-dialog';
import useCompressionStore from '@/store/compression';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';
import ImageSpecPicker from './image-spec-picker';
import SpecCropEditor from './spec-crop-editor';
import type { ImageExportSpec } from '@/utils/image-exports';

function CompressionClassic() {
  const [activePath, setActivePath] = useState('');
  const [activeSpecId, setActiveSpecId] = useState('');
  const [, redraw] = useState(0);
  const files = useCompressionStore((state) => state.files);
  const batchSpecs = useCompressionStore((state) => state.imageExportSpecs);
  const selectedFiles = useCompressionStore((state) => state.selectedFiles);
  const busy = useCompressionStore((state) => state.inCompressing);
  const activeFile = files.find((file) => file.path === activePath);
  const { i18n } = useTranslation();
  const zh = i18n.resolvedLanguage === 'zh-CN';
  const image = activeFile?.mediaType !== 'video' ? activeFile : undefined;
  const specs = image?.imageExportSpecs ?? batchSpecs;
  const activeSpec = specs.find((spec) => spec.id === activeSpecId) ?? specs[0];
  const selected = new Set(selectedFiles);
  const selectedImages = files.filter(
    (file) => file.mediaType !== 'video' && selected.has(file.path),
  );
  const outputCount = selectedImages.reduce(
    (count, file) => count + ((file.imageExportSpecs ?? batchSpecs).length || 1),
    0,
  );
  const updateSpecs = (next?: ImageExportSpec[]) => {
    const state = useCompressionStore.getState();
    if (state.inCompressing) return;
    if (image) {
      image.imageExportSpecs = next;
      state.eventEmitter.emit('update_file_item', image.path);
      redraw((value) => value + 1);
    } else {
      state.setImageExportSpecs(next ?? []);
    }
  };
  const hasEditor = !!image && !!activeSpec;
  return (
    <div className='flex h-full min-h-0 overflow-hidden border-t'>
      <section className='flex min-w-0 flex-1 flex-col'>
        <ClassicCompressionGuide compact={files.length > 0} />
        {hasEditor && (
          <SpecCropEditor
            key={image.path}
            file={image}
            spec={activeSpec}
            zh={zh}
            onChange={(patch) =>
              updateSpecs(
                specs.map((spec) => (spec.id === activeSpec.id ? { ...spec, ...patch } : spec)),
              )
            }
          />
        )}
        {files.length > 0 && (
          <div
            className={
              hasEditor ? 'flex h-[42%] min-h-44 shrink-0 flex-col' : 'flex min-h-0 flex-1 flex-col'
            }
          >
            <FileManager activePath={activePath} onFileSettings={setActivePath} />
          </div>
        )}
      </section>
      <aside
        className='flex min-h-0 w-[42%] max-w-[420px] shrink-0 flex-col overflow-hidden border-l'
        aria-label={zh ? '导出设置' : 'Export settings'}
      >
        {!activeFile && (
          <div className='max-h-[48%] shrink-0 overflow-y-auto'>
            <div className='text-muted-foreground border-b px-3 py-2 text-xs'>
              {zh
                ? `已选 ${selectedImages.length} 张图片 · 预计导出 ${outputCount} 张`
                : `${selectedImages.length} selected images · ${outputCount} expected outputs`}
            </div>
            <ImageSpecPicker
              specs={specs}
              activeId={activeSpec?.id}
              onSelect={setActiveSpecId}
              onChange={updateSpecs}
              zh={zh}
              disabled={busy}
            />
          </div>
        )}
        <div className={activeFile ? 'hidden' : 'contents'}>
          <WorkspaceSettings />
        </div>
        {activeFile && (
          <section className='bg-background flex min-h-0 flex-1 flex-col overflow-auto border-t'>
            <div className='bg-background sticky top-0 z-10 flex items-center justify-between border-b px-3 py-2'>
              <span className='text-sm font-semibold'>{zh ? '单个文件' : 'Per file'}</span>
              <Button
                size='icon'
                variant='ghost'
                aria-label={zh ? '关闭文件设置' : 'Close file settings'}
                onClick={() => setActivePath('')}
              >
                <X className='size-4' />
              </Button>
            </div>
            {image && (
              <ImageSpecPicker
                specs={specs}
                activeId={activeSpec?.id}
                onSelect={setActiveSpecId}
                onChange={updateSpecs}
                zh={zh}
                disabled={busy}
                inherited={image.imageExportSpecs === undefined}
                onInherit={() => updateSpecs(undefined)}
              />
            )}
            {(!image || !specs.length) && (
              <FileSettings key={activeFile.path} path={activeFile.path} />
            )}
          </section>
        )}
      </aside>
    </div>
  );
}

export default CompressionClassic;
