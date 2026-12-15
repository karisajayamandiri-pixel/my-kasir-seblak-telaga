import React, { useState, useEffect, useRef } from 'react';
import {
  Settings,
  Database,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Trash2,
  Store,
  UtensilsCrossed,
  Receipt,
  X,
  RefreshCw,
  Image as ImageIcon,
  Upload,
  Palette,
  Sun,
  Moon,
  Save,
  Check,
  Truck,
  Smartphone,
  Sparkles,
  Download,
  BarChart2,
  Clock,
  SlidersHorizontal,
  Eye,
  Square,
} from 'lucide-react';
import { ContohGrafikMode } from './GrafikOmsetHarianCard';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  Karyawan,
  DataCabang,
  KatalogMenu,
  BahanBaku,
  Transaksi,
  PengeluaranToko,
  Absensi,
  AppSettings,
  BorderStateColors,
  ManifestSettings,
  NavbarCustomColors,
  ThemeColorId,
  ThemeMode,
  OWNER_EMAIL,
} from '../types';
import { resetToDemoDataInFirestore, uploadManifestIcon } from '../services/firestoreSync';
import { SplashScreenSettingsTab } from './SplashScreenSettingsTab';
import { compressLogoImage, getNowShortTime } from '../utils/storage';
import { getDeliveryAvailabilityForBranch } from '../utils/branchHelper';
import {
  DEFAULT_LOGO_URL,
  DEFAULT_BUSINESS_NAME,
  THEME_COLOR_PRESETS,
  NAVBAR_COLOR_PRESETS,
  BORDER_COLOR_PRESETS,
  getThemePreset,
  resolveEffectiveTheme,
  getDefaultNavbarColorsForTheme,
  resolveEffectiveNavbarColors,
  getDefaultBorderColorsForTheme,
  resolveEffectiveBorderColors,
  isLightHexColor,
  mixHex,
} from '../utils/theme';
import {
  DEFAULT_MANIFEST_APP_NAME,
  DEFAULT_MANIFEST_SETTINGS,
  DEFAULT_MANIFEST_THEME_COLOR,
  DEFAULT_SPLASH_ICON_URL,
  MANIFEST_ICON_PRESETS,
  MANIFEST_THEME_COLOR_PRESETS,
  isEmptyOrTransparentSplashIcon,
  isValidHexColor,
  rasterizeSvgDataUrlToPng,
} from '../utils/manifestSettings';

interface PengaturanViewProps {
  currentUser: Karyawan;
  dataCabangList: DataCabang[];
  karyawanList: Karyawan[];
  katalogList: KatalogMenu[];
  bahanBakuList: BahanBaku[];
  transaksiList: Transaksi[];
  pengeluaranList: PengeluaranToko[];
  absensiList: Absensi[];
  appSettings: AppSettings;
  onSaveAppSettings: (settings: AppSettings) => Promise<void> | void;
  manifestSettings: ManifestSettings;
  onSaveManifestSettings: (settings: ManifestSettings) => Promise<void>;
  onUpdateCabang?: (cabang: DataCabang) => void;
  onManualResetSuccess?: () => void;
  onOpenResetModal?: () => void;
  contohGrafikMode?: ContohGrafikMode;
  onChangeContohGrafikMode?: (mode: ContohGrafikMode) => void;
}

