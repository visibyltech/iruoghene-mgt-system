import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'header' | 'sidebar' }> = ({
  variant = 'header',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'sidebar'
            ? 'w-full flex items-center justify-center gap-2 rounded-lg bg-[#118A27] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0B4217] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'flex items-center gap-2 rounded-lg border border-[#D8E6DC] bg-white px-3 py-2 text-xs font-semibold text-[#0B4217] hover:bg-[#F6FAF7] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-2 rounded-lg border border-[#D8E6DC] bg-white px-3 py-2 text-xs font-semibold text-[#0B4217] hover:bg-[#F6FAF7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Install App
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl border border-[#D8E6DC] bg-white p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#0D2112]">
                  Install on iPhone or iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-lg p-1 text-[#4E6554] hover:bg-[#F6FAF7]"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-[#4E6554] list-decimal list-inside">
                <li>
                  Tap the <strong className="text-[#0D2112]">Share</strong> icon in Safari.
                </li>
                <li>
                  Select <strong className="text-[#0D2112]">Add to Home Screen</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#0B4217] py-2 text-sm font-semibold text-white hover:bg-[#118A27]"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 shadow-sm">
      <WifiOff className="w-3.5 h-3.5 text-amber-700" />
      <span>Offline Mode — Displaying cached school data</span>
    </div>
  );
};
