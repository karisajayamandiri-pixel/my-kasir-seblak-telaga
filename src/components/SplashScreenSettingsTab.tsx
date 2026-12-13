import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  setCachedBootSplashBg,
} from '../utils/splashSettings';
import { SplashScreenOverlay } from './SplashScreenOverlay';
import {
  BottomSheetOption,
  BottomSheetPicker,
  BottomSheetPickerTrigger,
} from './BottomSheetPicker';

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
  const [isBranchPickerOpen, setIsBranchPickerOpen] = useState<boolean>(false);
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

  const branchOptions = useMemo<BottomSheetOption<string>[]>(() => {
    const items: BottomSheetOption<string>[] = [
      {
        id: 'global',
        title: 'Global',
      },
    ];
    dataCabangList.forEach((branch) => {
      const id = branch.branchId || branch.id;
      items.push({
        id,
        title: branch.nama,
      });
    });
    return items;
  }, [dataCabangList]);

  const selectedBranchLabel = useMemo(() => {
    if (isGlobalTarget) return 'Global';
    const match = dataCabangList.find((b) => (b.branchId || b.id) === selectedBranchId);
    return match?.nama || selectedBranchId;
  }, [isGlobalTarget, dataCabangList, selectedBranchId]);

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
            ? 'Logo splash screen berhasil diunggah ke cloud storage. Klik Simpan Splash Screen.'
            : 'Logo splash screen siap disimpan ke database.',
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
        text: 'Format warna background loading harus kode HEX 6 digit, misalnya #EA580B.',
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
      setCachedBootSplashBg(selectedBranchId, saved.warnaBackgroundLoading || cleanBg);

      onStatusMessage({
        type: 'success',
        text: `Pengaturan Splash Screen "${selectedBranchLabel}" berhasil disimpan dan langsung aktif.`,
      });
      onSuccessToast(
        'Splash Screen Disimpan',
        `Pengaturan untuk ${selectedBranchLabel} berhasil diperbarui.`
      );
      setDraft(saved);
    } catch (err: any) {
      onStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal menyimpan pengaturan Splash Screen.',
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
      text: `Data Splash Screen Global disalin ke form "${selectedBranchLabel}". Klik Simpan untuk menerapkan.`,
    });
  };

  const handleDeleteBranchDoc = async () => {
    if (isGlobalTarget || !branchSplashDoc) return;
    setIsDeletingBranchDoc(true);
    onStatusMessage(null);
    try {
      await firestoreDeleteBranchSplashSettings(selectedBranchId);
      setCachedBootSplashBg(selectedBranchId, null);
      setDraft(createEmptySplashSettings(selectedBranchId));
      setDurasiInput('');
      onStatusMessage({
        type: 'success',
        text: `Pengaturan khusus cabang "${selectedBranchLabel}" dihapus dan kini mengikuti pengaturan Global.`,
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

  const inheritedColorValue =
    !isGlobalTarget && isValidSplashHexColor(globalSplashDoc?.warnaBackgroundLoading)
      ? globalSplashDoc!.warnaBackgroundLoading.trim().toUpperCase()
      : '#FFFFFF';
  const activeColorValue = isValidSplashHexColor(draft.warnaBackgroundLoading)
    ? draft.warnaBackgroundLoading.trim().toUpperCase()
    : inheritedColorValue;
  const isLightPreview = getContrastingSplashTextColor(activeColorValue) === '#0F172A';

  return (
    <>
      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 p-5 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-6"
      >
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="font-black text-lg text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-red-600 dark:text-red-400" />
              <span>Pengaturan Splash Screen</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Atur logo, judul, warna background, dan durasi layar pembuka aplikasi per cabang atau Global.
            </p>
          </div>

          {draft.updatedAt && (
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0 self-start sm:self-auto">
              Terakhir disimpan:{' '}
              <span className="font-bold text-slate-700 dark:text-slate-200">
                {new Date(draft.updatedAt).toLocaleString('id-ID')}
              </span>
            </div>
          )}
        </div>

        {/* Compact Target Cabang Selector using BottomSheetPicker */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-red-600 dark:text-red-400" />
              <span>Pilih Cabang Target</span>
            </span>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {isLoadingFirestore
                ? 'Memuat data...'
                : isGlobalTarget
                ? globalSplashDoc
                  ? 'Pengaturan Global aktif'
                  : 'Pengaturan Global belum diisi'
                : branchSplashDoc
                ? `Pengaturan khusus ${selectedBranchLabel} aktif`
                : 'Mengikuti pengaturan Global'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-full sm:w-64">
              <BottomSheetPickerTrigger
                size="sm"
                valueTitle={selectedBranchLabel}
                placeholder="Pilih cabang..."
                icon={<Building2 className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />}
                onClick={() => setIsBranchPickerOpen(true)}
              />
            </div>

            {!isGlobalTarget && globalSplashDoc && (
              <button
                type="button"
                onClick={handleCopyFromGlobal}
                className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition whitespace-nowrap"
              >
                Salin dari Global
              </button>
            )}

            {!isGlobalTarget && branchSplashDoc && (
              <button
                type="button"
                disabled={isDeletingBranchDoc}
                onClick={() => void handleDeleteBranchDoc()}
                className="px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 text-xs font-bold text-red-700 dark:text-red-300 cursor-pointer transition whitespace-nowrap disabled:opacity-60"
              >
                {isDeletingBranchDoc ? 'Menghapus...' : 'Hapus Pengaturan Cabang'}
              </button>
            )}
          </div>

          {!isGlobalTarget && branchUrl && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2.5 border-t border-slate-200 dark:border-slate-700 text-[11px]">
              <div className="text-slate-600 dark:text-slate-300 truncate">
                Link khusus cabang:{' '}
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

        {/* Form Fields 1 to 6 cleanly spaced vertically */}
        <div className="space-y-5">
          {/* 1. Upload Logo */}
          <div className="space-y-2.5">
            <label className="block text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100">
              1. Upload Logo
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
                    className={`px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-black dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition ${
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
                      className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-red-600 hover:border-red-300 flex items-center gap-1.5 cursor-pointer transition"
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
                  placeholder="URL gambar logo atau unggah dari HP"
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>
          </div>

          {/* 2. Judul */}
          <div className="space-y-2">
            <label
              htmlFor="splash-judul"
              className="block text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100"
            >
              2. Judul
            </label>
            <input
              id="splash-judul"
              type="text"
              value={draft.judul}
              onChange={(e) => setDraft((prev) => ({ ...prev, judul: e.target.value }))}
              placeholder="Contoh: TELAGA WARNA"
              className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl text-sm font-bold text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          {/* 3. Sub Judul */}
          <div className="space-y-2">
            <label
              htmlFor="splash-subjudul"
              className="block text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100"
            >
              3. Sub Judul
            </label>
            <input
              id="splash-subjudul"
              type="text"
              value={draft.subJudul}
              onChange={(e) => setDraft((prev) => ({ ...prev, subJudul: e.target.value }))}
              placeholder="Contoh: System Kasir POS & Management Multi Cabang"
              className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl text-sm font-semibold text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          {/* 4. Copyright */}
          <div className="space-y-2">
            <label
              htmlFor="splash-copyright"
              className="block text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100"
            >
              4. Copyright
            </label>
            <input
              id="splash-copyright"
              type="text"
              value={draft.copyright}
              onChange={(e) => setDraft((prev) => ({ ...prev, copyright: e.target.value }))}
              placeholder="Contoh: Copyright © 2026 All Right Reserved."
              className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl text-sm font-medium text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          {/* 5. Warna Background & 6. Durasi */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-2">
              <label
                htmlFor="splash-bg-hex"
                className="text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100 flex items-center gap-1.5"
              >
                <Palette className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                <span>5. Warna Background</span>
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
                  aria-label="Color picker warna background"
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
                  placeholder="#FFFFFF"
                  className="flex-1 min-w-0 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl font-mono text-xs font-black text-slate-900 dark:text-slate-100 uppercase focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="splash-durasi"
                className="text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100 flex items-center gap-1.5"
              >
                <Clock className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                <span>6. Durasi (Detik)</span>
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
                placeholder="Contoh: 2.5"
                className="w-full px-4 py-3.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl text-sm font-black text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
          </div>
        </div>

        {/* Live Mobile Splash Screen Preview BELOW the form */}
        <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100">
                Pratinjau Splash Screen ({selectedBranchLabel})
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Tampilan contoh splash sesuai setting yang dipilih di atas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowFullscreenPreview(true)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer transition"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Pratinjau Layar Penuh</span>
            </button>
          </div>

          <div className="relative mx-auto w-full max-w-sm rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-lg min-h-[380px] flex flex-col items-center p-6 text-center">
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              <rect width="100" height="100" fill={activeColorValue} />
            </svg>

            <div className="relative z-10 flex-1 w-full flex items-start justify-center">
              <span
                className={`text-[10px] font-mono opacity-75 ${
                  isLightPreview ? 'text-slate-700' : 'text-white'
                }`}
              >
                {durasiInput ? `${durasiInput} detik` : '0 detik'} •{' '}
                {draft.warnaBackgroundLoading || activeColorValue}
              </span>
            </div>

            {/* Centered Logo matching PWA Splash */}
            <div className="relative z-10 shrink-0 flex items-center justify-center">
              {draft.logo ? (
                <div className="w-24 h-24 rounded-3xl overflow-hidden flex items-center justify-center">
                  <img
                    src={draft.logo}
                    alt={draft.judul || 'Logo'}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div
                  className={`w-24 h-24 rounded-3xl border-2 border-dashed flex items-center justify-center text-[11px] font-bold ${
                    isLightPreview
                      ? 'border-slate-300 text-slate-400'
                      : 'border-white/30 text-white/70'
                  }`}
                >
                  Logo
                </div>
              )}
            </div>

            <div className="relative z-10 flex-1 w-full flex flex-col items-center justify-between pt-5">
              <div className="flex flex-col items-center space-y-3 max-w-xs">
                <div className="space-y-1">
                  <div
                    className={`text-lg font-black ${
                      isLightPreview ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {draft.judul || <span className="opacity-45 font-semibold">(Judul kosong)</span>}
                  </div>
                  <div
                    className={`text-xs font-semibold leading-relaxed ${
                      isLightPreview ? 'text-slate-600' : 'text-white/90'
                    }`}
                  >
                    {draft.subJudul || <span className="opacity-45">(Sub judul kosong)</span>}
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
                className={`text-[11px] font-semibold pt-4 ${
                  isLightPreview ? 'text-slate-600' : 'text-white/85'
                }`}
              >
                {draft.copyright || <span className="opacity-45">(Copyright kosong)</span>}
              </div>
            </div>
          </div>
        </div>

        {/* Save Action Bar */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Pengaturan tersimpan otomatis ke database cloud dan disinkronkan ke seluruh cabang.
          </div>
          <button
            type="submit"
            disabled={isSaving || isUploadingLogo}
            className="w-full sm:w-auto px-6 py-3 brand-gradient hover:opacity-95 disabled:opacity-60 text-white font-extrabold rounded-2xl shadow-lg flex items-center justify-center gap-2 cursor-pointer transition active:scale-95 text-xs"
          >
            {isSaving ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Menyimpan...</span>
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

      <BottomSheetPicker
        isOpen={isBranchPickerOpen}
        onClose={() => setIsBranchPickerOpen(false)}
        title="Pilih Cabang Target"
        options={branchOptions}
        selectedId={selectedBranchId}
        searchPlaceholder="Cari nama cabang..."
        onSelect={(opt) => {
          setSelectedBranchId(opt.id);
          onStatusMessage(null);
        }}
      />

      {showFullscreenPreview && (
        <SplashScreenOverlay
          isLoadingFirestore={false}
          splashData={draft}
          branchId={selectedBranchId}
          fallbackBgColor={activeColorValue}
          isPreview
          onFinish={() => setShowFullscreenPreview(false)}
        />
      )}
    </>
  );
};
