import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { isNetworkError, messageFor } from '@/lib/api/errors';
import { useAuthStore } from '../auth/AuthProvider';
import { communityApi } from './api';

export type OnlineState<T> = {
  data: T | null;
  error: string | null;
  offline: boolean;
  loading: boolean;
};

export function useCommunityApi() {
  const auth = useAuthStore();
  return useMemo(() => communityApi(auth.api), [auth]);
}

// Loads something that only exists online, again whenever the screen comes back into view.
// An answer to an older request never replaces a newer one.
export function useOnline<T>(key: string, load: () => Promise<T>) {
  const [state, setState] = useState<OnlineState<T> & { key: string }>({
    key,
    data: null,
    error: null,
    offline: false,
    loading: true,
  });
  const latest = useRef(0);
  const refresh = useCallback(async () => {
    const request = (latest.current += 1);
    setState((previous) => ({
      key,
      data: previous.key === key ? previous.data : null,
      error: null,
      offline: false,
      loading: true,
    }));
    try {
      const data = await load();
      if (request === latest.current)
        setState({ key, data, error: null, offline: false, loading: false });
    } catch (error) {
      if (request !== latest.current) return;
      setState((previous) => ({
        ...previous,
        error: messageFor(error),
        offline: isNetworkError(error),
        loading: false,
      }));
    }
  }, [key, load]);
  useFocusEffect(
    useCallback(() => {
      void refresh();
      return () => {
        latest.current += 1;
      };
    }, [refresh]),
  );
  const setData = useCallback(
    (change: (data: T) => T) =>
      setState((previous) =>
        previous.data === null ? previous : { ...previous, data: change(previous.data) },
      ),
    [],
  );
  const current = state.key === key;
  return {
    data: current ? state.data : null,
    error: current ? state.error : null,
    offline: current && state.offline,
    loading: !current || state.loading,
    refresh,
    setData,
  };
}
