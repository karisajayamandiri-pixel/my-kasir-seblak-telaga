import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { SplashSettings } from '../types';
import {
  getContrastingSplashTextColor,
  isValidSplashHexColor,
  resolveSplashDurationMs,
} from '../utils/splashSettings';

interface SplashScreenOverlayProps {
  isLoadingFirestore: boolean;
  splashData: SplashSettings | null;
  isPreview?: boolean;
  onFinish: () => void;
}

export const SplashScreenOverlay: React.FC<SplashScreenOverlayProps> = ({
  isLoadingFirestore,
  splashData,
  isPreview = false,
  onFinish,
}) => {
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    if (isLoadingFirestore) return;

    if (!splashData) {
      if (!isPreview) {
        onFinish();
      }
      return;
    }

    const durationMs = resolveSplashDurationMs(splashData.durasi);
    if (durationMs <= 0 && !isPreview) {
      onFinish();
      return;
    }

    if (durationMs <= 0 && isPreview) {
      return;
    }

    const fadeMs = Math.max(0, durationMs - 250);
    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, fadeMs);

    const finishTimer = window.setTimeout(() => {
      onFinish();
    }, durationMs);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(finishTimer);
    };
  }, [isLoadingFirestore, splashData, isPreview, onFinish]);

  const rawBg = (splashData?.warnaBackgroundLoading || '').trim();
  const hasValidBg = isValidSplashHexColor(rawBg);
  const bgHex = hasValidBg ? rawBg : '#FFFFFF';
  const isLightBg = getContrastingSplashTextColor(bgHex) === '#0F172A';

  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-between px-6 py-10 overflow-hidden transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="status"
      aria-live="polite"
    >
      {/* Dynamic Background Layer from Firestore warnaBackgroundLoading */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <rect width="100" height="100" fill={bgHex} />
      </svg>

      {/* Top Row (Preview close button when opened in preview mode) */}
      <div className="relative z-10 w-full max-w-md flex justify-end min-h-[36px]">
        {isPreview && (
          <button
            type="button"
            onClick={onFinish}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 backdrop-blur-sm border cursor-pointer transition ${
              isLightBg
                ? 'bg-slate-900/10 border-slate-900/20 text-slate-900 hover:bg-slate-900/20'
                : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
            }`}
          >
            <X className="w-3.5 h-3.5" />
            <span>Tutup Pratinjau</span>
          </button>
        )}
      </div>

      {/* Center Content strictly rendered from Firestore fields */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-sm w-full space-y-5 my-auto">
        {isLoadingFirestore ? (
          <div
            className={`w-9 h-9 rounded-full border-3 animate-spin ${
              isLightBg
                ? 'border-slate-300 border-t-slate-700'
                : 'border-white/25 border-t-white'
            }`}
          />
        ) : (
          <>
            {splashData?.logo && (
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl overflow-hidden shadow-2xl ring-2 ring-white/20 bg-white/10 backdrop-blur-xs flex items-center justify-center">
                <img
                  src={splashData.logo}
                  alt={splashData.judul || 'Logo'}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {(splashData?.judul || splashData?.subJudul) && (
              <div className="space-y-1.5">
                {splashData.judul && (
                  <h1
                    className={`text-2xl sm:text-3xl font-black tracking-tight ${
                      isLightBg ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {splashData.judul}
                  </h1>
                )}
                {splashData.subJudul && (
                  <p
                    className={`text-xs sm:text-sm font-semibold leading-relaxed ${
                      isLightBg ? 'text-slate-600' : 'text-white/85'
                    }`}
                  >
                    {splashData.subJudul}
                  </p>
                )}
              </div>
            )}

            {/* Loading indicator */}
            <div className="pt-2 flex flex-col items-center gap-2">
              <div
                className={`w-7 h-7 rounded-full border-2 animate-spin ${
                  isLightBg
                    ? 'border-slate-300 border-t-slate-800'
                    : 'border-white/30 border-t-white'
                }`}
              />
            </div>
          </>
        )}
      </div>

      {/* Footer Copyright strictly from Firestore */}
      <div className="relative z-10 w-full max-w-md text-center min-h-[24px]">
        {!isLoadingFirestore && splashData?.copyright && (
          <p
            className={`text-[11px] font-semibold tracking-wide ${
              isLightBg ? 'text-slate-600' : 'text-white/80'
            }`}
          >
            {splashData.copyright}
          </p>
        )}
      </div>
    </div>
  );
};
