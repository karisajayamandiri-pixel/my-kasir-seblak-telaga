import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Upload,
  Save,
  RefreshCw,
  Trash2,
  Eye,
  Building2,
  Copy,
  Check,
  Clock,
  Palette,
} from 'lucide-react';
import { DataCabang, SplashSettings } from '../types';
import {
  firestoreDeleteBranchSplashSettings,
  firestoreSaveSplashSettings,
  subscribeToSplashSettings,
  uploadSplashLogo,
} from '../services/firestoreSync';
import {
  createEmptySplashSettings,
  getContrastingSplashTextColor,
  isValidSplashHexColor,
} from '../utils/splashSettings';
import { SplashScreenOverlay } from './SplashScreenOverlay';

interface SplashScreenSettingsTabProps {
  dataCabangList: DataCabang[];
  onStatusMessage: (msg: { type: 'success' | 'error'; text: string } | null) => void;
  onSuccessToast: (title: string, description: string) => void;
}

export const SplashScreenSettingsTab: React.FC<SplashScreenSettingsTabProps> = ({
  dataCabangList,
  onStatusMessage,
  onSuccessToast,
}) => {
  const [selectedBranchId, setSelectedBranchId] = useState<string>('global');
  const [globalSplashDoc, setGlobalSplashDoc] = useState<SplashSettings | null>(null);
  const [branchSplashDoc, setBranchSplashDoc] = useState<SplashSettings | null>(null);
  const [isLoadingFirestore, setIsLoadingFirestore] = useState<boolean>(true);
  const [draft, setDraft] = useState<SplashSettings>(() => createEmptySplashSettings('global'));
  const [durasiInput, setDurasiInput] = useState<string>('');
  const [isUploadingLogo, setIsUploadingLogo] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isDeletingBranchDoc, setIsDeletingBranchDoc] = useState<boolean>(false);
  const [showFullscreenPreview, setShowFullscreenPreview] = useState<boolean>(false);
  const [copiedBranchLink, setCopiedBranchLink] = useState<boolean>(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const isGlobalTarget = selectedBranchId === 'global';

  // Read live directly from Firebase Firestore (no localStorage, no hardcoded defaults)
  useEffect(() => {
    setIsLoadingFirestore(true);
    const unsub = subscribeToSplashSettings(selectedBranchId, ({
      globalSplash,
      branchSplash,
      loading,
    }) => {
      setGlobalSplashDoc(globalSplash);
      setBranchSplashDoc(branchSplash);
      setIsLoadingFirestore(loading);

      if (!loading) {
        const activeDoc = isGlobalTarget ? globalSplash : branchSplash;
        if (activeDoc) {
          setDraft({
            logo: activeDoc.logo || '',
            judul: activeDoc.judul || '',
            subJudul: activeDoc.subJudul || '',
            copyright: activeDoc.copyright || '',
            warnaBackgroundLoading: activeDoc.warnaBackgroundLoading || '',
            durasi: Number.isFinite(Number(activeDoc.durasi)) ? Number(activeDoc.durasi) : 0,
            branchId: selectedBranchId,
            updatedAt: activeDoc.updatedAt || '',
          });
          setDurasiInput(
            activeDoc.durasi !== undefined && activeDoc.durasi !== null
              ? String(activeDoc.durasi)
              : ''
          );
        } else {
          setDraft(createEmptySplashSettings(selectedBranchId));
          setDurasiInput('');
        }
      }
    });

    return () => unsub();
  }, [selectedBranchId, isGlobalTarget]);

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingLogo(true);
    onStatusMessage(null);
    try {
      const { url, source } = await uploadSplashLogo(file);
      setDraft((prev) => ({ ...prev, logo: url }));
      onStatusMessage({
        type: 'success',
        text:
          source === 'storage'
            ? 'Logo splash screen berhasil diunggah ke Firebase Storage. Klik Simpan Splash Screen.'
            : 'Logo splash screen siap disimpan ke Firestore.',
      });
    } catch (err: any) {
      onStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal memproses file logo splash screen.',
      });
    } finally {
      setIsUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    onStatusMessage(null);

    const parsedDurasi = Number(durasiInput);
    if (durasiInput.trim() === '' || Number.isNaN(parsedDurasi) || parsedDurasi < 0) {
      onStatusMessage({
        type: 'error',
        text: 'Masukkan durasi splash screen yang valid (angka dalam detik, contoh: 2).',
      });
      return;
    }

    const cleanBg = draft.warnaBackgroundLoading.trim().toUpperCase();
    if (cleanBg && !isValidSplashHexColor(cleanBg)) {
      onStatusMessage({
        type: 'error',
        text: 'Format warna background loading harus kode HEX 6 digit, misalnya #D92D20.',
      });
      return;
    }

    setIsSaving(true);
    try {
      const saved = await firestoreSaveSplashSettings(
        {
          ...draft,
          warnaBackgroundLoading: cleanBg,
          durasi: parsedDurasi,
          branchId: selectedBranchId,
        },
        selectedBranchId
      );

      const targetLabel = isGlobalTarget
        ? 'Global (settings/splash)'
        : `Cabang (${selectedBranchId})`;
      onStatusMessage({
        type: 'success',
        text: `Pengaturan Splash Screen ${targetLabel} berhasil disimpan ke Firebase Firestore dan warna background manifest telah diperbarui.`,
      });
      onSuccessToast(
        'Splash Screen Disimpan',
        `Data tersimpan ke Firestore (${isGlobalTarget ? 'settings/splash' : `settings/${selectedBranchId}/splash`}).`
      );
      setDraft(saved);
    } catch (err: any) {
      onStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal menyimpan pengaturan Splash Screen ke Firestore.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyFromGlobal = () => {
    if (!globalSplashDoc) return;
    setDraft({
      ...globalSplashDoc,
      branchId: selectedBranchId,
    });
    setDurasiInput(String(globalSplashDoc.durasi ?? ''));
    onStatusMessage({
      type: 'success',
      text: 'Data Splash Screen Global disalin ke form cabang. Klik Simpan untuk menyimpan ke Firestore cabang ini.',
    });
  };

  const handleDeleteBranchDoc = async () => {
    if (isGlobalTarget || !branchSplashDoc) return;
    setIsDeletingBranchDoc(true);
    onStatusMessage(null);
    try {
      await firestoreDeleteBranchSplashSettings(selectedBranchId);
      setDraft(createEmptySplashSettings(selectedBranchId));
      setDurasiInput('');
      onStatusMessage({
        type: 'success',
        text: `Pengaturan khusus cabang ${selectedBranchId} dihapus. Cabang ini kini mengikuti settings/splash.`,
      });
    } catch (err: any) {
      onStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal menghapus pengaturan splash screen cabang.',
      });
    } finally {
      setIsDeletingBranchDoc(false);
    }
  };

  const branchUrl =
    typeof window !== 'undefined' && !isGlobalTarget
      ? `${window.location.origin}/?branch=${encodeURIComponent(selectedBranchId)}`
      : '';

  const handleCopyBranchUrl = async () => {
    if (!branchUrl || typeof navigator === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(branchUrl).catch(() => {});
    setCopiedBranchLink(true);
    window.setTimeout(() => setCopiedBranchLink(false), 2000);
  };

  const activeColorValue = isValidSplashHexColor(draft.warnaBackgroundLoading)
    ? draft.warnaBackgroundLoading.trim().toUpperCase()
    : '#FFFFFF';
  const isLightPreview = getContrastingSplashTextColor(activeColorValue) === '#0F172A';
  const currentDocPath = isGlobalTarget
    ? 'settings/splash'
    : `settings/${selectedBranchId}/splash/default`;

  return (
    <>
      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-8"
      >
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-5">
          <div>
            <h3 className="font-black text-lg text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-red-600 dark:text-red-400" />
              <span>Pengaturan Splash Screen (Firestore Multi-Cabang)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Dibaca langsung dari Firebase Firestore (<code className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded font-mono text-[11px]">{currentDocPath}</code>) tanpa localStorage dan tanpa nilai hardcode. Warna background juga menyinkronkan <code className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded font-mono text-[11px]">background_color</code> manifest.
            </p>
          </div>

          {draft.updatedAt && (
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
              Terakhir disimpan:{' '}
              <span className="font-bold text-slate-700 dark:text-slate-200">
                {new Date(draft.updatedAt).toLocaleString('id-ID')}
              </span>
            </div>
          )}
        </div>

        {/* Multi-Branch Target Selector */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label
              htmlFor="splash-branch-select"
              className="text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100 flex items-center gap-1.5"
            >
              <Building2 className="w-4 h-4 text-red-600 dark:text-red-400" />
              <span>Pilih Cabang Target</span>
            </label>
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {isLoadingFirestore
                ? 'Memuat data Firestore...'
                : isGlobalTarget
                ? globalSplashDoc
                  ? 'Dokumen Global aktif di Firestore'
                  : 'Dokumen Global belum diisi di Firestore'
                : branchSplashDoc
                ? 'Dokumen khusus cabang aktif di Firestore'
                : 'Belum ada override cabang (mewarisi settings/splash saat dibuka)'}
            </span>
          </div>

          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
            <select
              id="splash-branch-select"
              value={selectedBranchId}
              onChange={(e) => {
                setSelectedBranchId(e.target.value);
                onStatusMessage(null);
              }}
              className="flex-1 px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="global">Global / Default Semua Cabang (settings/splash)</option>
              {dataCabangList.map((branch) => {
                const branchId = branch.branchId || branch.id;
                return (
                  <option key={branchId} value={branchId}>
                    {branch.nama} — settings/{branchId}/splash
                  </option>
                );
              })}
            </select>

            {!isGlobalTarget && globalSplashDoc && (
              <button
                type="button"
                onClick={handleCopyFromGlobal}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer transition whitespace-nowrap"
              >
                Salin dari Global
              </button>
            )}

            {!isGlobalTarget && branchSplashDoc && (
              <button
                type="button"
                disabled={isDeletingBranchDoc}
                onClick={() => void handleDeleteBranchDoc()}
                className="px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 text-xs font-extrabold text-red-700 dark:text-red-300 cursor-pointer transition whitespace-nowrap disabled:opacity-60"
              >
                {isDeletingBranchDoc ? 'Menghapus...' : 'Hapus Override Cabang'}
              </button>
            )}
          </div>

          {!isGlobalTarget && branchUrl && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700 text-[11px]">
              <div className="text-slate-600 dark:text-slate-300 truncate">
                Link buka aplikasi khusus cabang ini:{' '}
                <code className="font-mono font-bold text-slate-800 dark:text-slate-100">
                  {branchUrl}
                </code>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyBranchUrl()}
                className="px-3 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 font-bold flex items-center gap-1 cursor-pointer self-start sm:self-auto shrink-0"
              >
                {copiedBranchLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedBranchLink ? 'Tersalin' : 'Salin Link Cabang'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Main Grid: Form Fields (Left) + Live Preview (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-5">
            {/* 1. LOGO */}
            <div className="space-y-2.5">
              <label className="block text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100">
                1. LOGO SPLASH SCREEN
              </label>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="w-20 h-20 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center shrink-0">
                  {draft.logo ? (
                    <img
                      src={draft.logo}
                      alt="Logo Splash Screen"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[11px] font-bold text-slate-400 text-center px-2">
                      Belum ada logo
                    </span>
                  )}
                </div>

                <div className="flex-1 space-y-2.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={logoInputRef}
                      id="splash-logo-upload"
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleUploadLogo}
                      className="hidden"
                    />
                    <label
                      htmlFor={isUploadingLogo || isSaving ? undefined : 'splash-logo-upload'}
                      className={`px-4 py-2 rounded-xl bg-slate-900 hover:bg-black dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white text-white text-xs font-extrabold flex items-center gap-2 cursor-pointer transition ${
                        isUploadingLogo || isSaving ? 'opacity-60 pointer-events-none' : ''
                      }`}
                    >
                      {isUploadingLogo ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Mengunggah...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload Logo</span>
                        </>
                      )}
                    </label>

                    {draft.logo && (
                      <button
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, logo: '' }))}
                        className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-red-600 hover:border-red-300 flex items-center gap-1.5 cursor-pointer transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>

                  <input
                    type="text"
                    value={draft.logo}
                    onChange={(e) => setDraft((prev) => ({ ...prev, logo: e.target.value }))}
                    placeholder="URL gambar logo atau unggah dari perangkat"
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>
              </div>
            </div>

            {/* 2. JUDUL */}
            <div className="space-y-1.5">
              <label
                htmlFor="splash-judul"
                className="block text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100"
              >
                2. JUDUL
              </label>
              <input
                id="splash-judul"
                type="text"
                value={draft.judul}
                onChange={(e) => setDraft((prev) => ({ ...prev, judul: e.target.value }))}
                placeholder="Masukkan judul splash screen"
                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl text-sm font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            {/* 3. SUB JUDUL */}
            <div className="space-y-1.5">
              <label
                htmlFor="splash-subjudul"
                className="block text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100"
              >
                3. SUB JUDUL
              </label>
              <input
                id="splash-subjudul"
                type="text"
                value={draft.subJudul}
                onChange={(e) => setDraft((prev) => ({ ...prev, subJudul: e.target.value }))}
                placeholder="Masukkan sub judul splash screen"
                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            {/* 4. COPYRIGHT */}
            <div className="space-y-1.5">
              <label
                htmlFor="splash-copyright"
                className="block text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100"
              >
                4. COPYRIGHT
              </label>
              <input
                id="splash-copyright"
                type="text"
                value={draft.copyright}
                onChange={(e) => setDraft((prev) => ({ ...prev, copyright: e.target.value }))}
                placeholder="Masukkan teks copyright bagian bawah"
                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            {/* 5. WARNA BACKGROUND LOADING & 6. DURASI */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="splash-bg-hex"
                  className="block text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100 flex items-center gap-1.5"
                >
                  <Palette className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                  <span>5. WARNA BACKGROUND</span>
                </label>
                <div className="flex items-center gap-2.5 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl">
                  <input
                    id="splash-bg-picker"
                    type="color"
                    value={activeColorValue}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        warnaBackgroundLoading: e.target.value.toUpperCase(),
                      }))
                    }
                    className="w-10 h-10 rounded-xl border border-slate-300 dark:border-slate-600 cursor-pointer bg-transparent p-0 shrink-0"
                    aria-label="Color picker warna background loading"
                  />
                  <input
                    id="splash-bg-hex"
                    type="text"
                    maxLength={7}
                    value={draft.warnaBackgroundLoading}
                    onChange={(e) => {
                      const clean = e.target.value.toUpperCase().replace(/[^#0-9A-F]/g, '');
                      const normalized =
                        clean.length > 0 && !clean.startsWith('#') ? `#${clean.slice(0, 6)}` : clean;
                      setDraft((prev) => ({
                        ...prev,
                        warnaBackgroundLoading: normalized,
                      }));
                    }}
                    placeholder="#RRGGBB"
                    className="flex-1 min-w-0 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl font-mono text-xs font-black text-slate-900 dark:text-slate-100 uppercase focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="splash-durasi"
                  className="block text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100 flex items-center gap-1.5"
                >
                  <Clock className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                  <span>6. DURASI (DETIK)</span>
                </label>
                <input
                  id="splash-durasi"
                  type="number"
                  min="0"
                  max="15"
                  step="0.5"
                  value={durasiInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDurasiInput(val);
                    const num = Number(val);
                    setDraft((prev) => ({
                      ...prev,
                      durasi: Number.isFinite(num) && num >= 0 ? num : 0,
                    }));
                  }}
                  placeholder="Contoh: 2"
                  className="w-full px-4 py-3.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl text-sm font-black text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>
          </div>

          {/* Right Column: Live Mobile Splash Screen Preview */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100">
                Pratinjau Splash Screen
              </span>
              <button
                type="button"
                onClick={() => setShowFullscreenPreview(true)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer transition"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Pratinjau Layar Penuh</span>
              </button>
            </div>

            <div className="relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-lg min-h-[380px] flex flex-col items-center justify-between p-6 text-center">
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
                aria-hidden="true"
              >
                <rect width="100" height="100" fill={activeColorValue} />
              </svg>

              <div className="relative z-10 text-[10px] font-mono opacity-60">
                <span className={isLightPreview ? 'text-slate-700' : 'text-white'}>
                  {durasiInput ? `${durasiInput} detik` : '0 detik'} •{' '}
                  {draft.warnaBackgroundLoading || 'Belum diatur'}
                </span>
              </div>

              <div className="relative z-10 flex flex-col items-center gap-3 my-auto max-w-xs">
                {draft.logo ? (
                  <div className="w-20 h-20 rounded-2xl overflow-hidden shadow-lg ring-1 ring-white/25 bg-white/10">
                    <img
                      src={draft.logo}
                      alt={draft.judul || 'Logo'}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div
                    className={`w-20 h-20 rounded-2xl border-2 border-dashed flex items-center justify-center text-[11px] font-bold ${
                      isLightPreview
                        ? 'border-slate-300 text-slate-400'
                        : 'border-white/30 text-white/70'
                    }`}
                  >
                    Logo
                  </div>
                )}

                <div className="space-y-1">
                  <div
                    className={`text-lg font-black ${
                      isLightPreview ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {draft.judul || <span className="opacity-40 font-semibold">(Judul kosong)</span>}
                  </div>
                  <div
                    className={`text-xs font-semibold ${
                      isLightPreview ? 'text-slate-600' : 'text-white/85'
                    }`}
                  >
                    {draft.subJudul || <span className="opacity-40">(Sub judul kosong)</span>}
                  </div>
                </div>

                <div
                  className={`w-5 h-5 rounded-full border-2 animate-spin ${
                    isLightPreview
                      ? 'border-slate-300 border-t-slate-700'
                      : 'border-white/30 border-t-white'
                  }`}
                />
              </div>

              <div
                className={`relative z-10 text-[11px] font-semibold ${
                  isLightPreview ? 'text-slate-600' : 'text-white/80'
                }`}
              >
                {draft.copyright || <span className="opacity-40">(Copyright kosong)</span>}
              </div>
            </div>
          </div>
        </div>

        {/* Save Action Bar */}
        <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Disimpan langsung ke Firebase Firestore{' '}
            <strong className="font-mono">{currentDocPath}</strong> (tanpa localStorage).
          </div>
          <button
            type="submit"
            disabled={isSaving || isUploadingLogo}
            className="w-full sm:w-auto px-6 py-3 brand-gradient hover:opacity-95 disabled:opacity-60 text-white font-extrabold rounded-2xl shadow-lg flex items-center justify-center gap-2 cursor-pointer transition active:scale-95 text-xs"
          >
            {isSaving ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Menyimpan ke Firestore...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Simpan Splash Screen</span>
              </>
            )}
          </button>
        </div>
      </form>

      {showFullscreenPreview && (
        <SplashScreenOverlay
          isLoadingFirestore={false}
          splashData={draft}
          isPreview
          onFinish={() => setShowFullscreenPreview(false)}
        />
      )}
    </>
  );
};
