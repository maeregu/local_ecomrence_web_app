'use client';

import { useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { DashboardCard, SectionHeader } from '../../../../components/dashboard/DashboardLayout.jsx';
import { useSecurity } from '../../../../hooks/useSecurity.js';

export default function AccountSecurityPage() {
  const { data, loading, changePassword, logoutAllDevices } = useSecurity();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [submitting, setSubmitting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  if (loading) return <PageSkeleton cards={2} />;

  async function onSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await changePassword(form);
      setForm({ currentPassword: '', newPassword: '' });
    } finally {
      setSubmitting(false);
    }
  }

  async function onLogoutAll() {
    setLoggingOut(true);
    try {
      await logoutAllDevices();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <>
      <SectionHeader title="Security" description="Protect your account and review recent activity." />
      <div className="grid gap-4 lg:grid-cols-2">
        <DashboardCard>
          <h2 className="font-black">Change password</h2>
          <form onSubmit={onSubmit} className="mt-3 grid gap-2">
            <Field label="Current password" type="password" value={form.currentPassword} onChange={(event) => setForm((current) => ({ ...current, currentPassword: event.target.value }))} required />
            <Field label="New password" type="password" value={form.newPassword} onChange={(event) => setForm((current) => ({ ...current, newPassword: event.target.value }))} required minLength={8} />
            <LoadingButton type="submit" loading={submitting} className="focus-ring h-11 rounded bg-leaf px-4 font-bold text-white">Update password</LoadingButton>
          </form>
        </DashboardCard>

        <DashboardCard>
          <h2 className="font-black">Account protection</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-2"><dt className="text-ink/60">2FA status</dt><dd className="font-bold text-leaf">Enabled at login</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-ink/60">Last login</dt><dd className="font-bold">{data?.lastLoginAt ? new Date(data.lastLoginAt).toLocaleString() : '—'}</dd></div>
          </dl>
          <LoadingButton loading={loggingOut} onClick={onLogoutAll} className="focus-ring mt-4 h-11 w-full rounded border border-ink/10 font-bold">
            Log out all other devices
          </LoadingButton>
        </DashboardCard>

        <DashboardCard className="lg:col-span-2">
          <h2 className="font-black">Active sessions</h2>
          <div className="mt-3 space-y-2">
            {(data?.activeSessions || []).length === 0 ? (
              <p className="text-sm text-ink/60">No active sessions found.</p>
            ) : data.activeSessions.map((session) => (
              <div key={session.id} className="rounded border border-ink/10 p-3 text-sm">
                <p className="font-bold">{session.user_agent || 'Unknown device'}</p>
                <p className="text-ink/60">{session.ip_address || 'Unknown IP'} · Last active {new Date(session.last_seen_at).toLocaleString()}</p>
              </div>
            ))}
          </div>
        </DashboardCard>

        <DashboardCard className="lg:col-span-2">
          <h2 className="font-black">Recent security activity</h2>
          <div className="mt-3 space-y-2">
            {(data?.recentActivity || []).map((event) => (
              <div key={event.id} className="rounded border border-ink/10 p-3 text-sm">
                <p className="font-bold capitalize">{event.event_type.replace(/_/g, ' ')}</p>
                <p>{event.description}</p>
                <p className="mt-1 text-xs text-ink/60">{new Date(event.created_at).toLocaleString()}</p>
              </div>
            ))}
          </div>
        </DashboardCard>
      </div>
    </>
  );
}

function Field({ label, value, ...props }) {
  return (
    <label className="block text-sm font-bold">
      {label}
      <input
        className="focus-ring mt-1 h-11 w-full rounded border border-ink/10 px-3 font-normal"
        value={value ?? ''}
        {...props}
      />
    </label>
  );
}
