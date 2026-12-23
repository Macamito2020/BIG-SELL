export interface DeviceCapabilities {
  hasCamera: boolean;
  hasBluetooth: boolean;
  hasWebShare: boolean;
  hasFileShare: boolean;
  hasStoragePersist: boolean;
  isIOS: boolean;
  isStandalone: boolean;
}

export function detectCapabilities(): DeviceCapabilities {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      hasCamera: false,
      hasBluetooth: false,
      hasWebShare: false,
      hasFileShare: false,
      hasStoragePersist: false,
      isIOS: false,
      isStandalone: false,
    };
  }

  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & {standalone?: boolean}).standalone === true;

  const hasCamera = Boolean(
    navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function',
  );

  const hasBluetooth = Boolean(
    'bluetooth' in navigator &&
      (navigator as Navigator & {bluetooth?: {requestDevice?: unknown}}).bluetooth &&
      typeof (navigator as Navigator & {bluetooth?: {requestDevice?: unknown}}).bluetooth
        ?.requestDevice === 'function',
  );

  const hasWebShare = typeof navigator.share === 'function';

  let hasFileShare = false;
  if (hasWebShare && typeof navigator.canShare === 'function') {
    try {
      const probe = new File(['ok'], 'recibo.pdf', {type: 'application/pdf'});
      hasFileShare = navigator.canShare({files: [probe]});
    } catch {
      hasFileShare = false;
    }
  }

  const hasStoragePersist = Boolean(
    navigator.storage && typeof navigator.storage.persist === 'function',
  );

  return {
    hasCamera,
    hasBluetooth,
    hasWebShare,
    hasFileShare,
    hasStoragePersist,
    isIOS,
    isStandalone,
  };
}
