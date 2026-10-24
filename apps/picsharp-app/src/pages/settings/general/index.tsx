import { Card } from '@/components/ui/card';
import Autostart from './autostart';
import CloseBehavior from './close-behavior';
import ContextMenu from './context-menu';
import Language from './language';
import Notification from './notification';
import Section from '../section';
import Update from './update';
import { isMac, isWindows } from '@/utils';
import Privacy from './privacy';
import { useEffect } from 'react';
import { useReport } from '@/hooks/useReport';
import useSettingsStore from '@/store/settings';
export default function SettingsGeneral() {
  const r = useReport();

  useEffect(() => {
    const state = useSettingsStore.getState();
    r('settings_general_imp', {
      autostart: state.autostart,
      auto_check_update: state.auto_check_update,
      language: state.language,
    });
  }, []);

  return (
    <Section>
      <Card>
        <Language />
        <Notification />
        <Autostart />
        <CloseBehavior />
        {isWindows && <ContextMenu />}
        <Update />
        {/* <Privacy /> */}
      </Card>
    </Section>
  );
}
