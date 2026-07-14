'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useAuth } from '../../../../context/AuthContext.jsx';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { DashboardCard } from '../../../../components/dashboard/DashboardLayout.jsx';
import { CustomerSectionHeader } from '../../../../components/i18n/TranslatedSectionHeader.jsx';
import { useSettings } from '../../../../hooks/useSettings.js';
import { useLocaleSwitch } from '../../../../hooks/useLocaleSwitch.js';
import { localeNames } from '../../../../i18n/routing.js';
import { useError } from '../../../../components/providers/ErrorProvider.jsx';

export default function AccountSettingsPage() {
  const { user, updateProfile } = useAuth();
  const { settings, loading, update } = useSettings();
  const { locale, switchLocale } = useLocaleSwitch();
  const { showToast } = useError();
  const t = useTranslations('customer.settings');
  const tc = useTranslations('common');
  const [language, setLanguage] = useState('en');
  const [prefs, setPrefs] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) setLanguage(user.preferred_language || locale || 'en');
  }, [user, locale]);

  useEffect(() => {
    if (settings) setPrefs(settings);
  }, [settings]);

  if (loading || !prefs) return <PageSkeleton cards={2} />;

  async function saveAll(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await updateProfile({ preferred_language: language });
      if (language !== locale) await switchLocale(language);
      await update({
        theme: prefs.theme,
        emailOrders: prefs.email_orders,
        emailPromotions: prefs.email_promotions,
        smsOrders: prefs.sms_orders,
        smsPromotions: prefs.sms_promotions,
        pushEnabled: prefs.push_enabled,
        shareUsageData: prefs.share_usage_data
      });
      showToast({ type: 'success', message: t('saved') });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <CustomerSectionHeader section="settings" />
      <DashboardCard>
        <form onSubmit={saveAll} className="grid gap-4">
          <label className="grid gap-1 text-sm font-bold">
            {t('languageLabel')}
            <select
              name="preferred_language"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              className="focus-ring h-11 rounded border border-ink/10 px-3"
            >
              {Object.entries(localeNames).map(([code, label]) => (
                <option key={code} value={code}>{label}</option>
              ))}
            </select>
            <span className="text-xs font-normal text-ink/60">{t('languageHelp')}</span>
          </label>

          <label className="grid gap-1 text-sm font-bold">
            {tc('theme')}
            <select
              value={prefs.theme}
              onChange={(event) => setPrefs((current) => ({ ...current, theme: event.target.value }))}
              className="focus-ring h-11 rounded border border-ink/10 px-3"
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="system">System</option>
            </select>
          </label>

          <LoadingButton loading={saving} type="submit" className="focus-ring h-11 rounded bg-leaf px-4 font-bold text-white">
            {tc('saveChanges')}
          </LoadingButton>
        </form>
      </DashboardCard>
    </>
  );
}
