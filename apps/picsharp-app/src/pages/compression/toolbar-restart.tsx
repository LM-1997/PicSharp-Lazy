import { memo } from 'react';
import { Button } from '@/components/ui/button';
import { RefreshCw } from 'lucide-react';
import useCompressionStore from '@/store/compression';
import useSelector from '@/hooks/useSelector';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useI18n } from '@/i18n';

function ToolbarRestart() {
  const { files, inCompressing, eventEmitter } = useCompressionStore(
    useSelector(['files', 'inCompressing', 'eventEmitter']),
  );
  const t = useI18n();

  const handleRestart = () => {
    useCompressionStore.getState().restartCompression();
    eventEmitter.emit('update_file_item', 'all');
    eventEmitter.emit('restart_compress');
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant='ghost'
          size='icon'
          onClick={handleRestart}
          disabled={inCompressing || !files.length}
          className='dark:hover:bg-neutral-700/50'
        >
          <RefreshCw className='h-4 w-4' />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{t('restart_compress')}</TooltipContent>
    </Tooltip>
  );
}

export default memo(ToolbarRestart);
