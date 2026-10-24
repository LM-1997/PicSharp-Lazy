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
      <SheetContent
        side='right'
        className='flex w-full flex-col gap-0 p-0 sm:max-w-[560px]'
      >
        <SheetHeader className='border-b px-6 py-4'>
          <SheetTitle>{t('compress_settings')}</SheetTitle>
          <SheetDescription>{t('compress_settings.description')}</SheetDescription>
        </SheetHeader>
        <div className='flex-1 space-y-4 overflow-y-auto px-3 py-4'>
          <Card>
            <Mode />
            <Type />
            <Level />
            <Metadata />
          </Card>
          <Card>
            <Output />
            <Threshold />
          </Card>
          <Card>
            <Convert />
          </Card>
          <Card>
            <Resize />
          </Card>
          <Card>
            <Watermark />
          </Card>
          <VideoAdvancedSettings />
        </div>
      </SheetContent>
    </Sheet>
  );
}

export default memo(ToolbarSettings);
