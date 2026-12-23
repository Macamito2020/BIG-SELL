import React, {useState} from 'react';
import {Download, Share, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({compact = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`flex items-center justify-center gap-2 rounded-xl bg-brand-50 font-semibold text-brand transition-colors hover:bg-brand-100 whitespace-nowrap shrink-0 ${
          compact ? 'h-10 px-3 text-xs' : 'h-11 w-full px-4 text-sm'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>Instalar App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 ${
            compact ? 'h-10 px-3 text-xs' : 'h-11 w-full px-4 text-sm'
          }`}
        >
          <Smartphone className="h-4 w-4 shrink-0 text-brand" />
          <span>Instalar no iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Instalar no iPhone ou iPad"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900">Instalar no iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                  aria-label="Fechar"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="font-bold text-brand">1.</span>
                  <span>
                    Toque no botão <strong>Partilhar</strong>{' '}
                    <Share className="inline h-4 w-4 text-slate-500" /> na barra do Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-bold text-brand">2.</span>
                  <span>
                    Deslize para baixo e escolha <strong>Ecrã inicial</strong> (Adicionar ao Ecrã
                    Principal).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-bold text-brand">3.</span>
                  <span>
                    Toque em <strong>Adicionar</strong>. O PDV passa a abrir em ecrã inteiro e
                    funciona sem internet.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 h-12 w-full rounded-xl bg-brand text-sm font-bold text-white hover:bg-brand-700"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
