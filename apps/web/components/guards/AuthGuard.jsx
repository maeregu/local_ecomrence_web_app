'use client';

import { useEffect } from 'react';
import { useRouter } from '../../i18n/navigation.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { PageSkeleton } from '../ui/PageSkeleton.jsx';

export function AuthGuard({ children, redirectTo = '/auth' }) {
  const router = useRouter();
  const { loading, isAuthenticated } = useAuth();

  useEffect(() => {
    if (!loading && !isAuthenticated) router.replace(redirectTo);
  }, [loading, isAuthenticated, redirectTo, router]);

  if (loading || !isAuthenticated) return <PageSkeleton />;
  return children;
}
