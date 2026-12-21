import { useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { FolderArchive, FolderSearch, PanelsTopLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { useI18n } from '@/i18n';
import Link from '@/components/link';
import { useTheme } from '@/components/theme-provider';
import useAppStore from '@/store/app';
import useSelector from '@/hooks/useSelector';
import clsx from 'clsx';
import { isProd, isDev, isMac } from '@/utils';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SettingsGearIcon } from '@/components/animated-icon/setting';
import { useMemo } from 'react';
import WindowControl from '@/components/window-control';
import useCompressionStore from '@/store/compression';
import { Badge } from '@/components/ui/badge';
import { openPath } from '@tauri-apps/plugin-opener';
import { useTrafficLightStore } from '@/store/trafficLight';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';

export interface NavLink {
  title: string;
  href: string;
  key: string;
  icon?: React.ReactNode;
}

export interface NavigationProps {
  primary: NavLink[];
  secondary?: NavLink[];
}

function Header() {
  const t = useI18n();
  const { theme, setTheme } = useTheme();
  const { sidecar } = useAppStore(useSelector(['sidecar']));
  const location = useLocation();
  const { working, watchingFolder } = useCompressionStore(
    useSelector(['working', 'watchingFolder']),
  );
  const { isTrafficLightVisible } = useTrafficLightStore(useSelector(['isTrafficLightVisible']));
  const navigation: NavigationProps = useMemo(
    () => ({
      primary: [
        {
          key: 'compress',
          icon: <FolderArchive className='size-4' />,
          title: t('nav.batch_export'),
          href: '/compression/classic',
        },
        {
          key: 'platforms',
          icon: <PanelsTopLeft className='size-4' />,
          title: t('nav.platform_specifications'),
          href: '/compression/platforms',
        },
        {
          key: 'watch',
          icon: <FolderSearch className='size-4' />,
          title: t('nav.watch'),
          href: '/compression/watch',
        },
      ],
    }),
    [t],
  );

  const activeTab = navigation.primary.find((item) => location.pathname.startsWith(item.href))?.key;
  const compactNav = working && !!watchingFolder;

  if (getCurrentWebviewWindow().label === 'main') {
    return (
      <header
        className={cn(
          'relative flex h-[48px] w-full flex-shrink-0 items-center',
          isMac && isTrafficLightVisible ? 'px-[73px]' : 'px-2',
        )}
        data-tauri-drag-region
      >
        {working && watchingFolder && (
          <Badge
            variant='midnight'
            className='order-2 mx-3 min-w-0 max-w-sm cursor-pointer whitespace-nowrap hover:underline'
            title={watchingFolder}
            onClick={() => {
              openPath(watchingFolder);
            }}
          >
            <span className='truncate'>{watchingFolder}</span>
          </Badge>
        )}
        <Tabs value={activeTab} className={cn('order-1 shrink-0', !compactNav && 'mx-auto')}>
          <TabsList className='dark:border-white/10 dark:bg-black/30'>
            {navigation.primary.map((item) => (
              <Link key={item.key} to={item.href}>
                <TabsTrigger
                  value={item.key}
                  title={item.title}
                  className={cn(
                    'flex select-none items-center justify-center whitespace-nowrap',
                    !compactNav && 'gap-2',
                  )}
                >
                  {item.icon}
                  <span className={cn(compactNav && 'sr-only')}>{item.title}</span>
                </TabsTrigger>
              </Link>
            ))}
          </TabsList>
        </Tabs>
        <div className='order-3 ml-auto flex shrink-0 items-center gap-2'>
          <Tooltip>
            <TooltipTrigger>
              <Link to='/settings' title={t('nav.settings')} viewTransition>
                <div className='relative flex items-center justify-center'>
                  <div
                    className={clsx(
                      'absolute right-1 top-1 h-[6px] w-[6px] rounded-full',
                      (isProd && sidecar?.process && sidecar?.origin && sidecar?.spawning) ||
                        (isDev && sidecar?.origin)
                        ? 'bg-green-400'
                        : 'bg-red-400',
                    )}
                  ></div>
                  <Button
                    variant={location.pathname.startsWith('/settings') ? 'secondary' : 'ghost'}
                    className={cn('flex h-9 w-9 items-center justify-center')}
                  >
                    <SettingsGearIcon size={32} />
                  </Button>
                </div>
              </Link>
            </TooltipTrigger>
            <TooltipContent>
              <p>{t('nav.settings')}</p>
            </TooltipContent>
          </Tooltip>
          <WindowControl showControls={!isMac} showFullscreen={!isMac} />
        </div>
      </header>
    );
  } else if (
    getCurrentWebviewWindow().label !== 'main' &&
    (location.pathname.startsWith('/compression/watch') ||
      location.pathname.startsWith('/compression/classic'))
  ) {
    return (
      <header
        className={cn(
          'relative flex h-[48px] w-full flex-shrink-0 items-center',
          isMac && isTrafficLightVisible ? 'px-[73px]' : 'px-2',
        )}
        data-tauri-drag-region
      >
        <div className='absolute right-2 flex items-center gap-2'>
          <WindowControl showControls={!isMac} showFullscreen={!isMac} showAlwaysOnTop={true} />
        </div>
      </header>
    );
  } else {
    return null;
  }
}

export default Header;
