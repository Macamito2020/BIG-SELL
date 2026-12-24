import React, {useState} from 'react';
import {Download, Share, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {translations, type Language} from '../types/warehouse';

interface PWAInstallButtonProps {
  compact?: boolean;
  lang?: Language;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  lang = 'pt',
}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const t = translations[lang] || translations.pt;

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-50 font-semibold text-brand transition-colors hover:bg-brand-100 whitespace-nowrap ${
          compact ? 'h-10 px-3 text-xs' : 'h-11 w-full px-4 text-sm'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>{t.installApp}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap ${
            compact ? 'h-10 px-3 text-xs' : 'h-11 w-full px-4 text-sm'
          }`}
        >
          <Smartphone className="h-4 w-4 shrink-0 text-brand" />
          <span>{t.installIOS}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-label={t.installIOSTitle}
          >
            <div className="animate-modal-zoom w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900">{t.installIOSTitle}</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                  aria-label={t.close}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="font-bold text-brand">1.</span>
                  <span>
                    {t.iosStep1} <strong>{t.shareWord}</strong>{' '}
                    <Share className="inline h-4 w-4 text-slate-500" />
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-bold text-brand">2.</span>
                  <span>
                    {t.iosStep2} <strong>{t.homeScreenWord}</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-bold text-brand">3.</span>
                  <span>
                    {t.iosStep3} <strong>{t.addWord}</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 h-12 w-full rounded-xl bg-brand text-sm font-bold text-white hover:bg-brand-700"
              >
                {t.understood}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
