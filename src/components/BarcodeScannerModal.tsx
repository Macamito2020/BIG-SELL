import React, {useEffect, useRef, useState} from 'react';
import {BrowserMultiFormatReader, type IScannerControls} from '@zxing/browser';
import {Camera, CameraOff, Keyboard, X} from 'lucide-react';
import {detectCapabilities} from '../utils/capabilities';

interface BarcodeScannerModalProps {
  open: boolean;
  title?: string;
  onDetected: (barcode: string) => void;
  onClose: () => void;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  open,
  title = 'Ler Código de Barras',
  onDetected,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onDetectedRef = useRef(onDetected);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const caps = detectCapabilities();

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  const stopCamera = () => {
    try {
      controlsRef.current?.stop();
    } catch {
      // Ignore cleanup errors from scanner loop
    }
    controlsRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }

    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      } catch {
        // Ignore video element cleanup errors
      }
    }
  };

  useEffect(() => {
    if (!open) return;
    setManualCode('');
    setCameraError(null);

    if (!caps.hasCamera) {
      setCameraError(
        'Câmara não disponível neste aparelho ou navegador. Introduza o código manualmente abaixo.',
      );
      return;
    }

    let cancelled = false;
    setStarting(true);

    const reader = new BrowserMultiFormatReader();

    const acquireStream = async (): Promise<MediaStream> => {
      const candidates: MediaStreamConstraints[] = [
        {
          video: {
            facingMode: {ideal: 'environment'},
            width: {ideal: 1280},
            height: {ideal: 720},
          },
          audio: false,
        },
        {
          video: {facingMode: {ideal: 'environment'}},
          audio: false,
        },
        {
          video: true,
          audio: false,
        },
      ];

      let lastError: unknown;
      for (const constraints of candidates) {
        try {
          return await navigator.mediaDevices.getUserMedia(constraints);
        } catch (err) {
          lastError = err;
          const name = err instanceof DOMException ? err.name : '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            throw err;
          }
        }
      }
      throw lastError ?? new Error('Câmara indisponível.');
    };

    const startScanner = async () => {
      try {
        const stream = await acquireStream();
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const videoEl = videoRef.current;
        if (!videoEl) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        videoEl.srcObject = stream;
        videoEl.setAttribute('playsinline', 'true');

        // Using decodeFromVideoElement prevents @zxing/browser from calling
        // track.applyConstraints({ advanced: [{ torch: false }] }) on stop,
        // which throws DOMException: setPhotoOptions failed in Chromium/Android.
        const controls = await reader.decodeFromVideoElement(videoEl, (result) => {
          if (cancelled || !result) return;
          const text = result.getText().trim();
          if (text) {
            cancelled = true;
            stopCamera();
            onDetectedRef.current(text);
          }
        });

        if (cancelled) {
          controls.stop();
          stopCamera();
          return;
        }

        controlsRef.current = controls;
        setStarting(false);
      } catch (err) {
        if (cancelled) return;
        stopCamera();
        setStarting(false);
        const name = err instanceof DOMException ? err.name : '';
        const message = err instanceof Error ? err.message : '';
        if (
          name === 'NotAllowedError' ||
          name === 'PermissionDeniedError' ||
          message.toLowerCase().includes('permission') ||
          message.toLowerCase().includes('denied') ||
          message.toLowerCase().includes('notallowed')
        ) {
          setCameraError(
            'Permissão da câmara recusada. Pode activar nas definições ou digitar o código abaixo.',
          );
        } else {
          setCameraError(
            'Não foi possível iniciar a câmara. Pode continuar a usar o código manual ou leitor USB.',
          );
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, caps.hasCamera]);

  if (!open) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    stopCamera();
    onDetectedRef.current(cleaned);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Camera className="h-5 w-5 text-brand" />
            <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Fechar leitor"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!cameraError ? (
          <div className="relative mb-4 overflow-hidden rounded-2xl bg-slate-900 aspect-[4/3]">
            <video
              ref={videoRef}
              className="h-full w-full object-cover"
              playsInline
              muted
              autoPlay
            />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-28 w-4/5 rounded-xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(15,23,42,0.38)]" />
            </div>
            {starting && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-900/70 text-sm font-medium text-white">
                A iniciar câmara...
              </div>
            )}
          </div>
        ) : (
          <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <div className="flex items-start gap-3">
              <CameraOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <p className="leading-relaxed">{cameraError}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleManualSubmit} className="space-y-3">
          <label className="block text-sm font-semibold text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <Keyboard className="h-4 w-4 text-slate-500" />
              Alternativa manual / leitor USB
            </span>
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Digite ou leia o código..."
              className="h-12 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
            <button
              type="submit"
              className="h-12 shrink-0 rounded-xl bg-brand px-5 text-sm font-bold text-white hover:bg-brand-700 active:scale-[0.98]"
            >
              Confirmar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
