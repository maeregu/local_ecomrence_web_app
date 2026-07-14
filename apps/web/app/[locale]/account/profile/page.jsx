'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { UserRound } from 'lucide-react';
import { useAuth } from '../../../../context/AuthContext.jsx';
import { useError } from '../../../../components/providers/ErrorProvider';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { DashboardCard, SectionHeader } from '../../../../components/dashboard/DashboardLayout.jsx';
import * as customerService from '../../../../services/customerService.js';
import { invalidateCache } from '../../../../lib/dashboardCache.js';
import { AnalyticsEvents, trackEvent } from '../../../../lib/analytics.js';

const PHONE_PATTERN = /^(\+251|0)[79]\d{8}$/;

export default function AccountProfilePage() {
  const { user, updateProfile, refreshProfile } = useAuth();
  const { handleError, showToast } = useError();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const fileRef = useRef(null);
  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    phone: '',
    preferred_language: 'en'
  });

  useEffect(() => {
    if (!user) return;
    setForm({
      first_name: user.first_name || user.name?.split(' ')[0] || '',
      last_name: user.last_name || user.name?.split(' ').slice(1).join(' ') || '',
      phone: user.phone || '',
      preferred_language: user.preferred_language || 'en'
    });
  }, [user]);

  async function submit(event) {
    event.preventDefault();
    setMessage('');
    if (!form.first_name.trim() || !form.last_name.trim()) {
      setMessage('First and last name are required.');
      return;
    }
    if (!PHONE_PATTERN.test(form.phone)) {
      setMessage('Enter a valid Ethiopian phone number.');
      return;
    }

    const previous = { ...form };
    setIsSubmitting(true);
    try {
      await updateProfile({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        phone: form.phone.trim(),
        preferred_language: form.preferred_language
      });
      invalidateCache('dashboard');
      trackEvent(AnalyticsEvents.PROFILE_UPDATED);
      setMessage('Profile updated successfully.');
      showToast({ type: 'success', message: 'Profile updated successfully.' });
    } catch (error) {
      setForm(previous);
      const handled = handleError(error, { silent: true });
      setMessage(handled.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function onAvatarChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      setMessage('Image must be 1.5MB or smaller.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setMessage('Supported formats: JPEG, PNG, WebP.');
      return;
    }
    setUploading(true);
    setMessage('');
    try {
      await customerService.uploadProfilePicture(file);
      await refreshProfile();
      invalidateCache('dashboard');
      showToast({ type: 'success', message: 'Profile picture updated.' });
    } catch (error) {
      handleError(error);
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <SectionHeader title="Profile" description="Manage your account details and language preference." />
      <DashboardCard>
        <div className="mb-5 flex items-center gap-3">
          <div className="relative grid h-16 w-16 place-items-center overflow-hidden rounded bg-leaf text-white">
            {user?.profile_picture_url ? (
              <Image src={user.profile_picture_url} alt="" fill className="object-cover" sizes="64px" />
            ) : (
              <UserRound size={28} aria-hidden="true" />
            )}
          </div>
          <div>
            <button type="button" onClick={() => fileRef.current?.click()} className="focus-ring rounded border border-ink/10 px-3 py-2 text-sm font-bold">
              {uploading ? 'Uploading...' : 'Change photo'}
            </button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={onAvatarChange} />
            <p className="mt-1 text-xs text-ink/60">JPEG, PNG, or WebP up to 1.5MB.</p>
          </div>
        </div>

        <form onSubmit={submit} className="grid gap-3">
          <Field label="First name" name="first_name" value={form.first_name} onChange={(event) => setForm((current) => ({ ...current, first_name: event.target.value }))} required />
          <Field label="Last name" name="last_name" value={form.last_name} onChange={(event) => setForm((current) => ({ ...current, last_name: event.target.value }))} required />
          <Field label="Email" name="email" value={user?.email || ''} disabled />
          <Field label="Phone" name="phone" value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} required />
          <label className="block text-sm font-bold">
            Preferred language
            <select
              name="preferred_language"
              value={form.preferred_language ?? 'en'}
              onChange={(event) => setForm((current) => ({ ...current, preferred_language: event.target.value }))}
              className="focus-ring mt-1 h-11 w-full rounded border border-ink/10 px-3 font-normal"
            >
              <option value="en">English</option>
              <option value="ti">Tigrinya</option>
              <option value="am">Amharic</option>
            </select>
          </label>
          {message ? <p className="rounded bg-saffron/20 p-3 text-sm font-semibold" role="status">{message}</p> : null}
          <LoadingButton type="submit" loading={isSubmitting} loadingText="Saving..." className="focus-ring mt-2 h-12 rounded bg-leaf px-4 font-bold text-white">
            Save changes
          </LoadingButton>
        </form>
      </DashboardCard>
    </>
  );
}

function Field({ label, value, ...props }) {
  const controlled = value !== undefined ? { value: value ?? '' } : {};
  return (
    <label className="block text-sm font-bold">
      {label}
      <input className="focus-ring mt-1 h-11 w-full rounded border border-ink/10 px-3 font-normal disabled:bg-mist" {...controlled} {...props} />
    </label>
  );
}
