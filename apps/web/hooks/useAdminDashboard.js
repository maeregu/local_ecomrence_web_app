'use client';

import { useEffect, useState } from 'react';
import * as adminService from '../services/adminService.js';
import { useError } from '../components/providers/ErrorProvider';

const CACHE_TTL = 60_000;
let cache = { data: null, at: 0 };

export function useAdminDashboard() {
  const { handleError } = useError();
  const [data, setData] = useState(cache.data);
  const [loading, setLoading] = useState(!cache.data);

  async function load(force = false) {
    if (!force && cache.data && Date.now() - cache.at < CACHE_TTL) {
      setData(cache.data);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await adminService.getDashboard();
      cache = { data: result, at: Date.now() };
      setData(result);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  return { data, loading, reload: () => load(true) };
}

export function useAdminList(fetcher, deps = []) {
  const { handleError } = useError();
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetcher().then((result) => {
      if (!active) return;
      setItems(result.items || result);
      setMeta(result.meta || {});
    }).catch((e) => handleError(e)).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, deps);

  return { items, meta, loading, setItems };
}
