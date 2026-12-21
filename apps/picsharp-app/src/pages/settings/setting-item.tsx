import { PropsWithChildren, ReactNode } from 'react';
import { CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export type SettingItemProps = PropsWithChildren<{
  id?: string;
  className?: string;
  title: ReactNode;
  titleClassName?: string;
  description?: ReactNode;
  descriptionClassName?: string;
}>;

function SettingItem({
  id,
  title,
  description,
  children,
  className,
  titleClassName,
  descriptionClassName,
}: SettingItemProps) {
  return (
    <CardHeader
      id={id}
      className={cn(
        'flex flex-row flex-wrap items-center justify-between gap-x-4 gap-y-2',
        className,
      )}
    >
      <div className='grid min-w-0 flex-[1_1_120px] gap-1'>
        <CardTitle className={cn('text-md font-medium', titleClassName)}>{title}</CardTitle>
        {description && (
          <CardDescription className={cn('break-words text-sm', descriptionClassName)}>
            {description}
          </CardDescription>
        )}
      </div>
      <div className='ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end'>
        {children}
      </div>
    </CardHeader>
  );
}

export default SettingItem;
