import * as React from 'react';
import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog';
import { useEffect, useState } from 'react';
import { HelpCircle, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useI18n } from '@/i18n';

export type CloseDialogAction = 'minimize' | 'exit';

export interface CloseConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChoose: (action: CloseDialogAction, remember: boolean) => void | Promise<void>;
  working?: boolean;
}

const CloseConfirmDialogContent = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Content>
>(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Portal>
    <AlertDialogPrimitive.Overlay className='data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50 backdrop-blur-sm backdrop-saturate-150' />
    <AlertDialogPrimitive.Content
      ref={ref}
      className={cn(
        'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] fixed left-[50%] top-[50%] z-50 w-full max-w-md translate-x-[-50%] translate-y-[-50%] rounded-xl border border-neutral-200 bg-white/95 shadow-2xl backdrop-blur-md duration-200 dark:border-none dark:bg-neutral-800/80',
        className,
      )}
      {...props}
    />
  </AlertDialogPrimitive.Portal>
));
CloseConfirmDialogContent.displayName = 'CloseConfirmDialogContent';

export default function CloseConfirmDialog({
  open,
  onOpenChange,
  onChoose,
  working = false,
}: CloseConfirmDialogProps) {
  const t = useI18n();
  const [remember, setRemember] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setRemember(false);
      setLoading(false);
    }
  }, [open]);

  const handleChoose = async (action: CloseDialogAction) => {
    setLoading(true);
    try {
      await onChoose(action, remember);
    } finally {
      setLoading(false);
      onOpenChange(false);
    }
  };

  return (
    <AlertDialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <CloseConfirmDialogContent>
        <div className='flex items-start gap-4 p-6'>
          <div className='flex-shrink-0'>
            <HelpCircle className='h-6 w-6 text-gray-300' />
          </div>

          <div className='flex-1 space-y-3'>
            <AlertDialogPrimitive.Title className='text-lg font-semibold text-neutral-900 dark:text-neutral-100'>
              {t('close_dialog.title')}
            </AlertDialogPrimitive.Title>

            <AlertDialogPrimitive.Description className='text-sm leading-relaxed text-neutral-600 dark:text-neutral-400'>
              {t('close_dialog.description')}
            </AlertDialogPrimitive.Description>

            {working && (
              <div className='text-sm leading-relaxed text-red-500 dark:text-red-400'>
                {t('close_dialog.working_warning')}
              </div>
            )}

            <label className='flex cursor-pointer select-none items-center gap-2 pt-1 text-sm text-neutral-600 dark:text-neutral-400'>
              <Checkbox
                checked={remember}
                onCheckedChange={(checked) => setRemember(checked === true)}
                disabled={loading}
              />
              {t('close_dialog.remember')}
            </label>

            <div className='flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end'>
              <AlertDialogPrimitive.Cancel asChild>
                <button
                  className={cn(buttonVariants({ variant: 'outline' }), 'min-w-[80px]')}
                  disabled={loading}
                >
                  {t('close_dialog.cancel')}
                </button>
              </AlertDialogPrimitive.Cancel>

              <AlertDialogPrimitive.Action asChild>
                <button
                  className={cn(buttonVariants({ variant: 'default' }), 'min-w-[80px]')}
                  onClick={() => handleChoose('minimize')}
                  disabled={loading}
                >
                  {loading && <Loader2 className='mr-2 h-4 w-4 animate-spin' />}
                  {t('close_dialog.minimize')}
                </button>
              </AlertDialogPrimitive.Action>

              <AlertDialogPrimitive.Action asChild>
                <button
                  className={cn(buttonVariants({ variant: 'destructive' }), 'min-w-[80px]')}
                  onClick={() => handleChoose('exit')}
                  disabled={loading}
                >
                  {loading && <Loader2 className='mr-2 h-4 w-4 animate-spin' />}
                  {t('close_dialog.exit')}
                </button>
              </AlertDialogPrimitive.Action>
            </div>
          </div>
        </div>
      </CloseConfirmDialogContent>
    </AlertDialogPrimitive.Root>
  );
}
