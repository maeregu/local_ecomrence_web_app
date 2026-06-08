'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, LockKeyhole, Store, UserPlus } from 'lucide-react';
import { API_URL } from '../../lib/api';

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('customer');
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('info');
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const [passwordCache, setPasswordCache] = useState('');

  function changeMode(nextMode) {
    setMode(nextMode);
    setMessage('');
    setMessageType('info');
    setChallenge(null);
  }

  async function submit(event) {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setMessage('');
    setMessageType('info');
    const form = Object.fromEntries(new FormData(event.currentTarget));
    if (mode === 'verify') {
      await verifyCode(form.code);
      setIsSubmitting(false);
      return;
    }
    const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
    const body = mode === 'login' ? { email: form.email, password: form.password } : { ...form, role };
    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const payload = await response.json();
      if (!response.ok) {
        const error = payload.error || 'Request failed';
        if (mode === 'register' && error.toLowerCase().includes('already registered')) {
          setMode('login');
          setMessageType('error');
          setMessage('This account already exists. Enter the password and continue with Login.');
          return;
        }
        setMessageType('error');
        setMessage(error);
        return;
      }
      if (payload.data.twoFactorRequired) {
        setChallenge(payload.data);
        setPasswordCache(form.password);
        setMode('verify');
        setMessageType('info');
        setMessage(`Verification code sent to ${payload.data.maskedPhone}. Development code: ${payload.data.developmentCode}`);
        return;
      }
      localStorage.setItem('mekelle_token', payload.data.token);
      localStorage.setItem('mekelle_user', JSON.stringify(payload.data.user));
      setMessageType('success');
      setMessage(`Signed in as ${payload.data.user.role}.`);
      if (payload.data.user.role === 'admin') router.push('/admin');
      else if (payload.data.user.role === 'vendor') router.push('/vendor');
      else router.push('/products');
    } catch {
      setMessageType('error');
      setMessage('Could not reach the API. Make sure Docker is running and try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function verifyCode(code) {
    try {
      const response = await fetch(`${API_URL}/api/auth/verify-2fa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId: challenge.challengeId, code })
      });
      const payload = await response.json();
      if (!response.ok) {
        setMessageType('error');
        setMessage(payload.error || 'Invalid verification code');
        return;
      }
      localStorage.setItem('mekelle_token', payload.data.token);
      localStorage.setItem('mekelle_user', JSON.stringify(payload.data.user));
      setMessageType('success');
      setMessage('Verification complete.');
      if (payload.data.user.role === 'admin') router.push('/admin');
      else if (payload.data.user.role === 'vendor') router.push('/vendor');
      else router.push('/products');
    } catch {
      setMessageType('error');
      setMessage('Could not verify the code. Make sure Docker is running and try again.');
    }
  }

  async function resendCode() {
    if (!email || !passwordCache) return;
    setIsSubmitting(true);
    setMessage('');
    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: passwordCache })
      });
      const payload = await response.json();
      if (!response.ok) {
        setMessageType('error');
        setMessage(payload.error || 'Could not resend code');
        return;
      }
      setChallenge(payload.data);
      setMessageType('info');
      setMessage(`New verification code sent to ${payload.data.maskedPhone}. Development code: ${payload.data.developmentCode}`);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="mx-auto grid max-w-5xl gap-5 px-4 py-8 md:grid-cols-[0.8fr_1fr]">
      <section className="rounded border border-ink/10 bg-white p-6 shadow-soft">
        <h1 className="text-3xl font-black">Account access</h1>
        <p className="mt-2 text-ink/70">Customers shop and track orders. Vendors list products after admin approval.</p>
        <div className="mt-6 grid gap-3 text-sm">
          <p className="rounded bg-mist p-3"><strong>Admin demo:</strong> admin@mekellemarket.local / Password123!</p>
          <p className="rounded bg-mist p-3"><strong>Vendor demo:</strong> selam@mekellemarket.local / Password123!</p>
        </div>
      </section>
      <form onSubmit={submit} className="rounded border border-ink/10 bg-white p-6 shadow-soft">
        <div className="mb-5 grid grid-cols-2 rounded bg-mist p-1">
          <button type="button" onClick={() => changeMode('login')} className={`h-10 rounded font-bold ${mode === 'login' || mode === 'verify' ? 'bg-white shadow' : ''}`}>Login</button>
          <button type="button" onClick={() => changeMode('register')} className={`h-10 rounded font-bold ${mode === 'register' ? 'bg-white shadow' : ''}`}>Register</button>
        </div>
        {mode === 'verify' ? (
          <div className="rounded border border-leaf/20 bg-leaf/5 p-4">
            <div className="flex items-center gap-2 font-black text-leaf"><KeyRound size={19} /> Two-factor verification</div>
            <p className="mt-1 text-sm text-ink/70">Enter the 6-digit code for {email}. The code expires in 10 minutes.</p>
          </div>
        ) : mode === 'register' && (
          <div className="mb-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setRole('customer')} className={`focus-ring flex h-11 items-center justify-center gap-2 rounded border font-bold ${role === 'customer' ? 'border-leaf bg-leaf/10' : 'border-ink/10'}`}><UserPlus size={18} /> Customer</button>
            <button type="button" onClick={() => setRole('vendor')} className={`focus-ring flex h-11 items-center justify-center gap-2 rounded border font-bold ${role === 'vendor' ? 'border-leaf bg-leaf/10' : 'border-ink/10'}`}><Store size={18} /> Vendor</button>
          </div>
        )}
        {mode === 'verify' ? (
          <div className="mt-4 grid gap-3">
            <Input name="code" label="Verification code" inputMode="numeric" pattern="[0-9]{6}" maxLength="6" placeholder="123456" />
          </div>
        ) : (
          <div className="grid gap-3">
            {mode === 'register' && <Input name="name" label="Full name" />}
            <Input name="email" label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
            {mode === 'register' && <Input name="phone" label="Phone" placeholder="+2519..." />}
            {mode === 'register' && role === 'vendor' && <Input name="businessName" label="Business name" />}
            {mode === 'register' && role === 'vendor' && <Input name="kebele" label="Kebele" />}
            <Input name="password" label="Password" type="password" />
          </div>
        )}
        {message && (
          <p className={`mt-4 rounded p-3 text-sm font-semibold ${messageType === 'error' ? 'bg-clay/10 text-clay' : messageType === 'success' ? 'bg-leaf/10 text-leaf' : 'bg-saffron/20'}`}>
            {message}
          </p>
        )}
        <div className="mt-5 grid gap-2">
          <button disabled={isSubmitting} className="focus-ring flex h-12 w-full items-center justify-center gap-2 rounded bg-leaf px-4 font-bold text-white disabled:cursor-not-allowed disabled:opacity-60">
            <LockKeyhole size={18} /> {isSubmitting ? 'Please wait...' : mode === 'verify' ? 'Verify code' : mode === 'login' ? 'Login' : 'Create account'}
          </button>
          {mode === 'verify' && (
            <button type="button" onClick={resendCode} disabled={isSubmitting} className="focus-ring h-11 rounded border border-ink/10 font-bold">
              Resend code
            </button>
          )}
        </div>
      </form>
    </main>
  );
}

function Input({ label, ...props }) {
  return (
    <label className="block text-sm font-bold">
      {label}
      <input required className="focus-ring mt-1 h-11 w-full rounded border border-ink/10 px-3 font-normal" {...props} />
    </label>
  );
}
