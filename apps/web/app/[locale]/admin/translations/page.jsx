'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { AdminCard } from '../../../../components/admin/AdminLayout.jsx';
import { AdminPageHeader } from '../../../../components/i18n/TranslatedSectionHeader.jsx';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';

export default function AdminTranslationsPage() {
  const t = useTranslations('admin.translations');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/messages/translation-report.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setReport(data))
      .catch(() => setReport(null))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <AdminPageHeader section="translations" />
      <AdminCard>
        <p className="mb-4 text-sm text-ink/70">
          Import/export locale JSON files from <code className="rounded bg-mist px-1">apps/web/messages/</code>.
          Run <code className="rounded bg-mist px-1">npm run i18n:qa --workspace @mekelle-market/web</code> in CI.
        </p>
        {loading ? <p>Loading coverage...</p> : null}
        {report ? (
          <div className="grid gap-3 sm:grid-cols-3">
            {Object.entries(report.coverage || {}).map(([locale, stats]) => (
              <div key={locale} className="rounded border border-ink/10 p-4">
                <p className="text-xs font-black uppercase text-ink/50">{locale}</p>
                <p className="text-2xl font-black">{stats.percent}%</p>
                <p className="text-sm text-ink/60">{stats.translated}/{stats.total} keys</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-ink/60">Run translation QA to generate coverage report.</p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <LoadingButton className="focus-ring h-10 rounded border border-ink/10 px-4 font-bold" onClick={() => window.open('/messages/en/common.json', '_blank')}>
            Export EN sample
          </LoadingButton>
        </div>
      </AdminCard>
    </>
  );
}
