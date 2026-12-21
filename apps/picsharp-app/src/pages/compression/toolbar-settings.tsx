import { memo } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/i18n';
import Mode from '@/pages/settings/compression/mode';
import Type from '@/pages/settings/compression/type';
import Level from '@/pages/settings/compression/level';
import Metadata from '@/pages/settings/compression/metadata';
import Output from '@/pages/settings/compression/output';
import Threshold from '@/pages/settings/compression/threshold';
import Convert from '@/pages/settings/compression/convert';
import Resize from '@/pages/settings/compression/resize';
import Watermark from '@/pages/settings/compression/watermark';
import VideoAdvancedSettings from '@/pages/settings/video/advanced';
import { VideoOutputFolder } from '@/pages/settings/video';
import SpecificationSelector from '@/pages/specifications/selector';

function ToolbarSettings() {
  const t = useI18n();

  return (
    <Sheet>
      <Tooltip>
        <TooltipTrigger asChild>
          <SheetTrigger asChild>
            <Button variant='ghost' size='icon' className='dark:hover:bg-neutral-700/50'>
              <SlidersHorizontal className='h-4 w-4' />
            </Button>
          </SheetTrigger>
        </TooltipTrigger>
        <TooltipContent>{t('compress_settings')}</TooltipContent>
      </Tooltip>
      <SheetContent side='right' className='flex w-full flex-col gap-0 p-0 sm:max-w-[560px]'>
        <SheetHeader className='border-b px-6 py-4'>
          <SheetTitle>{t('compress_settings')}</SheetTitle>
          <SheetDescription>{t('compress_settings.description')}</SheetDescription>
        </SheetHeader>
        <WorkspaceSettings />
      </SheetContent>
    </Sheet>
  );
}

export function WorkspaceSettings() {
  const t = useI18n();
  return (
    <Tabs defaultValue='image' className='flex min-h-0 flex-1 flex-col'>
      <TabsList className='mx-4 mt-3 grid grid-cols-2'>
        <TabsTrigger value='image'>{t('compress_settings.image')}</TabsTrigger>
        <TabsTrigger value='video'>{t('compress_settings.video')}</TabsTrigger>
      </TabsList>
      <TabsContent value='image' className='mt-3 min-h-0 flex-1'>
        <div className='h-full space-y-4 overflow-y-auto px-3 pb-4'>
          <SpecificationSelector kind='image' />
          <Card>
            <Output />
            <Threshold />
          </Card>
          <Card>
            <Resize />
            <Convert />
          </Card>
          <details className='space-y-3'>
            <summary className='cursor-pointer rounded border p-3 text-sm font-medium'>
              {t('workspace.advanced')}
            </summary>
            <Card>
              <Mode />
              <Type />
              <Level />
              <Metadata />
            </Card>
            <Card>
              <Watermark />
            </Card>
          </details>
        </div>
      </TabsContent>
      <TabsContent value='video' className='mt-3 min-h-0 flex-1'>
        <div className='h-full overflow-y-auto px-3 pb-4'>
          <SpecificationSelector kind='video' />
          <Card className='my-3'>
            <VideoOutputFolder />
          </Card>
          <details className='space-y-3'>
            <summary className='cursor-pointer rounded border p-3 text-sm font-medium'>
              {t('workspace.advanced')}
            </summary>
            <VideoAdvancedSettings />
          </details>
        </div>
      </TabsContent>
    </Tabs>
  );
}

export default memo(ToolbarSettings);
