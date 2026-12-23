import {useCallback, useEffect, useRef, useState} from 'react';
import {registerSW} from 'virtual:pwa-register';

/**
 * Manages PWA offline readiness and manual-confirmation updates.
 * Guarantees updates NEVER trigger automatically and are deferred
 * whenever a sale is currently in progress (cart has items or checkout is open).
 */
export function usePWAUpdate(hasActiveSale: boolean) {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const updateFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true);
        setDismissed(false);
      },
      onOfflineReady() {
        setOfflineReady(true);
      },
    });
    updateFnRef.current = updateSW;
  }, []);

  const confirmUpdate = useCallback(async () => {
    if (hasActiveSale) return;
    if (updateFnRef.current) {
      await updateFnRef.current(true);
    }
  }, [hasActiveSale]);

  const dismissUpdate = useCallback(() => {
    setDismissed(true);
  }, []);

  return {
    offlineReady,
    updateAvailable: needRefresh && !hasActiveSale && !dismissed,
    updateDeferredForSale: needRefresh && hasActiveSale,
    confirmUpdate,
    dismissUpdate,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}
