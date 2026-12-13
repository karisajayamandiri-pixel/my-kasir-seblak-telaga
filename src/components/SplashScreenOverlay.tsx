import React, { useCallback, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { SplashSettings } from '../types';
import {
  BOOT_SPLASH_BG_DEFAULT,
  BOOT_SPLASH_MAX_MS,
  getContrastingSplashTextColor,
  getInitialBootSplashBg,
  isValidSplashHexColor,
  resolveSplashDurationMs,
} from '../utils/splashSettings';

interface SplashScreenOverlayProps {
  isLoadingFirestore: boolean;
  splashData: SplashSettings | null;
  branchId?: string | null;
  fallbackBgColor?: string | null;
  isPreview?: boolean;
  onFinish: () => void;
}

export const SplashScreenOverlay: React.FC<SplashScreenOverlayProps> = ({
  isLoadingFirestore,
  splashData,
  branchId = null,
  fallbackBgColor = null,
  isPreview = false,
  onFinish,
}) => {
  const mountTimeRef = useRef<number>(Date.now());
  const hasFinishedRef = useRef<boolean>(false);

  const finishOnce = useCallback(() => {
    if (hasFinishedRef.current) return;
    hasFinishedRef.current = true;
    onFinish();
  }, [onFinish]);

  // Guaranteed max 2.5s cap for boot splash — starts immediately at t = 0 without waiting for Firestore
  useEffect(() => {
    if (isPreview) return;
    const hardCapTimer = window.setTimeout(() => {
      finishOnce();
    }, BOOT_SPLASH_MAX_MS);

    return () => {
      window.clearTimeout(hardCapTimer);
    };
  }, [isPreview, finishOnce]);

  // Once Firestore splash loads, respect configured duration capped at max 2.5s (or exit if no splash doc exists)
  useEffect(() => {
    if (isPreview) {
      if (isLoadingFirestore || !splashData) return;
      const previewMs = resolveSplashDurationMs(splashData.durasi);
      if (previewMs <= 0) return;
      const timer = window.setTimeout(() => {
        finishOnce();
      }, previewMs);
      return () => window.clearTimeout(timer);
    }

    if (!splashData) {
      if (!isLoadingFirestore) {
        finishOnce();
      }
      return;
    }

    const configuredMs = resolveSplashDurationMs(splashData.durasi);
    const targetMs = configuredMs > 0 ? Math.min(configuredMs, BOOT_SPLASH_MAX_MS) : 0;
    const elapsed = Date.now() - mountTimeRef.current;
    const remaining = Math.max(0, targetMs - elapsed);

    const timer = window.setTimeout(() => {
      finishOnce();
    }, remaining);

    return () => window.clearTimeout(timer);
  }, [isPreview, isLoadingFirestore, splashData, finishOnce]);

  const rawBg = (splashData?.warnaBackgroundLoading || '').trim();
  const hasValidBg = isValidSplashHexColor(rawBg);
  const resolvedFallback = isValidSplashHexColor(fallbackBgColor || '')
    ? fallbackBgColor!.trim().toUpperCase()
    : isPreview
    ? '#FFFFFF'
    : getInitialBootSplashBg(branchId, BOOT_SPLASH_BG_DEFAULT);
  const bgHex = hasValidBg ? rawBg.toUpperCase() : resolvedFallback;
  const isLightBg = getContrastingSplashTextColor(bgHex) === '#0F172A';
  const showFirestoreSplash = Boolean(splashData);

  useEffect(() => {
    if (isPreview || typeof document === 'undefined') return;
    document.documentElement.style.setProperty('--boot-splash-bg', bgHex);
    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.content = bgHex;
    }
  }, [bgHex, isPreview]);

  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col items-center px-6 py-8 sm:py-10 overflow-hidden select-none"
      role="status"
      aria-live="polite"
    >
      {/* Solid opaque background matching Firebase splash warnaBackgroundLoading */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <rect width="100" height="100" fill={bgHex} />
      </svg>

      {/* Top Half Spacer (holds preview close button if preview mode) */}
      <div className="relative z-10 flex-1 w-full max-w-md flex items-start justify-end">
        {isPreview && (
          <button
            type="button"
            onClick={finishOnce}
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

      {/* Center Logo ONLY from Firebase/Firestore (plain solid #EA580B before Firestore loads) */}
      {showFirestoreSplash && (
        <>
          <div className="relative z-10 shrink-0 flex items-center justify-center">
            {splashData?.logo ? (
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl overflow-hidden flex items-center justify-center">
                <img
                  src={splashData.logo}
                  alt={splashData.judul || 'Logo'}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : isPreview ? (
              <div
                className={`w-28 h-28 sm:w-32 sm:h-32 rounded-3xl border-2 border-dashed flex items-center justify-center text-xs font-bold ${
                  isLightBg ? 'border-slate-300 text-slate-400' : 'border-white/30 text-white/70'
                }`}
              >
                Logo
              </div>
            ) : null}
          </div>

          {/* Bottom Half: Firestore Title, Subtitle, Spinner & Copyright */}
          <div className="relative z-10 flex-1 w-full max-w-sm flex flex-col items-center justify-between pt-6 text-center">
            <div className="flex flex-col items-center space-y-4">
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
                        isLightBg ? 'text-slate-600' : 'text-white/90'
                      }`}
                    >
                      {splashData.subJudul}
                    </p>
                  )}
                </div>
              )}

              {/* Loading spinner inside Firestore Splash */}
              <div className="pt-1 flex items-center justify-center">
                <div
                  className={`w-7 h-7 rounded-full border-2 animate-spin ${
                    isLightBg
                      ? 'border-slate-300 border-t-slate-800'
                      : 'border-white/30 border-t-white'
                  }`}
                />
              </div>
            </div>

            {/* Footer Copyright from Firestore */}
            <div className="w-full min-h-[24px] flex items-end justify-center">
              {splashData?.copyright && (
                <p
                  className={`text-[11px] font-semibold tracking-wide ${
                    isLightBg ? 'text-slate-600' : 'text-white/85'
                  }`}
                >
                  {splashData.copyright}
                </p>
              )}
            </div>
          </div>
        </>
      )}

      {!showFirestoreSplash && <div className="relative z-10 flex-1 w-full" />}
    </div>
  );
};
