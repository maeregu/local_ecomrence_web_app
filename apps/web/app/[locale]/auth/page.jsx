'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, LockKeyhole, Store, UserPlus } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext.jsx';
import { useError } from '../../../components/providers/ErrorProvider';
import { LoadingButton } from '../../../components/ui/LoadingButton.jsx';
import { PageSkeleton } from '../../../components/ui/PageSkeleton.jsx';

export default function AuthPage() {
  const router = useRouter();
  const { user, loading, login, register, verify2FA } = useAuth();
  const { handleError, showToast } = useError();

  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('customer');
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('info');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const [passwordCache, setPasswordCache] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('role') === 'vendor') setRole('vendor');
  }, []);

  useEffect(() => {
    if (loading || !user) return;
    if (user.role === 'admin') router.replace('/admin');
    else if (user.role === 'vendor') router.replace('/vendor');
    else router.replace('/products');
  }, [loading, user, router]);

  function changeMode(nextMode) {
    setMode(nextMode);
    setMessage('');
    setMessageType('info');
    setChallenge(null);
    setCode('');
  }

  function redirectByRole(nextUser) {
    if (nextUser.role === 'admin') router.push('/admin');
    else if (nextUser.role === 'vendor') router.push('/vendor');
    else router.push('/products');
  }

  async function submit(event) {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setMessage('');
    setMessageType('info');
    const form = Object.fromEntries(new FormData(event.currentTarget));

    try {
      if (mode === 'verify') {
        const result = await verify2FA({ challengeId: challenge.challengeId, code: code || form.code });
        setMessageType('success');
        setMessage('Verification complete.');
        showToast({ type: 'success', message: 'Signed in successfully.' });
        redirectByRole(result.user);
        return;
      }

      if (mode === 'login') {
        const result = await login({ email: email || form.email, password: password || form.password });
        if (result.twoFactorRequired) {
          setChallenge(result);
          setPasswordCache(password || form.password);
          setCode('');
          setMode('verify');
          setMessageType('info');
          setMessage(`Verification code sent to ${result.maskedPhone}. Development code: ${result.developmentCode}`);
          return;
        }
        setMessageType('success');
        setMessage(`Signed in as ${result.user.role}.`);
        showToast({ type: 'success', message: `Signed in as ${result.user.role}.` });
        redirectByRole(result.user);
        return;
      }

      const result = await register({ ...form, role });
      if (role === 'vendor' && result.user?.vendorStatus === 'pending') {
        setMessageType('info');
        setMessage('Account created. Your vendor application is pending admin approval.');
        showToast({
          type: 'info',
          message: 'Vendor application submitted. An admin must approve before you can sell.'
        });
      } else {
        setMessageType('success');
        setMessage(`Account created as ${result.user.role}.`);
        showToast({ type: 'success', message: 'Account created successfully.' });
      }
      redirectByRole(result.user);
    } catch (error) {
      const handled = handleError(error, { silent: true, skipAuthRedirect: true });
      if (mode === 'register' && handled.message?.toLowerCase().includes('already registered')) {
        setMode('login');
        setMessageType('error');
        setMessage('This account already exists. Enter the password and continue with Login.');
        return;
      }
      setMessageType('error');
      setMessage(handled.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function resendCode() {
    if (!email || !passwordCache) return;
    setIsSubmitting(true);
    setMessage('');
    try {
      const result = await login({ email, password: passwordCache });
      setChallenge(result);
      setMessageType('info');
      setMessage(`New verification code sent to ${result.maskedPhone}. Development code: ${result.developmentCode}`);
    } catch (error) {
      const handled = handleError(error, { silent: true, skipAuthRedirect: true });
      setMessageType('error');
      setMessage(handled.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <main className="mx-auto grid max-w-5xl gap-5 px-4 py-8 md:grid-cols-[0.8fr_1fr]">
      <section className="rounded border border-ink/10 bg-white p-6 shadow-soft">
        <h1 className="text-3xl font-black">Account access</h1>
        <p className="mt-2 text-ink/70">Customers shop and track orders. New vendors stay pending until an admin approves them.</p>
        <div className="mt-6 grid gap-3 text-sm">
          <p className="rounded bg-mist p-3"><strong>Admin demo:</strong> admin@mekellemarket.local / Password123! — then open Admin → Vendors to approve applications.</p>
          <p className="rounded bg-mist p-3"><strong>Approved vendor demo:</strong> selam@mekellemarket.local / Password123!</p>
        </div>
      </section>
      <form key={mode} onSubmit={submit} className="rounded border border-ink/10 bg-white p-6 shadow-soft">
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
            <Input name="code" label="Verification code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} placeholder="123456" value={code} onChange={(event) => setCode(event.target.value)} />
          </div>
        ) : (
          <div className="grid gap-3">
            {mode === 'register' && <Input name="name" label="Full name" defaultValue="" />}
            <Input name="email" label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
            {mode === 'register' && <Input name="phone" label="Phone" placeholder="+2519..." defaultValue="" />}
            {mode === 'register' && role === 'vendor' && <Input name="businessName" label="Business name" defaultValue="" />}
            {mode === 'register' && role === 'vendor' && <Input name="kebele" label="Kebele" defaultValue="" />}
            <Input name="password" label="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </div>
        )}
        {message && (
          <p className={`mt-4 rounded p-3 text-sm font-semibold ${messageType === 'error' ? 'bg-clay/10 text-clay' : messageType === 'success' ? 'bg-leaf/10 text-leaf' : 'bg-saffron/20'}`}>
            {message}
          </p>
        )}
        <div className="mt-5 grid gap-2">
          <LoadingButton
            type="submit"
            loading={isSubmitting}
            loadingText="Please wait..."
            className="focus-ring flex h-12 w-full items-center justify-center gap-2 rounded bg-leaf px-4 font-bold text-white"
          >
            <LockKeyhole size={18} /> {mode === 'verify' ? 'Verify code' : mode === 'login' ? 'Login' : 'Create account'}
          </LoadingButton>
          {mode === 'verify' && (
            <LoadingButton
              type="button"
              onClick={resendCode}
              loading={isSubmitting}
              loadingText="Sending..."
              className="focus-ring h-11 rounded border border-ink/10 font-bold"
            >
              Resend code
            </LoadingButton>
          )}
        </div>
      </form>
    </main>
  );
}

function Input({ label, value, defaultValue, ...props }) {
  const controlled = value !== undefined;
  return (
    <label className="block text-sm font-bold">
      {label}
      <input
        required
        className="focus-ring mt-1 h-11 w-full rounded border border-ink/10 px-3 font-normal"
        {...props}
        {...(controlled ? { value: value ?? '' } : { defaultValue: defaultValue ?? '' })}
      />
    </label>
  );
}
