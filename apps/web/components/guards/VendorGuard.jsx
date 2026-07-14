'use client';

import { useEffect } from 'react';
import { useRouter } from '../../i18n/navigation.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { PageSkeleton } from '../ui/PageSkeleton.jsx';

export function VendorGuard({ children }) {
  const router = useRouter();
  const { user, loading, isAuthenticated } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!isAuthenticated) router.replace('/auth');
    else if (user?.role !== 'vendor' && user?.role !== 'admin') router.replace('/forbidden');
  }, [loading, isAuthenticated, user, router]);

  if (loading || !isAuthenticated || (user?.role !== 'vendor' && user?.role !== 'admin')) {
    return <PageSkeleton />;
  }

  return children;
}
