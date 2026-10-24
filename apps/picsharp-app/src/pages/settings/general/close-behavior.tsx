import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useI18n } from '@/i18n';
import { memo } from 'react';
import useSettingsStore from '@/store/settings';
import useSelector from '@/hooks/useSelector';
import { SettingsKey, CloseBehavior } from '@/constants';
import SettingItem from '../setting-item';

export default memo(function SettingsGeneralCloseBehavior() {
  const t = useI18n();
  const { close_behavior, set } = useSettingsStore(
    useSelector([SettingsKey.CloseBehavior, 'set']),
  );

  const options = [
    { value: CloseBehavior.Ask, label: t('settings.general.close_behavior.option.ask') },
    { value: CloseBehavior.Minimize, label: t('settings.general.close_behavior.option.minimize') },
    { value: CloseBehavior.Exit, label: t('settings.general.close_behavior.option.exit') },
  ];

  const handleChangeCloseBehavior = async (value: string) => {
    await set(SettingsKey.CloseBehavior, value);
  };

  return (
    <SettingItem
      title={t('settings.general.close_behavior.title')}
      description={t('settings.general.close_behavior.description')}
    >
      <Select value={close_behavior} onValueChange={handleChangeCloseBehavior}>
        <SelectTrigger>
          <SelectValue placeholder={t('settings.general.close_behavior.title')} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </SettingItem>
  );
});