export const PengaturanView: React.FC<PengaturanViewProps> = ({
  currentUser,
  dataCabangList,
  katalogList,
  bahanBakuList,
  transaksiList,
  appSettings,
  onSaveAppSettings,
  manifestSettings,
  onSaveManifestSettings,
  onUpdateCabang,
  onManualResetSuccess,
  onOpenResetModal,
  contohGrafikMode = 'auto',
  onChangeContohGrafikMode,
}) => {
  const isOwner = (currentUser.jabatan || '').trim().toLowerCase() === 'owner';
  const effectiveEmail = currentUser.email || (isOwner ? OWNER_EMAIL : '');
  const isOwnerEmail = effectiveEmail.trim().toLowerCase() === OWNER_EMAIL.toLowerCase();

  // Submenu navigation inside Pengaturan
  const [activeSubTab, setActiveSubTab] = useState<'umum' | 'manifest' | 'splash'>('umum');

  // Manifest draft state (synced with Firebase settings/manifest)
  const [draftManifestName, setDraftManifestName] = useState<string>(
    manifestSettings.appName || DEFAULT_MANIFEST_APP_NAME
  );
  const [draftManifestIconUrl, setDraftManifestIconUrl] = useState<string>(
    manifestSettings.iconUrl || DEFAULT_MANIFEST_SETTINGS.iconUrl
  );
  const [draftManifestSplashIconUrl, setDraftManifestSplashIconUrl] = useState<string>(
    manifestSettings.splashIconUrl || DEFAULT_SPLASH_ICON_URL
  );
  const [draftManifestColor, setDraftManifestColor] = useState<string>(
    manifestSettings.themeColor || DEFAULT_MANIFEST_THEME_COLOR
  );
  const [draftManifestColorInput, setDraftManifestColorInput] = useState<string>(
    manifestSettings.themeColor || DEFAULT_MANIFEST_THEME_COLOR
  );
  const [isUploadingManifestIcon, setIsUploadingManifestIcon] = useState(false);
  const [isUploadingManifestSplashIcon, setIsUploadingManifestSplashIcon] = useState(false);
  const [isSavingManifest, setIsSavingManifest] = useState(false);
  const [manifestUploadInfo, setManifestUploadInfo] = useState<string>('');
  const [manifestSplashUploadInfo, setManifestSplashUploadInfo] = useState<string>('');
  const [manifestJustSaved, setManifestJustSaved] = useState(false);
  const [rasterizedPresetMap, setRasterizedPresetMap] = useState<Record<string, string>>({});
  const manifestFileInputRef = useRef<HTMLInputElement | null>(null);
  const manifestSplashFileInputRef = useRef<HTMLInputElement | null>(null);
  const { isInstallable, isInstalled, install: triggerPwaInstall } = usePWAInstall();

  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      MANIFEST_ICON_PRESETS.map(async (preset) => {
        const png = await rasterizeSvgDataUrlToPng(preset.iconUrl, 512);
        return [preset.id, png || ''] as const;
      })
    ).then((entries) => {
      if (cancelled) return;
      const map: Record<string, string> = {};
      entries.forEach(([id, png]) => {
        if (png) map[id] = png;
      });
      setRasterizedPresetMap(map);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const cleanName = manifestSettings.appName || DEFAULT_MANIFEST_APP_NAME;
    const cleanIcon = manifestSettings.iconUrl || DEFAULT_MANIFEST_SETTINGS.iconUrl;
    const cleanSplashIcon = manifestSettings.splashIconUrl || DEFAULT_SPLASH_ICON_URL;
    const cleanColor = manifestSettings.themeColor || DEFAULT_MANIFEST_THEME_COLOR;
    setDraftManifestName(cleanName);
    setDraftManifestIconUrl(cleanIcon);
    setDraftManifestSplashIconUrl(cleanSplashIcon);
    setDraftManifestColor(cleanColor);
    setDraftManifestColorInput(cleanColor);
  }, [
    manifestSettings.appName,
    manifestSettings.iconUrl,
    manifestSettings.splashIconUrl,
    manifestSettings.themeColor,
  ]);

  // Brand & Logo draft state
  const [draftNamaUsaha, setDraftNamaUsaha] = useState(appSettings.namaUsaha);
  const [draftTagline, setDraftTagline] = useState(appSettings.tagline || '');
  const [draftLogoUrl, setDraftLogoUrl] = useState(appSettings.logoUrl);
  const [draftTarifDelivery1Km, setDraftTarifDelivery1Km] = useState<number>(
    appSettings.tarifDelivery1Km !== undefined ? appSettings.tarifDelivery1Km : 2500
  );
  const [draftTarifDeliveryPer500m, setDraftTarifDeliveryPer500m] = useState<number>(
    appSettings.tarifDeliveryPer500m !== undefined ? appSettings.tarifDeliveryPer500m : 500
  );
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [autoRemoveWhiteBg, setAutoRemoveWhiteBg] = useState<boolean>(true);
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);
  const [isSavingBranding, setIsSavingBranding] = useState(false);
  const [isSavingDeliveryTarif, setIsSavingDeliveryTarif] = useState(false);
  const [nowClock, setNowClock] = useState<string>(() => getNowShortTime());
  const [draftBranchDeliveryHours, setDraftBranchDeliveryHours] = useState<
    Record<string, { mulai: string; selesai: string }>
  >({});
  const [draftNavbar, setDraftNavbar] = useState<NavbarCustomColors>(() => ({
    ...resolveEffectiveNavbarColors(appSettings),
    useCustom: Boolean(appSettings.navbarSettings?.useCustom),
  }));
  const [draftNavbarHex, setDraftNavbarHex] = useState<
    Record<keyof Omit<NavbarCustomColors, 'useCustom'>, string>
  >(() => {
    const initial = resolveEffectiveNavbarColors(appSettings);
    return {
      bannerFrom: initial.bannerFrom,
      bannerTo: initial.bannerTo,
      bannerText: initial.bannerText,
      tabBarBg: initial.tabBarBg,
      tabText: initial.tabText,
      tabActiveBg: initial.tabActiveBg,
      tabActiveText: initial.tabActiveText,
    };
  });
  const [isSavingNavbar, setIsSavingNavbar] = useState(false);
  const [draftCustomThemeHex, setDraftCustomThemeHex] = useState<string>(() =>
    resolveEffectiveTheme(appSettings.temaWarna, appSettings.customThemeColor).primary.toUpperCase()
  );
  const [isSavingCustomTheme, setIsSavingCustomTheme] = useState(false);
  const [draftBorder, setDraftBorder] = useState<BorderStateColors>(() => ({
    ...resolveEffectiveBorderColors(appSettings),
    useCustom: Boolean(appSettings.borderSettings?.useCustom),
  }));
  const [draftBorderHex, setDraftBorderHex] = useState<
    Record<keyof Omit<BorderStateColors, 'useCustom'>, string>
  >(() => {
    const initial = resolveEffectiveBorderColors(appSettings);
    return {
      defaultBorder: initial.defaultBorder,
      inputBorder: initial.inputBorder,
      activeBorder: initial.activeBorder,
    };
  });
  const [isSavingBorder, setIsSavingBorder] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const navPreviewRef = useRef<HTMLDivElement | null>(null);
  const borderPreviewRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowClock(getNowShortTime());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setDraftBranchDeliveryHours((prev) => {
      const next: Record<string, { mulai: string; selesai: string }> = { ...prev };
      dataCabangList.forEach((b) => {
        if (b.isPusat || (b.nama || '').trim().toUpperCase() === 'DC PUSAT') return;
        next[b.id] = {
          mulai: (b.deliveryJamMulai || '08:00').slice(0, 5),
          selesai: (b.deliveryJamSelesai || '17:00').slice(0, 5),
        };
      });
      return next;
    });
  }, [dataCabangList]);

  // Sync local draft when realtime appSettings updates from Firestore
  useEffect(() => {
    setDraftNamaUsaha(appSettings.namaUsaha);
    setDraftTagline(appSettings.tagline || '');
    setDraftLogoUrl(appSettings.logoUrl);
    setDraftTarifDelivery1Km(appSettings.tarifDelivery1Km !== undefined ? appSettings.tarifDelivery1Km : 2500);
    setDraftTarifDeliveryPer500m(appSettings.tarifDeliveryPer500m !== undefined ? appSettings.tarifDeliveryPer500m : 500);
    const resolvedNav = resolveEffectiveNavbarColors(appSettings);
    const syncedNav: NavbarCustomColors = {
      ...resolvedNav,
      useCustom: Boolean(appSettings.navbarSettings?.useCustom),
    };
    setDraftNavbar(syncedNav);
    setDraftNavbarHex({
      bannerFrom: syncedNav.bannerFrom,
      bannerTo: syncedNav.bannerTo,
      bannerText: syncedNav.bannerText,
      tabBarBg: syncedNav.tabBarBg,
      tabText: syncedNav.tabText,
      tabActiveBg: syncedNav.tabActiveBg,
      tabActiveText: syncedNav.tabActiveText,
    });
    setDraftCustomThemeHex(
      resolveEffectiveTheme(appSettings.temaWarna, appSettings.customThemeColor).primary.toUpperCase()
    );
    const resolvedBorder = resolveEffectiveBorderColors(appSettings);
    const syncedBorder: BorderStateColors = {
      ...resolvedBorder,
      useCustom: Boolean(appSettings.borderSettings?.useCustom),
    };
    setDraftBorder(syncedBorder);
    setDraftBorderHex({
      defaultBorder: syncedBorder.defaultBorder,
      inputBorder: syncedBorder.inputBorder,
      activeBorder: syncedBorder.activeBorder,
    });
  }, [
    appSettings.namaUsaha,
    appSettings.tagline,
    appSettings.logoUrl,
    appSettings.tarifDelivery1Km,
    appSettings.tarifDeliveryPer500m,
    appSettings.temaWarna,
    appSettings.customThemeColor,
    appSettings.modeTampilan,
    appSettings.navbarSettings,
    appSettings.borderSettings,
  ]);

  useEffect(() => {
    const el = navPreviewRef.current;
    if (!el) return;
    const effective = draftNavbar.useCustom
      ? draftNavbar
      : getDefaultNavbarColorsForTheme(
          appSettings.temaWarna,
          appSettings.modeTampilan,
          appSettings.customThemeColor
        );
    const bannerLight = isLightHexColor(effective.bannerFrom);
    const tabBarLight = isLightHexColor(effective.tabBarBg);
    el.style.setProperty('--nav-banner-from', effective.bannerFrom);
    el.style.setProperty('--nav-banner-to', effective.bannerTo);
    el.style.setProperty('--nav-banner-text', effective.bannerText);
    el.style.setProperty(
      '--nav-banner-chip-bg',
      bannerLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(0, 0, 0, 0.2)'
    );
    el.style.setProperty('--nav-tabbar-bg', effective.tabBarBg);
    el.style.setProperty(
      '--nav-tabbar-border',
      tabBarLight ? 'rgba(15, 23, 42, 0.09)' : 'rgba(255, 255, 255, 0.12)'
    );
    el.style.setProperty('--nav-tab-text', effective.tabText);
    el.style.setProperty(
      '--nav-tab-hover-bg',
      tabBarLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.09)'
    );
    el.style.setProperty('--nav-tab-hover-text', effective.tabActiveBg);
    el.style.setProperty('--nav-tab-active-bg', effective.tabActiveBg);
    el.style.setProperty('--nav-tab-active-text', effective.tabActiveText);
    el.style.setProperty('--nav-tab-active-ring', 'rgba(15, 23, 42, 0.2)');
  }, [draftNavbar, appSettings.temaWarna, appSettings.customThemeColor, appSettings.modeTampilan]);

  useEffect(() => {
    const el = borderPreviewRef.current;
    if (!el) return;
    const isDark = appSettings.modeTampilan === 'dark';
    const effective = draftBorder.useCustom
      ? draftBorder
      : getDefaultBorderColorsForTheme(
          appSettings.temaWarna,
          appSettings.modeTampilan,
          appSettings.customThemeColor
        );
    const subtle = mixHex(effective.defaultBorder, isDark ? '#0F172A' : '#FFFFFF', 0.45);
    el.style.setProperty('--border-state-default', effective.defaultBorder);
    el.style.setProperty('--border-state-subtle', subtle);
    el.style.setProperty('--border-state-input', effective.inputBorder);
    el.style.setProperty('--border-state-active', effective.activeBorder);
    el.style.setProperty('--border-state-ring', 'rgba(15, 23, 42, 0.18)');
  }, [draftBorder, appSettings.temaWarna, appSettings.customThemeColor, appSettings.modeTampilan]);

  // Reset & notification states
  const [isResetting, setIsResetting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmInput, setConfirmInput] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [toastNotification, setToastNotification] = useState<{
    title: string;
    message: string;
  } | null>(null);

  const showSuccessToast = (title: string, message: string) => {
    setToastNotification({ title, message });
    setTimeout(() => {
      setToastNotification((prev) => (prev?.title === title && prev?.message === message ? null : prev));
    }, 4500);
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setStatusMessage(null);
    setSelectedFileName(file.name);
    setIsProcessingLogo(true);
    try {
      const { dataUrl } = await compressLogoImage(file, 320, autoRemoveWhiteBg);
      setDraftLogoUrl(dataUrl);
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal membaca file logo. Gunakan format PNG, JPG, WebP, atau SVG.',
      });
    } finally {
      setIsProcessingLogo(false);
    }
  };

  const handleResetDefaultLogo = () => {
    setDraftLogoUrl(DEFAULT_LOGO_URL);
    setSelectedFileName('logo-telaga-warna.png (Bawaan)');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftNamaUsaha.trim();
    if (!cleanName) {
      setStatusMessage({
        type: 'error',
        text: 'Nama Usaha tidak boleh kosong!',
      });
      return;
    }

    setIsSavingBranding(true);
    setStatusMessage(null);
    try {
      const isNameChanged = cleanName.toLowerCase() !== appSettings.namaUsaha.trim().toLowerCase();
      await onSaveAppSettings({
        ...appSettings,
        namaUsaha: cleanName,
        tagline: draftTagline.trim(),
        logoUrl: draftLogoUrl || DEFAULT_LOGO_URL,
      });

      const msg = isNameChanged
        ? `Identitas usaha diperbarui menjadi "${cleanName}". Tampilan Login, Header, Struk, Laporan, dan data master terkait otomatis menyesuaikan.`
        : 'Logo, Nama Usaha, dan Slogan Struk berhasil disimpan & disinkronkan ke seluruh perangkat.';
      setStatusMessage({ type: 'success', text: msg });
      showSuccessToast('Logo & Nama Usaha Disimpan', msg);
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal menyimpan pengaturan logo & nama usaha.',
      });
    } finally {
      setIsSavingBranding(false);
    }
  };

  const handleSaveDeliveryTarif = async (e: React.FormEvent) => {
    e.preventDefault();
    const tarif1Km = Number(draftTarifDelivery1Km);
    const tarifPer500m = Number(draftTarifDeliveryPer500m);

    if (isNaN(tarif1Km) || tarif1Km < 0) {
      setStatusMessage({
        type: 'error',
        text: 'Tarif dasar 1 km harus berupa angka valid (minimal Rp 0)!',
      });
      return;
    }

    if (isNaN(tarifPer500m) || tarifPer500m < 0) {
      setStatusMessage({
        type: 'error',
        text: 'Tarif tambahan per 0.5 km harus berupa angka valid (minimal Rp 0)!',
      });
      return;
    }

    setIsSavingDeliveryTarif(true);
    setStatusMessage(null);
    try {
      await onSaveAppSettings({
        ...appSettings,
        tarifDelivery1Km: tarif1Km,
        tarifDeliveryPer500m: tarifPer500m,
      });

      const msg = `Tarif pengiriman berhasil diperbarui: Dasar 1 km = Rp ${tarif1Km.toLocaleString('id-ID')} & tambahan per 0.5 km = Rp ${tarifPer500m.toLocaleString('id-ID')}. Berlaku otomatis di POS Kasir.`;
      setStatusMessage({ type: 'success', text: msg });
      showSuccessToast('Tarif Ongkir Disimpan', msg);
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal menyimpan pengaturan tarif pengiriman.',
      });
    } finally {
      setIsSavingDeliveryTarif(false);
    }
  };

  const handleSelectThemeColor = async (temaWarna: ThemeColorId) => {
    const preset = getThemePreset(temaWarna);
    try {
      await onSaveAppSettings({
        ...appSettings,
        temaWarna,
        customThemeColor: '',
      });
      setDraftCustomThemeHex(preset.primary.toUpperCase());
      showSuccessToast(
        'Tema Warna Diperbarui',
        `Tema "${preset.nama}" beserta warna seluruh tombol dan aksen aktif di seluruh tampilan.`
      );
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal menyimpan pilihan warna tema.',
      });
    }
  };

  const handleCustomThemeInputChange = (rawValue: string) => {
    const clean = rawValue.toUpperCase().replace(/[^#0-9A-F]/g, '');
    const withHash = clean.length > 0 && !clean.startsWith('#') ? `#${clean}` : clean;
    setDraftCustomThemeHex(withHash.slice(0, 7));
  };

  const handleSaveCustomThemeColor = async () => {
    const cleanHex = draftCustomThemeHex.trim().toUpperCase();
    if (!isValidHexColor(cleanHex)) {
      setStatusMessage({
        type: 'error',
        text: 'Kode warna tema/tombol kustom harus format HEX 6 digit yang valid (contoh: #0EA5E9).',
      });
      return;
    }
    setIsSavingCustomTheme(true);
    setStatusMessage(null);
    try {
      await onSaveAppSettings({
        ...appSettings,
        customThemeColor: cleanHex,
      });
      const msg = `Warna utama & seluruh tombol aplikasi berhasil diubah ke ${cleanHex}.`;
      setStatusMessage({ type: 'success', text: msg });
      showSuccessToast('Warna Tombol & Tema Diperbarui', msg);
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal menyimpan warna tema kustom.',
      });
    } finally {
      setIsSavingCustomTheme(false);
    }
  };

  const handleSelectThemeMode = async (modeTampilan: ThemeMode) => {
    try {
      await onSaveAppSettings({
        ...appSettings,
        modeTampilan,
      });
      showSuccessToast(
        'Mode Tampilan Diubah',
        modeTampilan === 'dark' ? 'Mode Gelap (Dark Mode) diaktifkan.' : 'Mode Terang (Light Mode) diaktifkan.'
      );
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal mengubah mode tampilan.',
      });
    }
  };

  const updateDraftNavbarField = (
    field: keyof Omit<NavbarCustomColors, 'useCustom'>,
    rawValue: string
  ) => {
    const clean = rawValue.toUpperCase().replace(/[^#0-9A-F]/g, '');
    const withHash = clean.length > 0 && !clean.startsWith('#') ? `#${clean}` : clean;
    setDraftNavbarHex((prev) => ({ ...prev, [field]: withHash.slice(0, 7) }));
    if (isValidHexColor(withHash)) {
      setDraftNavbar((prev) => ({
        ...prev,
        useCustom: true,
        [field]: withHash,
      }));
    }
  };

  const handleApplyNavbarPreset = (colors: Omit<NavbarCustomColors, 'useCustom'>) => {
    setDraftNavbar({
      useCustom: true,
      ...colors,
    });
    setDraftNavbarHex({ ...colors });
  };

  const handleSaveNavbarSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const colorFields: Array<keyof Omit<NavbarCustomColors, 'useCustom'>> = [
      'bannerFrom',
      'bannerTo',
      'bannerText',
      'tabBarBg',
      'tabText',
      'tabActiveBg',
      'tabActiveText',
    ];
    for (const key of colorFields) {
      if (!isValidHexColor(draftNavbarHex[key])) {
        setStatusMessage({
          type: 'error',
          text: 'Pastikan seluruh kode warna Navigator Bar berformat HEX 6 digit yang valid (contoh: #EA580C).',
        });
        return;
      }
    }

    setIsSavingNavbar(true);
    setStatusMessage(null);
    try {
      const nextNavbar: NavbarCustomColors = {
        useCustom: draftNavbar.useCustom,
        bannerFrom: draftNavbarHex.bannerFrom.toUpperCase(),
        bannerTo: draftNavbarHex.bannerTo.toUpperCase(),
        bannerText: draftNavbarHex.bannerText.toUpperCase(),
        tabBarBg: draftNavbarHex.tabBarBg.toUpperCase(),
        tabText: draftNavbarHex.tabText.toUpperCase(),
        tabActiveBg: draftNavbarHex.tabActiveBg.toUpperCase(),
        tabActiveText: draftNavbarHex.tabActiveText.toUpperCase(),
      };
      await onSaveAppSettings({
        ...appSettings,
        navbarSettings: nextNavbar,
      });
      const msg = nextNavbar.useCustom
        ? 'Warna kustom Navigator Bar berhasil disimpan & langsung diterapkan ke seluruh perangkat.'
        : 'Navigator Bar diatur mengikuti tema tampilan aplikasi secara otomatis.';
      setStatusMessage({ type: 'success', text: msg });
      showSuccessToast('Navigator Bar Diperbarui', msg);
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal menyimpan pengaturan warna Navigator Bar.',
      });
    } finally {
      setIsSavingNavbar(false);
    }
  };

  const handleResetNavbarToTheme = async () => {
    const themeDefaults = getDefaultNavbarColorsForTheme(appSettings.temaWarna, appSettings.modeTampilan);
    setDraftNavbar({ ...themeDefaults, useCustom: false });
    setDraftNavbarHex({
      bannerFrom: themeDefaults.bannerFrom,
      bannerTo: themeDefaults.bannerTo,
      bannerText: themeDefaults.bannerText,
      tabBarBg: themeDefaults.tabBarBg,
      tabText: themeDefaults.tabText,
      tabActiveBg: themeDefaults.tabActiveBg,
      tabActiveText: themeDefaults.tabActiveText,
    });
    setIsSavingNavbar(true);
    try {
      await onSaveAppSettings({
        ...appSettings,
        navbarSettings: { ...themeDefaults, useCustom: false },
      });
      const msg = 'Warna Navigator Bar dikembalikan mengikuti tema aplikasi aktif.';
      setStatusMessage({ type: 'success', text: msg });
      showSuccessToast('Navigator Bar Direset', msg);
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal mereset pengaturan Navigator Bar.',
      });
    } finally {
      setIsSavingNavbar(false);
    }
  };

  const updateDraftBorderField = (
    field: keyof Omit<BorderStateColors, 'useCustom'>,
    rawValue: string
  ) => {
    const clean = rawValue.toUpperCase().replace(/[^#0-9A-F]/g, '');
    const withHash = clean.length > 0 && !clean.startsWith('#') ? `#${clean}` : clean;
    setDraftBorderHex((prev) => ({ ...prev, [field]: withHash.slice(0, 7) }));
    if (isValidHexColor(withHash)) {
      setDraftBorder((prev) => ({
        ...prev,
        useCustom: true,
        [field]: withHash,
      }));
    }
  };

  const handleApplyBorderPreset = (colors: Omit<BorderStateColors, 'useCustom'>) => {
    setDraftBorder({
      useCustom: true,
      ...colors,
    });
    setDraftBorderHex({ ...colors });
  };

  const handleSaveBorderSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const borderFields: Array<keyof Omit<BorderStateColors, 'useCustom'>> = [
      'defaultBorder',
      'inputBorder',
      'activeBorder',
    ];
    for (const key of borderFields) {
      if (!isValidHexColor(draftBorderHex[key])) {
        setStatusMessage({
          type: 'error',
          text: 'Pastikan seluruh kode warna Border State berformat HEX 6 digit yang valid (contoh: #E2E8F0).',
        });
        return;
      }
    }

    setIsSavingBorder(true);
    setStatusMessage(null);
    try {
      const nextBorder: BorderStateColors = {
        useCustom: draftBorder.useCustom,
        defaultBorder: draftBorderHex.defaultBorder.toUpperCase(),
        inputBorder: draftBorderHex.inputBorder.toUpperCase(),
        activeBorder: draftBorderHex.activeBorder.toUpperCase(),
      };
      await onSaveAppSettings({
        ...appSettings,
        borderSettings: nextBorder,
      });
      const msg = nextBorder.useCustom
        ? 'Warna Border State kustom berhasil disimpan & langsung diterapkan ke seluruh perangkat.'
        : 'Warna Border State diatur mengikuti tema aplikasi secara otomatis.';
      setStatusMessage({ type: 'success', text: msg });
      showSuccessToast('Border State Diperbarui', msg);
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal menyimpan pengaturan warna Border State.',
      });
    } finally {
      setIsSavingBorder(false);
    }
  };

  const handleResetBorderToTheme = async () => {
    const themeDefaults = getDefaultBorderColorsForTheme(
      appSettings.temaWarna,
      appSettings.modeTampilan,
      appSettings.customThemeColor
    );
    setDraftBorder({ ...themeDefaults, useCustom: false });
    setDraftBorderHex({
      defaultBorder: themeDefaults.defaultBorder,
      inputBorder: themeDefaults.inputBorder,
      activeBorder: themeDefaults.activeBorder,
    });
    setIsSavingBorder(true);
    try {
      await onSaveAppSettings({
        ...appSettings,
        borderSettings: { ...themeDefaults, useCustom: false },
      });
      const msg = 'Warna Border State dikembalikan mengikuti tema aplikasi aktif.';
      setStatusMessage({ type: 'success', text: msg });
      showSuccessToast('Border State Direset', msg);
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal mereset pengaturan Border State.',
      });
    } finally {
      setIsSavingBorder(false);
    }
  };

  const handleOpenResetModal = () => {
    setConfirmInput('');
    setModalError(null);
    setShowConfirmModal(true);
  };

  const handleExecuteReset = async () => {
    if (!isOwnerEmail) {
      setModalError(`Akses Ditolak: Hanya akun dengan email ${OWNER_EMAIL} yang dapat mereset data demo.`);
      return;
    }

    if (confirmInput.trim().toUpperCase() !== 'RESET') {
      setModalError("Ketik kata 'RESET' persis seperti petunjuk.");
      return;
    }

    setIsResetting(true);
    setModalError(null);
    setStatusMessage(null);

    try {
      const res = await resetToDemoDataInFirestore(effectiveEmail);
      if (res.success) {
        if (onChangeContohGrafikMode) onChangeContohGrafikMode('auto');
        setStatusMessage({
          type: 'success',
          text: 'Data demo (dengan penanda isDemo=true) berhasil di-reset ke Firebase Firestore. Hanya Owner yang dapat menghapus data ini.',
        });
        setShowConfirmModal(false);
        if (onManualResetSuccess) onManualResetSuccess();
      } else {
        setStatusMessage({
          type: 'error',
          text: res.message || 'Gagal mereset data ke Firestore.',
        });
      }
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Terjadi kesalahan saat mereset data ke Firestore.',
      });
    } finally {
      setIsResetting(false);
    }
  };

  const handleManifestIconFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setStatusMessage(null);
    setManifestUploadInfo('');
    setIsUploadingManifestIcon(true);
    try {
      const { url, source } = await uploadManifestIcon(file);
      setDraftManifestIconUrl(url);
      setManifestUploadInfo(
        source === 'storage'
          ? `Icon "${file.name}" berhasil diunggah ke Firebase Storage. Klik "Simpan Setting Manifest" untuk menerapkan.`
          : `Icon "${file.name}" berhasil disiapkan (512x512). Klik "Simpan Setting Manifest" untuk menerapkan ke semua HP.`
      );
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal mengunggah icon aplikasi dari galeri.',
      });
    } finally {
      setIsUploadingManifestIcon(false);
      if (manifestFileInputRef.current) {
        manifestFileInputRef.current.value = '';
      }
    }
  };

  const handleManifestSplashIconFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setStatusMessage(null);
    setManifestSplashUploadInfo('');
    setIsUploadingManifestSplashIcon(true);
    try {
      const { url, source } = await uploadManifestIcon(file);
      setDraftManifestSplashIconUrl(url);
      setManifestSplashUploadInfo(
        source === 'storage'
          ? `Icon splash "${file.name}" berhasil diunggah. Klik "Simpan Setting Manifest" untuk menerapkan.`
          : `Icon splash "${file.name}" siap disimpan.`
      );
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal mengunggah icon splash screen dari galeri.',
      });
    } finally {
      setIsUploadingManifestSplashIcon(false);
      if (manifestSplashFileInputRef.current) {
        manifestSplashFileInputRef.current.value = '';
      }
    }
  };

  const handleSaveManifestForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftManifestName.trim();
    if (!cleanName) {
      setStatusMessage({
        type: 'error',
        text: 'Nama Aplikasi tidak boleh kosong!',
      });
      return;
    }
    const cleanHex = draftManifestColor.trim().toUpperCase();
    if (!isValidHexColor(cleanHex)) {
      setStatusMessage({
        type: 'error',
        text: 'Kode warna tema harus format HEX yang valid (contoh: #EA580B).',
      });
      return;
    }

    setIsSavingManifest(true);
    setStatusMessage(null);
    setManifestJustSaved(false);
    try {
      let iconUrlToSave = draftManifestIconUrl || DEFAULT_MANIFEST_SETTINGS.iconUrl;
      if (iconUrlToSave.startsWith('data:image/svg+xml')) {
        const pngIcon = await rasterizeSvgDataUrlToPng(iconUrlToSave, 512);
        if (pngIcon) {
          iconUrlToSave = pngIcon;
        }
      }

      const splashIconUrlToSave = draftManifestSplashIconUrl || DEFAULT_SPLASH_ICON_URL;

      await onSaveManifestSettings({
        appName: cleanName,
        iconUrl: iconUrlToSave,
        splashIconUrl: splashIconUrlToSave,
        themeColor: cleanHex,
        updatedAt: new Date().toISOString(),
      });
      setManifestJustSaved(true);
      const msg =
        'Berhasil disimpan ke Setting Manifest. Icon Home Screen & Icon Splash Screen terpisah sudah diperbarui.';
      setStatusMessage({ type: 'success', text: msg });
      showSuccessToast('Setting Manifest Disimpan', msg);
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Gagal menyimpan Setting Manifest ke Firebase.',
      });
    } finally {
      setIsSavingManifest(false);
    }
  };

  const handleInstallAppClick = async () => {
    if (!isInstallable) return;
    const accepted = await triggerPwaInstall();
    if (accepted) {
      showSuccessToast(
        'Instalasi Aplikasi Dimulai',
        `Aplikasi "${safeManifestName}" dipasang ke perangkat dari Setting Manifest.`
      );
    }
  };

  const activePreset = resolveEffectiveTheme(appSettings.temaWarna, appSettings.customThemeColor);
  const previewBrandName = draftNamaUsaha.trim() || appSettings.namaUsaha || DEFAULT_BUSINESS_NAME;
  const activeManifestPreset = MANIFEST_ICON_PRESETS.find(
    (p) => p.iconUrl === draftManifestIconUrl || rasterizedPresetMap[p.id] === draftManifestIconUrl
  );
  const safeManifestColor = isValidHexColor(draftManifestColor)
    ? draftManifestColor.toUpperCase()
    : DEFAULT_MANIFEST_THEME_COLOR;
  const safeManifestName = draftManifestName.trim() || DEFAULT_MANIFEST_APP_NAME;

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-zinc-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden border border-slate-700">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="p-2 bg-amber-500 text-slate-950 rounded-xl font-black text-xs flex items-center gap-1.5 shadow-md">
                <Settings className="w-4 h-4" />
                <span>PENGATURAN APLIKASI &amp; SISTEM</span>
              </span>
            </div>
            <h2 className="text-2xl font-black tracking-wide text-white">
              Identitas Usaha, Tema & Pengaturan Sistem
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Kelola Logo usaha, Nama Usaha <strong>{appSettings.namaUsaha}</strong>, pilihan Tema Tampilan, serta
              sinkronisasi Cloud Firestore. Perubahan logo, nama usaha, dan tema langsung berlaku di layar Login,
              Header, Struk Kasir, Tiket Dapur, Laporan, dan seluruh modul.
            </p>
          </div>
        </div>
      </div>

      {/* Submenu Tabs: Pengaturan Utama (Dalam Aplikasi) | Setting Manifest (Luar Aplikasi) */}
      <div className="bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs grid grid-cols-1 sm:flex sm:flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setActiveSubTab('umum');
            setStatusMessage(null);
          }}
          className={`w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap ${
            activeSubTab === 'umum'
              ? 'brand-tab-active'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Settings className="w-4 h-4 shrink-0" />
          <span>Pengaturan Utama (Dalam Aplikasi)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveSubTab('manifest');
            setStatusMessage(null);
          }}
          className={`w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap ${
            activeSubTab === 'manifest'
              ? 'brand-tab-active'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>Setting Manifest (Luar Aplikasi)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveSubTab('splash');
            setStatusMessage(null);
          }}
          className={`w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap ${
            activeSubTab === 'splash'
              ? 'brand-tab-active'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>Splash Screen</span>
        </button>
      </div>

      {/* Notification Banner */}
      {statusMessage && (
        <div
          className={`p-4 rounded-2xl border text-xs font-bold flex items-center justify-between ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="p-1 hover:bg-black/5 dark:hover:bg-white/10 rounded-lg cursor-pointer text-slate-500 dark:text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeSubTab === 'manifest' && (
        <form
          onSubmit={handleSaveManifestForm}
          className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-8"
        >
          {/* Header Submenu Setting Manifest */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-5">
            <div>
              <h3 className="font-black text-lg text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-red-600 dark:text-red-400" />
                <span>Setting Manifest (Luar Aplikasi / Install HP)</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Khusus mengatur <strong>Nama, Icon &amp; Warna di Layar Utama HP</strong> saat aplikasi di-install ke perangkat (file <code className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded font-mono text-[11px]">manifest</code>). Header &amp; logo di dalam aplikasi tetap statis sesuai Pengaturan Utama.
              </p>
            </div>
            {manifestSettings.updatedAt && (
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
                Terakhir disinkron:{' '}
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  {new Date(manifestSettings.updatedAt).toLocaleString('id-ID')}
                </span>
              </div>
            )}
          </div>

          {/* 1. NAMA APLIKASI */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="manifest-app-name"
                className="block text-xs font-black tracking-wide uppercase text-slate-800 dark:text-slate-100"
              >
                1. NAMA APLIKASI
              </label>
              {draftManifestName !== DEFAULT_MANIFEST_APP_NAME && (
                <button
                  type="button"
                  onClick={() => setDraftManifestName(DEFAULT_MANIFEST_APP_NAME)}
                  className="text-[11px] font-bold text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 cursor-pointer transition"
                >
                  Reset Default ({DEFAULT_MANIFEST_APP_NAME})
                </button>
              )}
            </div>
            <input
              id="manifest-app-name"
              type="text"
              required
              maxLength={40}
              value={draftManifestName}
              onChange={(e) => setDraftManifestName(e.target.value)}
              placeholder="My Telaga"
              className="w-full max-w-md px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl font-black text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Default: <strong>My Telaga</strong>. Nama ini hanya tampil di ikon Layar Utama HP setelah aplikasi di-install (bukan header di dalam aplikasi).
            </p>
          </div>

          {/* 2 TAMPILAN ICON PWA: 1. HOME SCREEN (512x512 MASKABLE) & 2. SPLASH SCREEN (splash-empty.png ANY) */}
          <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-xs font-black tracking-wide uppercase text-slate-800 dark:text-slate-100">
                  2. PENGATURAN 2 TAMPILAN ICON PWA
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Ikon Home Screen memakai <strong>512x512 maskable</strong> berlatar warna solid, sedangkan Splash Screen memakai PNG transparan kosong <strong>splash-empty.png</strong> (<code>purpose: "any"</code>) agar layar pembuka tampil polos sesuai <code>background_color</code>.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {/* KARTU 1: ICON HOME SCREEN (512x512 MASKABLE DENGAN LATAR BELAKANG WARNA SOLID) */}
              <div className="p-5 sm:p-6 rounded-3xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-5 min-w-0">
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-black uppercase tracking-wide text-slate-900 dark:text-slate-100">
                        1. ICON HOME SCREEN (MASKABLE)
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-[10px] font-black shrink-0 font-mono whitespace-nowrap">
                        512x512 maskable
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Ikon utama dari perangkat (512x512) dengan latar belakang warna solid <strong>{safeManifestColor}</strong>.
                    </p>
                  </div>

                  {/* Preview Icon Home Screen + Tombol Pilih File */}
                  <div className="flex flex-col sm:flex-row items-center gap-5 p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                    <div className="flex flex-col items-center gap-2 shrink-0">
                      <div className="relative w-24 h-24 aspect-square rounded-3xl overflow-hidden border-2 border-slate-200 dark:border-slate-600 shadow-md flex items-center justify-center shrink-0">
                        <svg
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          className="absolute inset-0 w-full h-full"
                          aria-hidden="true"
                        >
                          <rect width="100" height="100" fill={safeManifestColor} />
                        </svg>
                        <img
                          src={draftManifestIconUrl || DEFAULT_MANIFEST_SETTINGS.iconUrl}
                          alt={`Icon ${safeManifestName}`}
                          referrerPolicy="no-referrer"
                          className="relative z-10 w-[74px] h-[74px] aspect-square object-contain"
                        />
                      </div>
                      <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300 truncate max-w-[112px]">
                        {safeManifestName}
                      </span>
                    </div>

                    <div className="space-y-2.5 w-full sm:flex-1 min-w-0 text-center sm:text-left">
                      <input
                        ref={manifestFileInputRef}
                        id="manifest-icon-upload"
                        type="file"
                        accept="image/*"
                        onChange={handleManifestIconFileChange}
                        disabled={isUploadingManifestIcon || isSavingManifest}
                        className="sr-only"
                      />
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <label
                          htmlFor={isUploadingManifestIcon || isSavingManifest ? undefined : 'manifest-icon-upload'}
                          className={`px-4 py-2.5 bg-slate-900 hover:bg-black dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 text-white font-extrabold text-xs rounded-xl shadow-md inline-flex items-center justify-center gap-2 transition active:scale-95 select-none whitespace-nowrap ${
                            isUploadingManifestIcon || isSavingManifest
                              ? 'opacity-60 pointer-events-none'
                              : 'cursor-pointer'
                          }`}
                        >
                          {isUploadingManifestIcon ? (
                            <>
                              <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                              <span>Mengunggah...</span>
                            </>
                          ) : (
                            <>
                              <Upload className="w-4 h-4 shrink-0" />
                              <span>Pilih File</span>
                            </>
                          )}
                        </label>

                        {!activeManifestPreset && (
                          <button
                            type="button"
                            onClick={() => {
                              setDraftManifestIconUrl(MANIFEST_ICON_PRESETS[0].iconUrl);
                              setManifestUploadInfo('');
                            }}
                            className="px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>

                      {manifestUploadInfo ? (
                        <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-start justify-center sm:justify-start gap-1.5 leading-relaxed">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{manifestUploadInfo}</span>
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                          Pilih file ikon utama dari perangkat (512x512). Otomatis diberi latar belakang warna solid di manifest (<code>"purpose": "maskable"</code>).
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Preset ringkas ikon bawaan */}
                <div className="space-y-2.5 pt-3 border-t border-slate-200/70 dark:border-slate-700">
                  <div className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300">
                    Pilihan Cepat Icon Bawaan
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                    {MANIFEST_ICON_PRESETS.map((preset) => {
                      const isSelected =
                        draftManifestIconUrl === preset.iconUrl ||
                        rasterizedPresetMap[preset.id] === draftManifestIconUrl;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.label}
                          onClick={() => {
                            setDraftManifestIconUrl(preset.iconUrl);
                            setManifestUploadInfo('');
                          }}
                          className={`relative aspect-square p-2 rounded-2xl border-2 flex items-center justify-center transition cursor-pointer ${
                            isSelected
                              ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/30 shadow-xs'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300'
                          }`}
                        >
                          <img
                            src={preset.iconUrl}
                            alt={`Icon ${preset.label}`}
                            className="w-10 h-10 aspect-square rounded-xl object-cover"
                          />
                          {isSelected && (
                            <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-orange-600 text-white flex items-center justify-center shadow">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* KARTU 2: SPLASH SCREEN (splash-empty.png 512x512 TRANSPARAN + purpose: "any") */}
              <div className="p-5 sm:p-6 rounded-3xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-5 min-w-0">
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-black uppercase tracking-wide text-slate-900 dark:text-slate-100">
                        2. BACKGROUND / SPLASH SCREEN (ANY)
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-orange-600 text-white text-[10px] font-black shrink-0 font-mono whitespace-nowrap">
                        512x512 any
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Memakai <code>splash-empty.png</code> transparan 100% (512x512) agar layar pembuka tampil polos sesuai warna <code>background_color</code> (<strong>{safeManifestColor}</strong>).
                    </p>
                  </div>

                  {/* Preview Layar Pembuka + Tombol splash-empty.png & Pilih File */}
                  <div className="flex flex-col sm:flex-row items-center gap-5 p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                    <div className="flex flex-col items-center gap-2 shrink-0">
                      <div className="relative w-24 h-24 aspect-square rounded-3xl overflow-hidden border-2 border-slate-200 dark:border-slate-600 shadow-md flex items-center justify-center shrink-0">
                        <svg
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          className="absolute inset-0 w-full h-full"
                          aria-hidden="true"
                        >
                          <rect width="100" height="100" fill={safeManifestColor} />
                        </svg>
                        {!isEmptyOrTransparentSplashIcon(draftManifestSplashIconUrl) && (
                          <img
                            src={draftManifestSplashIconUrl}
                            alt="Splash Screen PWA"
                            className="relative z-10 w-[74px] h-[74px] aspect-square rounded-2xl object-contain"
                          />
                        )}
                      </div>
                      <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300 font-mono">
                        {isEmptyOrTransparentSplashIcon(draftManifestSplashIconUrl)
                          ? `splash-empty (${safeManifestColor})`
                          : safeManifestColor}
                      </span>
                    </div>

                    <div className="space-y-2.5 w-full sm:flex-1 min-w-0 text-center sm:text-left">
                      <input
                        ref={manifestSplashFileInputRef}
                        id="manifest-splash-icon-upload"
                        type="file"
                        accept="image/*"
                        onChange={handleManifestSplashIconFileChange}
                        disabled={isUploadingManifestSplashIcon || isSavingManifest}
                        className="sr-only"
                      />
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDraftManifestSplashIconUrl(DEFAULT_SPLASH_ICON_URL);
                            setManifestSplashUploadInfo(
                              'Splash Screen diset ke PNG transparan kosong (splash-empty.png) agar tampil polos sesuai background_color.'
                            );
                          }}
                          className={`px-3.5 py-2.5 font-extrabold text-xs rounded-xl border transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                            isEmptyOrTransparentSplashIcon(draftManifestSplashIconUrl)
                              ? 'bg-orange-600 text-white border-orange-600 shadow-sm'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>Transparan (splash-empty.png)</span>
                        </button>

                        <label
                          htmlFor={isUploadingManifestSplashIcon || isSavingManifest ? undefined : 'manifest-splash-icon-upload'}
                          className={`px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl inline-flex items-center justify-center gap-2 transition active:scale-95 select-none whitespace-nowrap ${
                            isUploadingManifestSplashIcon || isSavingManifest
                              ? 'opacity-60 pointer-events-none'
                              : 'cursor-pointer'
                          }`}
                        >
                          {isUploadingManifestSplashIcon ? (
                            <>
                              <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                              <span>Mengunggah...</span>
                            </>
                          ) : (
                            <>
                              <Upload className="w-4 h-4 shrink-0" />
                              <span>Pilih File</span>
                            </>
                          )}
                        </label>
                      </div>

                      {manifestSplashUploadInfo ? (
                        <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-start justify-center sm:justify-start gap-1.5 leading-relaxed">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{manifestSplashUploadInfo}</span>
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                          Default memakai <code>splash-empty.png</code> 512x512 transparan kosong (<code>"purpose": "any"</code>) sehingga layar pembuka polos 1 warna.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Warna Solid Background Home Screen & Splash Screen */}
                <div className="space-y-3 pt-3 border-t border-slate-200/70 dark:border-slate-700">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <label
                      htmlFor="manifest-theme-picker"
                      className="flex items-center gap-2.5 cursor-pointer"
                    >
                      <input
                        id="manifest-theme-picker"
                        type="color"
                        value={safeManifestColor}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase();
                          setDraftManifestColor(val);
                          setDraftManifestColorInput(val);
                        }}
                        className="w-9 h-9 rounded-xl border border-slate-300 dark:border-slate-600 cursor-pointer bg-transparent p-0 shrink-0"
                      />
                      <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                        Warna Solid Background (Home &amp; Splash)
                      </span>
                    </label>
                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">HEX</span>
                      <input
                        type="text"
                        maxLength={7}
                        value={draftManifestColorInput}
                        onChange={(e) => {
                          const raw = e.target.value.toUpperCase().replace(/[^#0-9A-F]/g, '');
                          const normalizedVal =
                            raw.length > 0 && !raw.startsWith('#') ? `#${raw.slice(0, 6)}` : raw;
                          setDraftManifestColorInput(normalizedVal);
                          if (isValidHexColor(normalizedVal)) {
                            setDraftManifestColor(normalizedVal);
                          }
                        }}
                        placeholder="#EA580B"
                        className="w-24 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg font-mono text-[11px] font-black text-slate-900 dark:text-slate-100 uppercase focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {MANIFEST_THEME_COLOR_PRESETS.map((c) => {
                      const active = safeManifestColor === c.hex.toUpperCase();
                      return (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() => {
                            const upperHex = c.hex.toUpperCase();
                            setDraftManifestColor(upperHex);
                            setDraftManifestColorInput(upperHex);
                          }}
                          className={`px-3 py-1.5 rounded-xl border text-[11px] font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                            active
                              ? 'border-orange-500 ring-1 ring-orange-400/30 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                              : 'border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                          }`}
                        >
                          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 rounded-xs shrink-0" aria-hidden="true">
                            <rect width="16" height="16" rx="4" fill={c.hex} />
                          </svg>
                          <span>{c.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Simpan & Instal Aplikasi (beforeinstallprompt) */}
          <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Disimpan ke Firebase <strong>settings / manifest</strong> sebagai sumber utama manifest PWA aplikasi.
              </div>
              <div className="w-full sm:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                {!isInstalled && isInstallable && (
                  <button
                    type="button"
                    onClick={() => void handleInstallAppClick()}
                    className="w-full sm:w-auto px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-2xl shadow-lg flex items-center justify-center gap-2 cursor-pointer transition active:scale-95 text-xs"
                  >
                    <Download className="w-4 h-4" />
                    <span>Instal Aplikasi</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isSavingManifest || isUploadingManifestIcon || isUploadingManifestSplashIcon}
                  className="w-full sm:w-auto px-6 py-3 brand-gradient hover:opacity-95 disabled:opacity-60 text-white font-extrabold rounded-2xl shadow-lg flex items-center justify-center gap-2 cursor-pointer transition active:scale-95 text-xs"
                >
                  {isSavingManifest ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Menyimpan Manifest...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Simpan Setting Manifest</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {manifestJustSaved && (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="relative w-11 h-11 rounded-xl overflow-hidden border border-emerald-300 dark:border-emerald-700 flex items-center justify-center">
                      <svg viewBox="0 0 44 44" preserveAspectRatio="none" className="absolute inset-0 w-full h-full" aria-hidden="true">
                        <rect width="44" height="44" fill={safeManifestColor} />
                      </svg>
                      <img
                        src={draftManifestIconUrl || DEFAULT_MANIFEST_SETTINGS.iconUrl}
                        alt={safeManifestName}
                        className="relative z-10 w-9 h-9 object-contain"
                      />
                    </div>
                    <div className="relative w-11 h-11 rounded-xl overflow-hidden border border-emerald-300 dark:border-emerald-700 flex items-center justify-center">
                      <svg viewBox="0 0 44 44" preserveAspectRatio="none" className="absolute inset-0 w-full h-full" aria-hidden="true">
                        <rect width="44" height="44" fill={safeManifestColor} />
                      </svg>
                      {!isEmptyOrTransparentSplashIcon(draftManifestSplashIconUrl) && (
                        <img
                          src={draftManifestSplashIconUrl}
                          alt="Splash Screen"
                          className="relative z-10 w-9 h-9 object-contain"
                        />
                      )}
                    </div>
                  </div>
                  <div className="text-xs space-y-0.5">
                    <div className="font-black text-emerald-900 dark:text-emerald-200">
                      Manifest Aktif: {safeManifestName} ({safeManifestColor})
                    </div>
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                      {!isInstalled && isInstallable
                        ? 'Prompt instalasi Chrome siap. Klik tombol "Instal Aplikasi" untuk memasang aplikasi mandiri (fullscreen tanpa address bar).'
                        : 'Hapus aplikasi lama di HP terlebih dahulu lalu muat ulang halaman ini di Chrome agar prompt "Instal Aplikasi" muncul kembali.'}
                    </p>
                  </div>
                </div>
                {!isInstalled && isInstallable ? (
                  <button
                    type="button"
                    onClick={() => void handleInstallAppClick()}
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Instal Aplikasi</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="px-4 py-2 bg-slate-800 hover:bg-black text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Muat Ulang</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </form>
      )}

      {activeSubTab === 'splash' && (
        <SplashScreenSettingsTab
          dataCabangList={dataCabangList}
          onStatusMessage={setStatusMessage}
          onSuccessToast={showSuccessToast}
        />
      )}

      {activeSubTab === 'umum' && (
        <>
      {/* SECTION 1: EDIT LOGO & NAMA USAHA */}
      <form
        onSubmit={handleSaveBranding}
        className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="font-black text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <span>Edit Logo &amp; Nama Usaha</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Unggah file logo usaha baru &amp; ubah nama usaha untuk memperbarui tampilan Login, Header, Dashboard Watermark, dan Struk cetak.
            </p>
          </div>
          <span className="text-[11px] font-bold text-orange-700 dark:text-orange-300 self-start sm:self-auto">
            Sinkron ke Semua Halaman &amp; Data
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Upload Logo Column */}
          <div className="lg:col-span-5 space-y-4">
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200">
              Logo Usaha Saat Ini (Transparan Tanpa Kotak Putih)
            </label>

            <div className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
              <div className="w-24 h-24 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 p-2 flex items-center justify-center shrink-0 overflow-hidden bg-slate-100/60 dark:bg-slate-900/50">
                <img
                  src={draftLogoUrl || DEFAULT_LOGO_URL}
                  alt={`Logo ${previewBrandName}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.2)]"
                />
              </div>

              <div className="space-y-1.5 text-xs min-w-0 flex-1">
                <div className="font-black text-slate-800 dark:text-slate-100 truncate">
                  {previewBrandName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {selectedFileName
                    ? `File dipilih: ${selectedFileName}`
                    : draftLogoUrl === DEFAULT_LOGO_URL
                    ? 'Menggunakan logo default bawaan'
                    : 'Logo kustom aktif'}
                </div>
                {draftLogoUrl !== DEFAULT_LOGO_URL && (
                  <button
                    type="button"
                    onClick={handleResetDefaultLogo}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Logo Bawaan</span>
                  </button>
                )}
              </div>
            </div>

            {/* File Picker Field */}
            <div className="space-y-2">
              <label
                htmlFor="logo-file-upload"
                className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                <span>Pilih File Gambar Logo (PNG, JPG, WebP, SVG)</span>
              </label>

              <input
                ref={fileInputRef}
                id="logo-file-upload"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleLogoFileChange}
                disabled={isProcessingLogo || isSavingBranding}
                className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-extrabold file:bg-orange-600 file:text-white hover:file:bg-orange-700 cursor-pointer bg-slate-50 dark:bg-slate-800 border-2 border-dashed border-slate-300 dark:border-slate-600 hover:border-orange-400 dark:hover:border-orange-500 rounded-2xl p-2 transition"
              />

              <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none pt-0.5">
                <input
                  type="checkbox"
                  checked={autoRemoveWhiteBg}
                  onChange={(e) => setAutoRemoveWhiteBg(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 text-orange-600 focus:ring-orange-500 w-3.5 h-3.5 cursor-pointer"
                />
                <span>Otomatis hapus background putih polos agar logo transparan</span>
              </label>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isProcessingLogo
                  ? 'Memproses dan menghapus latar belakang putih logo...'
                  : 'Gambar otomatis dioptimalkan menjadi transparan (tanpa kotak putih) untuk Login, Header, Dashboard Watermark & Struk.'}
              </p>
            </div>
          </div>

          {/* Business Name & Live Preview Column */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                  Nama Usaha <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={draftNamaUsaha}
                  onChange={(e) => setDraftNamaUsaha(e.target.value)}
                  placeholder="Contoh: TELAGA WARNA"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div>
                <label className="block font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                  Tagline / Slogan Struk (Opsional)
                </label>
                <input
                  type="text"
                  value={draftTagline}
                  onChange={(e) => setDraftTagline(e.target.value)}
                  placeholder="Contoh: Pedas Gurih Bikin Nagih"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl font-semibold text-slate-800 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
              <strong>Efek Otomatis:</strong> Apabila <strong>Nama Usaha</strong> diubah lalu disimpan, seluruh teks nama
              usaha di halaman <strong>Login</strong>, <strong>Header Atas</strong>, <strong>Struk Thermal &amp; Bluetooth</strong>,{' '}
              <strong>Tiket Dapur</strong>, <strong>Laporan</strong>, <strong>Slip Gaji</strong>, serta data cabang/katalog yang
              memuat nama usaha lama otomatis ikut berubah.
            </div>

            {/* Live Mini Preview Header + Struk */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pratinjau Tampilan Header &amp; Kop Struk
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Preview Header Bar */}
                <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <div className="brand-gradient px-3 py-2.5 text-white flex items-center gap-2">
                    <span className="w-8 h-8 flex items-center justify-center shrink-0 overflow-hidden">
                      <img
                        src={draftLogoUrl || DEFAULT_LOGO_URL}
                        alt="Preview Header"
                        className="w-full h-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)]"
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-black tracking-wide truncate">
                        MY KASIR POS {previewBrandName.toUpperCase()}
                      </div>
                      <div className="text-[9px] text-white/80 truncate">
                        {draftTagline.trim() || 'Multi-Cabang POS'}
                      </div>
                    </div>
                  </div>
                  <div className="px-3 py-2 text-[10px] text-slate-500 dark:text-slate-400">
                    Pratinjau Banner Header &amp; Login
                  </div>
                </div>

                {/* Preview Kop Struk */}
                <div className="rounded-2xl border border-slate-300 dark:border-slate-700 bg-white text-black p-3 font-mono text-center space-y-0.5">
                  <div className="w-7 h-7 mx-auto mb-1 overflow-hidden">
                    <img
                      src={draftLogoUrl || DEFAULT_LOGO_URL}
                      alt="Preview Struk"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="font-black text-xs tracking-wider uppercase truncate">
                    {previewBrandName}
                  </div>
                  {draftTagline.trim() && (
                    <div className="text-[9px] text-slate-600 italic truncate">{draftTagline.trim()}</div>
                  )}
                  <div className="text-[9px] text-slate-400 border-t border-dashed border-slate-300 pt-1 mt-1">
                    Pratinjau Header Struk Kasir
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Klik tombol simpan untuk menerapkan perubahan logo &amp; nama usaha ke seluruh perangkat secara realtime.
          </div>
          <button
            type="submit"
            disabled={isSavingBranding || isProcessingLogo}
            className="w-full sm:w-auto px-6 py-3 brand-gradient hover:opacity-95 disabled:opacity-60 text-white font-extrabold rounded-2xl shadow-lg flex items-center justify-center gap-2 cursor-pointer transition active:scale-95 text-xs"
          >
            {isSavingBranding ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Simpan Logo &amp; Nama Usaha</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* SECTION 2: TEMA TAMPILAN APLIKASI */}
      <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="font-black text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Palette className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <span>Pengaturan Tema Tampilan</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pilih Mode Terang / Gelap serta palet warna utama aplikasi sesuai kenyamanan kasir dan pengelola.
            </p>
          </div>
          <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 self-start sm:self-auto flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-sm shrink-0"
              style={{
                backgroundImage: `linear-gradient(135deg, ${activePreset.swatchHex[0]}, ${activePreset.swatchHex[1]})`,
              }}
            />
            <span>Tema Aktif: {activePreset.nama}</span>
          </div>
        </div>

        {/* Mode Tampilan Light / Dark */}
        <div className="space-y-3">
          <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            1. Mode Layar Aplikasi
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleSelectThemeMode('light')}
              className={`p-4 rounded-2xl border-2 text-left flex items-center justify-between transition cursor-pointer ${
                appSettings.modeTampilan === 'light'
                  ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/40'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                  <Sun className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-black text-xs text-slate-900 dark:text-slate-100">
                    Mode Terang (Light Mode)
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Latar cerah kontras tinggi, nyaman untuk area outlet siang hari
                  </div>
                </div>
              </div>
              {appSettings.modeTampilan === 'light' && (
                <span className="w-6 h-6 rounded-full bg-orange-600 text-white flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectThemeMode('dark')}
              className={`p-4 rounded-2xl border-2 text-left flex items-center justify-between transition cursor-pointer ${
                appSettings.modeTampilan === 'dark'
                  ? 'border-orange-500 bg-slate-800 text-white'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-sky-400 border border-slate-700 flex items-center justify-center shrink-0">
                  <Moon className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-black text-xs text-slate-900 dark:text-slate-100">
                    Mode Gelap (Dark Mode)
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Latar gelap hemat mata saat kasir operasional malam hari
                  </div>
                </div>
              </div>
              {appSettings.modeTampilan === 'dark' && (
                <span className="w-6 h-6 rounded-full bg-orange-500 text-white flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Warna Tema */}
        <div className="space-y-3">
          <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            2. Warna Aksen, Tombol &amp; Identitas Brand
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {THEME_COLOR_PRESETS.map((preset) => {
              const isSelected = appSettings.temaWarna === preset.id && !appSettings.customThemeColor;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectThemeColor(preset.id)}
                  className={`p-3.5 rounded-2xl border-2 text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                    isSelected
                      ? 'border-orange-500 bg-orange-50/60 dark:bg-slate-800 shadow-sm'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-10 h-10 rounded-xl shrink-0 shadow-inner border border-white/40"
                      style={{
                        backgroundImage: `linear-gradient(135deg, ${preset.swatchHex[0]}, ${preset.swatchHex[1]})`,
                      }}
                    />
                    <div className="min-w-0">
                      <div className="font-black text-xs text-slate-900 dark:text-slate-100 truncate">
                        {preset.nama}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {preset.deskripsi}
                      </div>
                    </div>
                  </div>
                  {isSelected && (
                    <span className="w-6 h-6 rounded-full bg-orange-600 text-white flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Warna Kustom Tombol & Aksen */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <input
                type="color"
                aria-label="Pilih warna tombol dan tema kustom"
                value={isValidHexColor(draftCustomThemeHex) ? draftCustomThemeHex : activePreset.primary}
                onChange={(e) => handleCustomThemeInputChange(e.target.value)}
                className="w-10 h-10 rounded-xl border border-slate-300 dark:border-slate-600 cursor-pointer bg-transparent p-0 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                  3. Warna Tombol &amp; Aksen Kustom (Bebas)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Pilih kode warna bebas untuk mengubah seluruh tombol utama, tab aktif, dan aksen aplikasi.
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                type="text"
                maxLength={7}
                value={draftCustomThemeHex}
                onChange={(e) => handleCustomThemeInputChange(e.target.value)}
                placeholder="#EA580C"
                className="w-24 px-2.5 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl font-mono font-bold text-xs text-slate-800 dark:text-slate-100 uppercase text-center"
              />
              {appSettings.customThemeColor && (
                <button
                  type="button"
                  disabled={isSavingCustomTheme}
                  onClick={() => handleSelectThemeColor(appSettings.temaWarna)}
                  className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs cursor-pointer transition"
                >
                  Pakai Preset
                </button>
              )}
              <button
                type="button"
                disabled={isSavingCustomTheme}
                onClick={handleSaveCustomThemeColor}
                className="px-4 py-2 brand-gradient hover:opacity-95 disabled:opacity-60 text-white font-extrabold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer transition shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingCustomTheme ? 'Menyimpan...' : 'Terapkan Warna Tombol'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2B: PENGATURAN WARNA NAVIGATOR BAR */}
      <form
        onSubmit={handleSaveNavbarSettings}
        className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="font-black text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <span>Pengaturan Warna Navigator Bar</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Sesuaikan warna banner header atas dan baris menu navigasi secara bebas atau gunakan kombinasi warna siap pakai.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-lg text-[11px] font-extrabold border self-start sm:self-auto ${
              draftNavbar.useCustom
                ? 'bg-orange-50 dark:bg-orange-950/60 border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {draftNavbar.useCustom ? 'Mode Warna Kustom' : 'Mengikuti Tema Utama'}
          </span>
        </div>

        {/* Mode Toggle */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              const themeDefaults = getDefaultNavbarColorsForTheme(appSettings.temaWarna, appSettings.modeTampilan);
              setDraftNavbar({ ...themeDefaults, useCustom: false });
              setDraftNavbarHex({
                bannerFrom: themeDefaults.bannerFrom,
                bannerTo: themeDefaults.bannerTo,
                bannerText: themeDefaults.bannerText,
                tabBarBg: themeDefaults.tabBarBg,
                tabText: themeDefaults.tabText,
                tabActiveBg: themeDefaults.tabActiveBg,
                tabActiveText: themeDefaults.tabActiveText,
              });
            }}
            className={`p-3.5 rounded-2xl border-2 text-left flex items-center justify-between transition cursor-pointer ${
              !draftNavbar.useCustom
                ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/40'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-slate-300'
            }`}
          >
            <div>
              <div className="font-black text-xs text-slate-900 dark:text-slate-100">
                Ikuti Tema Aplikasi (Otomatis)
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Warna navigator bar otomatis selaras dengan pilihan Tema &amp; Mode Layar
              </div>
            </div>
            {!draftNavbar.useCustom && (
              <span className="w-6 h-6 rounded-full bg-orange-600 text-white flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setDraftNavbar((prev) => ({
                ...prev,
                useCustom: true,
              }))
            }
            className={`p-3.5 rounded-2xl border-2 text-left flex items-center justify-between transition cursor-pointer ${
              draftNavbar.useCustom
                ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/40'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-slate-300'
            }`}
          >
            <div>
              <div className="font-black text-xs text-slate-900 dark:text-slate-100">
                Sesuaikan Warna Navigator Bar (Kustom)
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Atur gradasi banner, warna teks, latar baris tab, dan warna menu aktif sendiri
              </div>
            </div>
            {draftNavbar.useCustom && (
              <span className="w-6 h-6 rounded-full bg-orange-600 text-white flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </span>
            )}
          </button>
        </div>

        {/* Live Preview */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5" />
              <span>Pratinjau Langsung Navigator Bar</span>
            </span>
            <span className="normal-case font-medium">
              Perubahan tampil langsung di pratinjau sebelum disimpan
            </span>
          </div>
          <div
            ref={navPreviewRef}
            className="nav-header-shell rounded-2xl border overflow-hidden shadow-sm transition-colors"
          >
            <div className="nav-banner-bg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-black tracking-wide">
                <img
                  src={draftLogoUrl || DEFAULT_LOGO_URL}
                  alt="Preview Logo"
                  className="w-7 h-7 object-contain shrink-0"
                />
                <span>MY KASIR POS {previewBrandName.toUpperCase()}</span>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <span className="nav-banner-chip px-2 py-1 rounded-md font-bold">
                  Tugas: DC PUSAT
                </span>
                <span className="nav-banner-chip px-2 py-1 rounded-md font-semibold">
                  {currentUser.nama}
                </span>
              </div>
            </div>
            <div className="px-4 py-2 flex items-center gap-1.5 overflow-x-auto text-xs">
              <span className="nav-tab-active px-3 py-1.5 rounded-lg font-bold whitespace-nowrap">
                Dashboard
              </span>
              <span className="nav-tab-idle px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap">
                Pesanan
              </span>
              <span className="nav-tab-idle px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap">
                Katalog Menu
              </span>
              <span className="nav-tab-idle px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap">
                Laporan &amp; Print
              </span>
            </div>
          </div>
        </div>

        {/* Preset Pilihan Cepat */}
        <div className="space-y-2.5">
          <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            Pilihan Cepat Kombinasi Warna Navigator Bar
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {NAVBAR_COLOR_PRESETS.map((preset) => {
              const isSelected =
                draftNavbar.useCustom &&
                draftNavbar.bannerFrom === preset.colors.bannerFrom &&
                draftNavbar.bannerTo === preset.colors.bannerTo &&
                draftNavbar.tabBarBg === preset.colors.tabBarBg &&
                draftNavbar.tabActiveBg === preset.colors.tabActiveBg;

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyNavbarPreset(preset.colors)}
                  className={`p-3 rounded-2xl border-2 text-left flex items-center justify-between gap-2.5 transition cursor-pointer ${
                    isSelected
                      ? 'border-orange-500 bg-orange-50/60 dark:bg-slate-800 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <svg viewBox="0 0 40 40" className="w-9 h-9 rounded-xl shrink-0 border border-slate-200 dark:border-slate-600" aria-hidden="true">
                      <defs>
                        <linearGradient id={`nav-preset-${preset.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor={preset.colors.bannerFrom} />
                          <stop offset="100%" stopColor={preset.colors.bannerTo} />
                        </linearGradient>
                      </defs>
                      <rect width="40" height="22" fill={`url(#nav-preset-${preset.id})`} />
                      <rect y="22" width="40" height="18" fill={preset.colors.tabBarBg} />
                      <rect x="4" y="26" width="14" height="8" rx="3" fill={preset.colors.tabActiveBg} />
                    </svg>
                    <div className="min-w-0">
                      <div className="font-black text-xs text-slate-900 dark:text-slate-100 truncate">
                        {preset.nama}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {preset.deskripsi}
                      </div>
                    </div>
                  </div>
                  {isSelected && (
                    <span className="w-5 h-5 rounded-full bg-orange-600 text-white flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Color Pickers */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Subcard 1: Banner Atas Header */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                A. Warna Banner Header Atas
              </div>
              <button
                type="button"
                onClick={() => updateDraftNavbarField('bannerTo', draftNavbar.bannerFrom)}
                className="text-[10px] font-bold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                title="Buat warna banner solid tanpa gradasi"
              >
                Samakan (Warna Solid)
              </button>
            </div>

            <div className="space-y-2.5">
              {(
                [
                  { key: 'bannerFrom', label: 'Warna Kiri / Utama Banner' },
                  { key: 'bannerTo', label: 'Warna Kanan Gradasi Banner' },
                  { key: 'bannerText', label: 'Warna Teks & Ikon Banner' },
                ] as const
              ).map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="color"
                      aria-label={item.label}
                      value={draftNavbar[item.key]}
                      onChange={(e) => updateDraftNavbarField(item.key, e.target.value)}
                      className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-600 cursor-pointer bg-transparent p-0 shrink-0"
                    />
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">
                      {item.label}
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={7}
                    value={draftNavbarHex[item.key]}
                    onChange={(e) => updateDraftNavbarField(item.key, e.target.value)}
                    placeholder="#FFFFFF"
                    className="w-24 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-bold text-[11px] text-slate-800 dark:text-slate-100 uppercase text-center"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Subcard 2: Baris Menu Tab Navigasi */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="text-xs font-black text-slate-800 dark:text-slate-100">
              B. Warna Baris Menu Navigasi (Tab)
            </div>

            <div className="space-y-2.5">
              {(
                [
                  { key: 'tabBarBg', label: 'Latar Belakang Baris Tab' },
                  { key: 'tabText', label: 'Warna Teks Tab Biasa' },
                  { key: 'tabActiveBg', label: 'Latar Belakang Tab Aktif' },
                  { key: 'tabActiveText', label: 'Warna Teks Tab Aktif' },
                ] as const
              ).map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="color"
                      aria-label={item.label}
                      value={draftNavbar[item.key]}
                      onChange={(e) => updateDraftNavbarField(item.key, e.target.value)}
                      className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-600 cursor-pointer bg-transparent p-0 shrink-0"
                    />
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">
                      {item.label}
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={7}
                    value={draftNavbarHex[item.key]}
                    onChange={(e) => updateDraftNavbarField(item.key, e.target.value)}
                    placeholder="#FFFFFF"
                    className="w-24 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-bold text-[11px] text-slate-800 dark:text-slate-100 uppercase text-center"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            disabled={isSavingNavbar}
            onClick={handleResetNavbarToTheme}
            className="w-full sm:w-auto px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Ikuti Tema Aplikasi</span>
          </button>

          <button
            type="submit"
            disabled={isSavingNavbar}
            className="w-full sm:w-auto px-6 py-3 brand-gradient hover:opacity-95 disabled:opacity-60 text-white font-extrabold rounded-2xl shadow-lg flex items-center justify-center gap-2 cursor-pointer transition active:scale-95 text-xs"
          >
            {isSavingNavbar ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Simpan Warna Navigator Bar</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* SECTION 2C: PENGATURAN WARNA BORDER STATE */}
      <form
        onSubmit={handleSaveBorderSettings}
        className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="font-black text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Square className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <span>Pengaturan Warna Border State</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Sesuaikan warna garis tepi (border) untuk kondisi default kartu, input formulir, serta status aktif &amp; fokus.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-lg text-[11px] font-extrabold border self-start sm:self-auto ${
              draftBorder.useCustom
                ? 'bg-orange-50 dark:bg-orange-950/60 border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {draftBorder.useCustom ? 'Mode Border Kustom' : 'Mengikuti Tema Utama'}
          </span>
        </div>

        {/* Mode Toggle */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              const themeDefaults = getDefaultBorderColorsForTheme(
                appSettings.temaWarna,
                appSettings.modeTampilan,
                appSettings.customThemeColor
              );
              setDraftBorder({ ...themeDefaults, useCustom: false });
              setDraftBorderHex({
                defaultBorder: themeDefaults.defaultBorder,
                inputBorder: themeDefaults.inputBorder,
                activeBorder: themeDefaults.activeBorder,
              });
            }}
            className={`p-3.5 rounded-2xl border-2 text-left flex items-center justify-between transition cursor-pointer ${
              !draftBorder.useCustom
                ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/40'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-slate-300'
            }`}
          >
            <div>
              <div className="font-black text-xs text-slate-900 dark:text-slate-100">
                Ikuti Tema Aplikasi (Otomatis)
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Border default &amp; fokus otomatis mengikuti pilihan tema dan mode layar
              </div>
            </div>
            {!draftBorder.useCustom && (
              <span className="w-6 h-6 rounded-full bg-orange-600 text-white flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setDraftBorder((prev) => ({
                ...prev,
                useCustom: true,
              }))
            }
            className={`p-3.5 rounded-2xl border-2 text-left flex items-center justify-between transition cursor-pointer ${
              draftBorder.useCustom
                ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/40'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-slate-300'
            }`}
          >
            <div>
              <div className="font-black text-xs text-slate-900 dark:text-slate-100">
                Sesuaikan Warna Border State (Kustom)
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Atur warna border default kartu, input form, dan border aktif/fokus secara bebas
              </div>
            </div>
            {draftBorder.useCustom && (
              <span className="w-6 h-6 rounded-full bg-orange-600 text-white flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </span>
            )}
          </button>
        </div>

        {/* Live Preview Border State */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5" />
              <span>Pratinjau Langsung Border State</span>
            </span>
            <span className="normal-case font-medium">
              Klik kolom input di pratinjau untuk melihat efek fokus
            </span>
          </div>

          <div
            ref={borderPreviewRef}
            className="border-preview-card rounded-2xl border-2 bg-slate-50/60 dark:bg-slate-800/40 p-4 space-y-3 transition-colors"
          >
            <div className="border-preview-divider border-b pb-2.5 flex items-center justify-between text-xs">
              <span className="font-black text-slate-800 dark:text-slate-100">
                Kartu Panel (Border Default)
              </span>
              <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400">
                {draftBorder.defaultBorder}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Input Form ({draftBorder.inputBorder})
                </span>
                <input
                  type="text"
                  readOnly
                  value="Contoh Kolom Input (klik untuk cek fokus)"
                  className="border-preview-input w-full px-3 py-2 rounded-xl border-2 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-semibold outline-none transition"
                />
              </div>

              <div className="space-y-1">
                <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Status Aktif / Terpilih ({draftBorder.activeBorder})
                </span>
                <div className="border-preview-active px-3 py-2 rounded-xl border-2 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-black flex items-center justify-between">
                  <span>Pilihan Aktif</span>
                  <span className="w-5 h-5 rounded-full bg-orange-600 text-white flex items-center justify-center">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Preset Pilihan Cepat Border State */}
        <div className="space-y-2.5">
          <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            Pilihan Cepat Kombinasi Border State
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {BORDER_COLOR_PRESETS.map((preset) => {
              const isSelected =
                draftBorder.useCustom &&
                draftBorder.defaultBorder === preset.colors.defaultBorder &&
                draftBorder.inputBorder === preset.colors.inputBorder &&
                draftBorder.activeBorder === preset.colors.activeBorder;

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyBorderPreset(preset.colors)}
                  className={`p-3 rounded-2xl border-2 text-left flex items-center justify-between gap-2.5 transition cursor-pointer ${
                    isSelected
                      ? 'border-orange-500 bg-orange-50/60 dark:bg-slate-800 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <svg
                      viewBox="0 0 40 40"
                      className="w-9 h-9 rounded-xl shrink-0 bg-white dark:bg-slate-900"
                      aria-hidden="true"
                    >
                      <rect
                        x="2"
                        y="2"
                        width="36"
                        height="36"
                        rx="8"
                        fill="none"
                        stroke={preset.colors.defaultBorder}
                        strokeWidth="3"
                      />
                      <rect
                        x="7"
                        y="8"
                        width="26"
                        height="10"
                        rx="3"
                        fill="none"
                        stroke={preset.colors.inputBorder}
                        strokeWidth="2.2"
                      />
                      <rect
                        x="7"
                        y="22"
                        width="26"
                        height="10"
                        rx="3"
                        fill="none"
                        stroke={preset.colors.activeBorder}
                        strokeWidth="2.5"
                      />
                    </svg>
                    <div className="min-w-0">
                      <div className="font-black text-xs text-slate-900 dark:text-slate-100 truncate">
                        {preset.nama}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {preset.deskripsi}
                      </div>
                    </div>
                  </div>
                  {isSelected && (
                    <span className="w-5 h-5 rounded-full bg-orange-600 text-white flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Color Pickers Border State */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(
            [
              {
                key: 'defaultBorder',
                label: 'Border Default (Kartu & Panel)',
                hint: 'Garis tepi kartu, tabel, dan kotak panel',
              },
              {
                key: 'inputBorder',
                label: 'Border Input & Form',
                hint: 'Garis kolom ketik, pilihan dropdown & catatan',
              },
              {
                key: 'activeBorder',
                label: 'Border Aktif & Fokus',
                hint: 'Garis saat item dipilih atau kolom difokuskan',
              },
            ] as const
          ).map((item) => (
            <div
              key={item.key}
              className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5"
            >
              <div>
                <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                  {item.label}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">{item.hint}</div>
              </div>
              <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 p-2 rounded-xl border border-slate-200 dark:border-slate-700">
                <input
                  type="color"
                  aria-label={item.label}
                  value={draftBorder[item.key]}
                  onChange={(e) => updateDraftBorderField(item.key, e.target.value)}
                  className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-600 cursor-pointer bg-transparent p-0 shrink-0"
                />
                <input
                  type="text"
                  maxLength={7}
                  value={draftBorderHex[item.key]}
                  onChange={(e) => updateDraftBorderField(item.key, e.target.value)}
                  placeholder="#E2E8F0"
                  className="w-28 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-bold text-[11px] text-slate-800 dark:text-slate-100 uppercase text-center"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            disabled={isSavingBorder}
            onClick={handleResetBorderToTheme}
            className="w-full sm:w-auto px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Ikuti Tema Aplikasi</span>
          </button>

          <button
            type="submit"
            disabled={isSavingBorder}
            className="w-full sm:w-auto px-6 py-3 brand-gradient hover:opacity-95 disabled:opacity-60 text-white font-extrabold rounded-2xl shadow-lg flex items-center justify-center gap-2 cursor-pointer transition active:scale-95 text-xs"
          >
            {isSavingBorder ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Simpan Warna Border State</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* SECTION 3: PENGATURAN TARIF JARAK PENGIRIMAN (DELIVERY ORDER) */}
      <form
        onSubmit={handleSaveDeliveryTarif}
        className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="font-black text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Truck className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <span>Pengaturan Tarif Jarak Pengiriman (Delivery Order)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Atur tarif dasar pengiriman 1 km dan kelipatan penambahan biaya otomatis per 0,5 km untuk seluruh cabang.
            </p>
          </div>
          <span className="text-[11px] font-bold text-orange-700 dark:text-orange-300 self-start sm:self-auto bg-orange-50 dark:bg-orange-950/60 px-2.5 py-1 rounded-full border border-orange-200 dark:border-orange-800">
            Kalkulator Otomatis Kasir POS
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
          {/* Tarif Dasar 1 KM */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
            <label className="block font-extrabold text-slate-800 dark:text-slate-100">
              Tarif Dasar Pengiriman Jarak 1 KM (Rp) <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-xs">Rp</span>
              <input
                type="number"
                min="0"
                step="100"
                required
                value={draftTarifDelivery1Km}
                onChange={(e) => setDraftTarifDelivery1Km(Number(e.target.value) || 0)}
                placeholder="2500 atau 3000"
                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl font-mono text-sm font-black text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Biaya pengiriman dasar untuk jarak s/d 1 km (Contoh: <strong>Rp 2.500</strong> diubah menjadi <strong>Rp 3.000</strong>).
            </p>
          </div>

          {/* Tambahan per 0.5 KM */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
            <label className="block font-extrabold text-slate-800 dark:text-slate-100">
              Biaya Tambahan Per Setiap 0,5 KM (Rp) <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-xs">Rp</span>
              <input
                type="number"
                min="0"
                step="100"
                required
                value={draftTarifDeliveryPer500m}
                onChange={(e) => setDraftTarifDeliveryPer500m(Number(e.target.value) || 0)}
                placeholder="500"
                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl font-mono text-sm font-black text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Penambahan ongkir otomatis setiap kelipatan 0,5 km seterusnya (Contoh: <strong>+Rp 500</strong> per 500 meter).
            </p>
          </div>
        </div>

        {/* Live Simulation Preview Table */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
          <div className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 flex items-center justify-between">
            <span>Simulasi Kalkulasi Ongkir Otomatis Sesuai Tarif yang Diatur:</span>
            <span className="text-[10px] text-slate-400 font-normal">Otomatis sinkron ke menu POS Kasir</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-center text-xs tabular-nums">
            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <span className="block text-[10px] text-slate-400 font-semibold">≤ 200 meter</span>
              <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">GRATIS</span>
            </div>
            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <span className="block text-[10px] text-slate-400 font-semibold">200m - 500m</span>
              <span className="text-xs font-black text-slate-800 dark:text-slate-100">
                Rp {Math.max(0, draftTarifDelivery1Km - draftTarifDeliveryPer500m).toLocaleString('id-ID')}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-950/50 border border-orange-300 dark:border-orange-700 ring-1 ring-orange-400/40">
              <span className="block text-[10px] text-orange-700 dark:text-orange-300 font-bold">1 KM (Dasar)</span>
              <span className="text-xs font-black text-orange-600 dark:text-orange-400">
                Rp {draftTarifDelivery1Km.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <span className="block text-[10px] text-slate-400 font-semibold">1,5 KM</span>
              <span className="text-xs font-black text-slate-800 dark:text-slate-100">
                Rp {(draftTarifDelivery1Km + draftTarifDeliveryPer500m).toLocaleString('id-ID')}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <span className="block text-[10px] text-slate-400 font-semibold">2 KM</span>
              <span className="text-xs font-black text-slate-800 dark:text-slate-100">
                Rp {(draftTarifDelivery1Km + draftTarifDeliveryPer500m * 2).toLocaleString('id-ID')}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <span className="block text-[10px] text-slate-400 font-semibold">2,5 KM</span>
              <span className="text-xs font-black text-slate-800 dark:text-slate-100">
                Rp {(draftTarifDelivery1Km + draftTarifDeliveryPer500m * 3).toLocaleString('id-ID')}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <span className="block text-[10px] text-slate-400 font-semibold">3 KM</span>
              <span className="text-xs font-black text-slate-800 dark:text-slate-100">
                Rp {(draftTarifDelivery1Km + draftTarifDeliveryPer500m * 4).toLocaleString('id-ID')}
              </span>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Perubahan tarif pengiriman akan langsung tersimpan di Cloud Firestore dan otomatis diterapkan pada menu POS Kasir Delivery Order.
          </div>
          <button
            type="submit"
            disabled={isSavingDeliveryTarif}
            className="w-full sm:w-auto px-6 py-3 brand-gradient hover:opacity-95 disabled:opacity-60 text-white font-extrabold rounded-2xl shadow-lg flex items-center justify-center gap-2 cursor-pointer transition active:scale-95 text-xs"
          >
            {isSavingDeliveryTarif ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Simpan Tarif Jarak Pengiriman</span>
              </>
            )}
          </button>
        </div>

        {/* Toggle Aktif/Nonaktif & Jam Layanan Delivery Order Per Cabang */}
        {onUpdateCabang && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                <span>Aktivasi &amp; Jam Layanan Delivery Order Per Cabang</span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Contoh 08:00 s/d 17:00. Jika melewati batas jam yang ditentukan, Delivery Order otomatis dinonaktifkan.
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {dataCabangList
                .filter((b) => !b.isPusat && (b.nama || '').trim().toUpperCase() !== 'DC PUSAT')
                .map((branch) => {
                  const isEnabled = branch.deliveryEnabled !== false;
                  const savedMulai = (branch.deliveryJamMulai || '08:00').slice(0, 5);
                  const savedSelesai = (branch.deliveryJamSelesai || '17:00').slice(0, 5);
                  const draftHours = draftBranchDeliveryHours[branch.id] || {
                    mulai: savedMulai,
                    selesai: savedSelesai,
                  };
                  const hasHourChanges =
                    draftHours.mulai !== savedMulai || draftHours.selesai !== savedSelesai;
                  const availability = getDeliveryAvailabilityForBranch(branch, nowClock);

                  return (
                    <div
                      key={branch.id}
                      className="flex flex-col justify-between gap-2.5 px-3.5 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-black text-slate-800 dark:text-slate-100 truncate">
                            {branch.nama}
                          </div>
                          <div className="text-[10px] font-semibold mt-0.5 flex items-center gap-1.5">
                            <span
                              className={`inline-block w-1.5 h-1.5 rounded-full ${
                                availability.isAvailable
                                  ? 'bg-emerald-500'
                                  : availability.isManualEnabled
                                  ? 'bg-amber-500'
                                  : 'bg-slate-400'
                              }`}
                            />
                            <span
                              className={
                                availability.isAvailable
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : availability.isManualEnabled
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-slate-500 dark:text-slate-400'
                              }
                            >
                              {availability.statusLabel} ({savedMulai} - {savedSelesai} WIB)
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateCabang({ ...branch, deliveryEnabled: !isEnabled });
                            showSuccessToast(
                              `Delivery Order ${branch.nama}`,
                              `Layanan Delivery Order di ${branch.nama} berhasil ${!isEnabled ? 'diaktifkan' : 'dinonaktifkan'}.`
                            );
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer shrink-0 ${
                            isEnabled
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                              : 'bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200'
                          }`}
                          title="Toggle aktif/nonaktif manual Delivery Order cabang"
                        >
                          {isEnabled ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </div>

                      {/* Time Window Inputs per Branch */}
                      <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">
                              Jam Mulai
                            </label>
                            <input
                              type="time"
                              value={draftHours.mulai}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDraftBranchDeliveryHours((prev) => ({
                                  ...prev,
                                  [branch.id]: { ...draftHours, mulai: val },
                                }));
                              }}
                              className="w-full px-2 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-black tabular-nums text-slate-800 dark:text-slate-100"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">
                              Batas Jam
                            </label>
                            <input
                              type="time"
                              value={draftHours.selesai}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDraftBranchDeliveryHours((prev) => ({
                                  ...prev,
                                  [branch.id]: { ...draftHours, selesai: val },
                                }));
                              }}
                              className="w-full px-2 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-black tabular-nums text-slate-800 dark:text-slate-100"
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const cleanMulai = (draftHours.mulai || '08:00').slice(0, 5);
                            const cleanSelesai = (draftHours.selesai || '17:00').slice(0, 5);
                            onUpdateCabang({
                              ...branch,
                              deliveryJamMulai: cleanMulai,
                              deliveryJamSelesai: cleanSelesai,
                            });
                            showSuccessToast(
                              `Jam Delivery ${branch.nama}`,
                              `Batas layanan Delivery Order ${branch.nama} diatur menjadi ${cleanMulai} - ${cleanSelesai} WIB.`
                            );
                          }}
                          className={`w-full py-1.5 px-3 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                            hasHourChanges
                              ? 'bg-orange-600 hover:bg-orange-700 text-white shadow-xs'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <Save className="w-3 h-3" />
                          <span>{hasHourChanges ? 'Simpan Perubahan Jam' : 'Simpan Jam Delivery'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </form>


      {/* Grid: Database Status & Persistence Info */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Status Database</span>
            <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-base font-black text-slate-900 dark:text-slate-100">
            <span>Cloud Firestore Terhubung</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Terhubung &amp; sinkron realtime ke semua HP kasir &amp; admin.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Total Cabang Aktif</span>
            <Store className="w-4 h-4 text-orange-600 dark:text-orange-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-slate-100 tabular-nums">
            {dataCabangList.length}{' '}
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Cabang</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Data master cabang disimpan permanen di Firestore.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Katalog Menu {appSettings.namaUsaha}</span>
            <UtensilsCrossed className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-slate-100 tabular-nums">
            {katalogList.length}{' '}
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Item Menu</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {bahanBakuList.length} master bahan baku terdaftar di DC.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Total Transaksi</span>
            <Receipt className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-slate-100 tabular-nums">
            {transaksiList.length}{' '}
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Transaksi</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Riwayat tersimpan aman di Firestore, anti-hilang saat refresh.
          </p>
        </div>
      </div>

      {/* Persistence Policy Card */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          <span>Kebijakan Persistensi Data (Anti Timpa &amp; Anti Auto-Reset)</span>
        </h3>
        <div className={`grid grid-cols-1 ${isOwner ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-4 text-xs`}>
          <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 space-y-1.5">
            <span className="font-bold text-slate-800 dark:text-slate-100 block text-xs">1. Tidak Ada Auto-Seed</span>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Aplikasi tidak lagi memanggil auto-seeding pada{' '}
              <code className="bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded text-[11px]">useEffect</code> awal saat
              web dibuka atau di-publish.
            </p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 space-y-1.5">
            <span className="font-bold text-slate-800 dark:text-slate-100 block text-xs">2. Single Source of Truth</span>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Data yang Anda input di kasir, cabang, atau DC langsung tersimpan ke Cloud Firestore dan di-cache aman di
              browser.
            </p>
          </div>
          {isOwner && (
            <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 space-y-1.5">
              <span className="font-bold text-slate-800 dark:text-slate-100 block text-xs">3. Reset Demo Manual Saja</span>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Data demo hanya bisa dimuat jika Anda menekan tombol merah{' '}
                <span className="font-bold text-red-600 dark:text-red-400">&quot;Reset Data Demo&quot;</span> secara
                sengaja di halaman ini.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Danger Zone: Manual Demo Reset (Khusus Akun Owner) */}
      {isOwner && (
      <div className="bg-red-50/60 dark:bg-red-950/30 border-2 border-red-200 dark:border-red-900/80 rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-red-100 dark:bg-red-900/60 text-red-700 dark:text-red-300 rounded-2xl shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-black text-red-950 dark:text-red-100">
              Zona Bahaya: Reset Data Demo Manual
            </h3>
            <p className="text-xs text-red-800 dark:text-red-200/90 leading-relaxed max-w-3xl">
              Gunakan fitur ini <strong>HANYA</strong> jika Anda ingin mengembalikan seluruh database ke kondisi contoh
              awal demo {appSettings.namaUsaha} (cabang operasional, katalog menu, resep, data karyawan, dan contoh
              transaksi). Semua data transaksi dan perubahan baru yang dibuat saat ini akan ditimpa dengan data demo.
            </p>
          </div>
        </div>

        {/* Pengaturan Reset Contoh Grafik Batangan Omset Harian */}
        {onChangeContohGrafikMode && (
          <div className="bg-white/90 dark:bg-slate-900/90 border border-red-200 dark:border-red-900/70 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                <span>Contoh Grafik Batangan Omset Harian</span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                    contohGrafikMode === 'reset'
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      : contohGrafikMode === 'sample'
                      ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                      : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                  }`}
                >
                  {contohGrafikMode === 'reset'
                    ? 'Direset (0)'
                    : contohGrafikMode === 'sample'
                    ? 'Contoh Aktif'
                    : 'Otomatis'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Reset contoh grafik omset harian ke 0 (kosong), atau muat ulang contoh simulasi 7 hari agar Owner bisa mempelajarinya lagi.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onChangeContohGrafikMode('reset');
                  showSuccessToast(
                    'Contoh Grafik Direset',
                    'Grafik batangan omset harian direset ke 0 (kosong).'
                  );
                }}
                className="px-3 py-2 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Reset Contoh Grafik (0)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeContohGrafikMode('sample');
                  showSuccessToast(
                    'Contoh Grafik Dimuat',
                    'Contoh grafik batangan omset harian 7 hari aktif kembali di Dashboard & Laporan.'
                  );
                }}
                className="px-3 py-2 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer transition shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Muat Ulang Contoh Grafik</span>
              </button>
            </div>
          </div>
        )}

        <div className="pt-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-red-200 dark:border-red-900/60">
          <div className="text-[11px] text-red-700 dark:text-red-300 font-semibold space-y-0.5">
            <div>
              Keamanan: Hanya akun dengan email <strong>{OWNER_EMAIL}</strong> yang dapat mereset data demo.
            </div>
            <div className="text-slate-500 dark:text-slate-400 font-normal">
              Email aktif saat ini:{' '}
              <code className="bg-white/80 dark:bg-slate-800 px-1 py-0.5 rounded text-slate-800 dark:text-slate-200">
                {effectiveEmail || 'Tidak terdeteksi'}
              </code>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenResetModal && (
              <button
                type="button"
                onClick={() => onOpenResetModal()}
                disabled={!isOwnerEmail}
                className={`px-4 py-2.5 font-black rounded-2xl text-xs flex items-center gap-2 shadow-md transition cursor-pointer active:scale-95 ${
                  isOwnerEmail
                    ? 'bg-rose-900 hover:bg-black text-white shadow-rose-950/40 border border-rose-700'
                    : 'bg-slate-300 dark:bg-slate-800 text-slate-500 dark:text-slate-500 cursor-not-allowed shadow-none'
                }`}
                title={isOwnerEmail ? 'Pilih koleksi data trial yang ingin dihapus total' : `Terkunci: Email harus ${OWNER_EMAIL}`}
              >
                <Trash2 className="w-4 h-4 text-rose-300 stroke-[2.5]" />
                <span>RESET TOTAL - HAPUS SEMUA DATA TRIAL</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenResetModal}
              disabled={isResetting || !isOwnerEmail}
              className={`px-4 py-2.5 font-bold rounded-2xl text-xs flex items-center gap-2 border transition cursor-pointer active:scale-95 ${
                isOwnerEmail
                  ? 'bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-950/60 text-red-700 dark:text-red-300 border-red-300 dark:border-red-800 shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 cursor-not-allowed shadow-none'
              }`}
              title={`Isi ulang data contoh demo awal ${appSettings.namaUsaha}`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Muat Ulang Data Demo</span>
            </button>
          </div>
        </div>
      </div>
      )}
        </>
      )}

      {/* Modal Konfirmasi Ganda Reset Demo */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center gap-3 text-red-600 dark:text-red-400">
              <div className="p-3 bg-red-100 dark:bg-red-950/60 rounded-2xl shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-black text-base text-slate-900 dark:text-slate-100">Konfirmasi Reset Data Demo</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">Security Check: Owner Email Verification</p>
              </div>
            </div>

            {/* Email Check Banner */}
            <div
              className={`p-3 rounded-2xl border text-xs ${
                isOwnerEmail
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : 'bg-red-50 dark:bg-red-950/50 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {isOwnerEmail ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                )}
                <span>Email Otorisasi: {OWNER_EMAIL}</span>
              </div>
              <div className="mt-1 text-[11px] opacity-85">
                Status Akun:{' '}
                {isOwnerEmail ? 'Terverifikasi sebagai Owner yang sah.' : `Ditolak (Email saat ini: ${effectiveEmail || 'Kosong'})`}
              </div>
            </div>

            {modalError && (
              <div className="p-2.5 bg-red-100 dark:bg-red-950/70 border border-red-300 dark:border-red-800 text-red-900 dark:text-red-200 rounded-xl text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                <span>{modalError}</span>
              </div>
            )}

            <div className="text-xs text-slate-700 dark:text-slate-300 space-y-2 bg-slate-50 dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700">
              <p>
                Seluruh dokumen demo yang dibuat akan ditandai dengan metadata{' '}
                <code className="bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded font-mono">isDemo: true</code>.
              </p>
              <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                Sesuai Firestore Rules, hanya Owner ({OWNER_EMAIL}) yang memiliki izin menghapus data bertanda demo
                tersebut.
              </p>
              <p className="font-bold text-red-600 dark:text-red-400 pt-1">
                Ketik kata <span className="underline uppercase tracking-wider">RESET</span> di bawah untuk mengeksekusi:
              </p>
            </div>

            <input
              type="text"
              value={confirmInput}
              onChange={(e) => {
                setConfirmInput(e.target.value);
                setModalError(null);
              }}
              placeholder="Ketik RESET"
              disabled={!isOwnerEmail || isResetting}
              className="w-full px-4 py-2.5 bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-600 focus:border-red-500 rounded-xl font-mono text-center font-black tracking-widest text-slate-900 dark:text-slate-100 text-sm focus:outline-none disabled:bg-slate-100 dark:disabled:bg-slate-800"
              autoFocus
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                disabled={isResetting}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleExecuteReset}
                disabled={isResetting || !isOwnerEmail || confirmInput.trim().toUpperCase() !== 'RESET'}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-extrabold text-xs rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer"
              >
                {isResetting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Mereset Data...</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    <span>Ya, Reset Data Demo</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}


      {/* Floating Success Toast */}
      {toastNotification && (
        <div className="fixed bottom-6 right-6 z-50 max-w-md bg-slate-900 text-white p-4 rounded-2xl shadow-2xl border-2 border-emerald-500 flex items-start gap-3 animate-in slide-in-from-bottom duration-200">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-xs space-y-0.5 flex-1">
            <div className="font-extrabold text-white">{toastNotification.title}</div>
            <div className="text-slate-300">{toastNotification.message}</div>
          </div>
          <button
            type="button"
            onClick={() => setToastNotification(null)}
            className="text-slate-400 hover:text-white p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
