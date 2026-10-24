import { useState } from 'react';
import { useI18n } from '@/i18n';
import { memo } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { useAsyncEffect } from 'ahooks';
import SettingItem from '../setting-item';

export default memo(function SettingsGeneralContextMenu() {
  const t = useI18n();
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(false);

  useAsyncEffect(async () => {
    try {
      setEnabled(await invoke<boolean>('ipc_shell_context_menu_enabled'));
    } catch (error) {
      console.error('Failed to query shell context menu state', error);
    }
  }, []);

  const handleChange = async (value: boolean) => {
    setLoading(true);
    try {
      await invoke('ipc_set_shell_context_menu', {
        enabled: value,
        label: t('context_menu.compress_label'),
      });
      setEnabled(value);
    } catch (error) {
      console.error('Failed to set shell context menu', error);
      toast.error(t('tips.context_menu.error'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SettingItem
      title={t('settings.general.context_menu.title')}
      description={t('settings.general.context_menu.description')}
    >
      <Switch checked={enabled} onCheckedChange={handleChange} disabled={loading} />
    </SettingItem>
  );
});
