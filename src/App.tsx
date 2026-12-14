/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Karyawan,
  BahanBaku,
  KatalogMenu,
  MenuCategoryItem,
  StokCabangMap,
  Transaksi,
  PermintaanBarang,
  SuratJalan,
  Absensi,
  LaporanHarian,
  AllTokoState,
  ActiveTab,
  Cabang,
  SuratJalanItem,
  DataCabang,
  AuditLog,
  PengeluaranToko,
  StatusPengeluaran,
  StatusPesanan,
  TransaksiItem,
  TipePesanan,
  PengaturanOff,
  MenuCabang,
  AppSettings,
  ManifestSettings,
  SplashSettings,
  GajiKaryawanSetting,
  SetoranToko,
  ReturBahanBaku,
  OWNER_EMAIL,
  FullResetOptions,
  FullResetResult,
} from './types';
import {
  DEFAULT_APP_SETTINGS,
  normalizeAppSettings,
  applyAppTheme,
  syncDocumentBranding,
  replaceBusinessNameText,
} from './utils/theme';
import {
  DEFAULT_MANIFEST_SETTINGS,
  normalizeManifestSettings,
  syncManifestSettingsToDocument,
} from './utils/manifestSettings';
import {
  fetchEffectiveSplashViaRest,
  getInitialBootSplashBg,
  getSplashBranchIdFromUrl,
  setCachedBootSplashBg,
} from './utils/splashSettings';
import {
  STORAGE_KEYS,
  loadFromStorage,
  saveToStorage,
  getTodayStr,
  getNowShortTime,
  getNowTimeStr,
  formatRupiah,
  generateInvoiceNo,
} from './utils/storage';
import {
  resetToDemoDataInFirestore,
  executeFullResetInFirestore,
  subscribeToRealtimeFirestore,
  firestoreSaveCabang,
  firestoreDeleteCabang,
  firestoreSaveKatalog,
  firestoreDeleteKatalog,
  firestoreSaveKaryawan,
  firestoreDeleteKaryawan,
  firestoreSaveBahanBaku,
  firestoreDeleteBahanBaku,
  firestoreSaveStokCabang,
  firestoreSaveStatusToko,
  firestoreSaveTransaksi,
  firestoreSavePengeluaran,
  firestoreSaveAbsensi,
  firestoreDeleteAbsensi,
  firestoreSaveSuratJalan,
  firestoreSavePermintaan,
  firestoreSaveLaporanHarian,
  firestoreSaveAuditLog,
  firestoreSavePengaturanOff,
  firestoreSaveMenuCabang,
  firestoreSaveMenuCabangBatch,
  firestoreSavePengaturanGajiBatch,
  firestoreSaveAppSettings,
  firestoreSaveManifestSettings,
  firestoreSaveSetoranToko,
  firestoreClearSetoranTokoPhoto,
  firestoreSaveReturBahan,
  subscribeToSplashSettings,
} from './services/firestoreSync';
import { testConnection } from './firebase';

// Components
import { Navbar } from './components/Navbar';
import { LoginModal } from './components/LoginModal';
import { SplashScreenOverlay } from './components/SplashScreenOverlay';
import { DashboardView } from './components/DashboardView';
import { PosView } from './components/PosView';
import { BahanBakuView } from './components/BahanBakuView';
import { KatalogMenuView } from './components/KatalogMenuView';
import { StokCabangView } from './components/StokCabangView';
import { SuratJalanDcView } from './components/SuratJalanDcView';
import { TerimaBarangView } from './components/TerimaBarangView';
import { AbsensiView } from './components/AbsensiView';
import { BukaTutupTokoView } from './components/BukaTutupTokoView';
import { PengeluaranView } from './components/PengeluaranView';
import { KaryawanView } from './components/KaryawanView';
import { DataOwnerView } from './components/DataOwnerView';
import { PengirimanDriverView } from './components/PengirimanDriverView';
import { DataCabangView } from './components/DataCabangView';
import { LaporanView } from './components/LaporanView';
import { PesananView, normalizeStatusPesanan, getStatusRank } from './components/PesananView';
import { PengaturanView } from './components/PengaturanView';
import { SetoranTokoView } from './components/SetoranTokoView';
import { ReturBahanView } from './components/ReturBahanView';
import { PrintModal, PrintDocumentType } from './components/PrintModal';
import { ResetTotalModal } from './components/ResetTotalModal';
import { ContohGrafikMode } from './components/GrafikOmsetHarianCard';
import { RotateCcw, AlertTriangle, LogOut, CheckCircle, X } from 'lucide-react';
import { getBranchName, getBranchId, getTokoStateForBranch } from './utils/branchHelper';

const isOwnerRole = (jabatan?: string) => (jabatan || '').trim().toLowerCase() === 'owner';
const isAdminDcRole = (jabatan?: string) => {
  const j = (jabatan || '').trim().toLowerCase();
  return j === 'admin dc pusat' || j === 'admin';
};
const isPusatBranch = (cabang?: string) => (cabang || '').trim().toUpperCase() === 'DC PUSAT';

const normalizeOwnerRecord = (k: Karyawan): Karyawan => {
  if (!isOwnerRole(k.jabatan)) return k;
  const legacy = ['Haji Hendra (Owner)', 'Rizal (Owner)', ''];
  const nama = legacy.includes((k.nama || '').trim()) ? 'Rizal Maulana' : k.nama;
  return {
    ...k,
    nama,
    username: k.username || 'rizal',
    password: k.password || '990002',
  };
};

export default function App() {
  // Requirement 2: "Saat buka link, redirect WAJIB ke /login dulu. Jangan langsung dashboard. Semua route harus cek login."
  // Initialize currentUser as null on fresh app load
  const [currentUser, setCurrentUser] = useState<Karyawan | null>(null);

  // Active Navigation Tab
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');

  // Master Data Cabang (Load from storage cache, fallback to empty array if none)
  const [dataCabangList, setDataCabangList] = useState<DataCabang[]>(() =>
    loadFromStorage<DataCabang[]>(STORAGE_KEYS.CABANG, [])
  );

  // Master & Operational Datasets: persistent from Firestore (cached in storage)
  const [karyawanList, setKaryawanList] = useState<Karyawan[]>(() => {
    const loaded = loadFromStorage<Karyawan[]>(STORAGE_KEYS.KARYAWAN, []);
    return loaded.map((k) => normalizeOwnerRecord(k));
  });

  const [bahanBakuList, setBahanBakuList] = useState<BahanBaku[]>(() =>
    loadFromStorage<BahanBaku[]>(STORAGE_KEYS.BAHAN_BAKU, [])
  );

  const [katalogList, setKatalogList] = useState<KatalogMenu[]>(() =>
    loadFromStorage<KatalogMenu[]>(STORAGE_KEYS.KATALOG, [])
  );

  const [stokCabang, setStokCabang] = useState<StokCabangMap>(() =>
    loadFromStorage<StokCabangMap>(STORAGE_KEYS.STOK_CABANG, {})
  );

  const [transaksiList, setTransaksiList] = useState<Transaksi[]>(() =>
    loadFromStorage<Transaksi[]>(STORAGE_KEYS.TRANSAKSI, [])
  );

  const [permintaanList, setPermintaanList] = useState<PermintaanBarang[]>(() =>
    loadFromStorage<PermintaanBarang[]>(STORAGE_KEYS.PERMINTAAN_BARANG, [])
  );

  const [suratJalanList, setSuratJalanList] = useState<SuratJalan[]>(() =>
    loadFromStorage<SuratJalan[]>(STORAGE_KEYS.SURAT_JALAN, [])
  );

  const [absensiList, setAbsensiList] = useState<Absensi[]>(() =>
    loadFromStorage<Absensi[]>(STORAGE_KEYS.ABSENSI, [])
  );

  const [laporanHarianList, setLaporanHarianList] = useState<LaporanHarian[]>(() =>
    loadFromStorage<LaporanHarian[]>(STORAGE_KEYS.LAPORAN_HARIAN, [])
  );

  const [tokoState, setTokoState] = useState<AllTokoState>(() =>
    loadFromStorage<AllTokoState>(STORAGE_KEYS.TOKO_STATE, {})
  );

  // Requirement 3: Permanent Audit Log (Anti-fraud, append-only, LocalStorage)
  const [auditLogList, setAuditLogList] = useState<AuditLog[]>(() =>
    loadFromStorage<AuditLog[]>(STORAGE_KEYS.AUDIT_LOG, [])
  );

  // Requirement 2: Used Nota Hashes (Anti-Fraud: reject duplicate receipt photos)
  const [usedNotaHashes, setUsedNotaHashes] = useState<string[]>(() =>
    loadFromStorage<string[]>(STORAGE_KEYS.USED_NOTA_HASHES, [])
  );

  // Requirement 2 & 5: Pengeluaran Toko & 1-Click ACC Owner
  const [pengeluaranList, setPengeluaranList] = useState<PengeluaranToko[]>(() =>
    loadFromStorage<PengeluaranToko[]>(STORAGE_KEYS.PENGELUARAN, [])
  );

  // Fitur Jadwal OFF & Pengaturan Kuota OFF per Cabang
  const [pengaturanOffList, setPengaturanOffList] = useState<PengaturanOff[]>(() =>
    loadFromStorage<PengaturanOff[]>(STORAGE_KEYS.PENGATURAN_OFF, [])
  );

  // Fitur Filter Katalog Menu Per Cabang (menu_cabang)
  const [menuCabangList, setMenuCabangList] = useState<MenuCabang[]>(() =>
    loadFromStorage<MenuCabang[]>(STORAGE_KEYS.MENU_CABANG, [])
  );

  // Pengaturan Gaji Harian per Karyawan
  const [gajiSettings, setGajiSettings] = useState<Record<string, GajiKaryawanSetting>>(() =>
    loadFromStorage<Record<string, GajiKaryawanSetting>>(STORAGE_KEYS.PENGATURAN_GAJI, {})
  );

  // Setoran Toko dari Cabang via Driver ke DC Pusat
  const [setoranTokoList, setSetoranTokoList] = useState<SetoranToko[]>(() =>
    loadFromStorage<SetoranToko[]>(STORAGE_KEYS.SETORAN_TOKO, [])
  );
  // Retur Bahan Baku (khusus bahan baku tidak layak pakai / jual)
  const [returBahanList, setReturBahanList] = useState<ReturBahanBaku[]>(() =>
    loadFromStorage<ReturBahanBaku[]>(STORAGE_KEYS.RETUR_BAHAN, [])
  );
  const setoranTokoRef = useRef(setoranTokoList);
  useEffect(() => {
    setoranTokoRef.current = setoranTokoList;
  }, [setoranTokoList]);
  const autoClearedSetoranPhotoIdsRef = useRef<Set<string>>(new Set());

  const gajiSettingsRef = useRef(gajiSettings);
  useEffect(() => {
    gajiSettingsRef.current = gajiSettings;
  }, [gajiSettings]);

  const stokCabangRef = useRef(stokCabang);
  useEffect(() => {
    stokCabangRef.current = stokCabang;
  }, [stokCabang]);

  // Pengaturan Identitas Usaha (Logo, Nama Usaha) & Tema
  const [appSettings, setAppSettings] = useState<AppSettings>(() =>
    normalizeAppSettings(
      loadFromStorage<AppSettings>(STORAGE_KEYS.APP_SETTINGS, DEFAULT_APP_SETTINGS)
    )
  );

  // Pengaturan Manifest Aplikasi PWA (Firebase: settings/manifest)
  const [manifestSettings, setManifestSettings] = useState<ManifestSettings>(() =>
    normalizeManifestSettings(
      loadFromStorage<ManifestSettings>(STORAGE_KEYS.MANIFEST_SETTINGS, DEFAULT_MANIFEST_SETTINGS)
    )
  );

  // Pengaturan Splash Screen (Firebase ONLY: settings/splash atau settings/{branch_id}/splash)
  const [urlSplashBranchId] = useState<string | null>(() => getSplashBranchIdFromUrl());
  const [splashData, setSplashData] = useState<SplashSettings | null>(null);
  const [isSplashLoading, setIsSplashLoading] = useState<boolean>(true);
  const [showBootSplash, setShowBootSplash] = useState<boolean>(true);

  // Print Modal State
  const [printModalState, setPrintModalState] = useState<{
    isOpen: boolean;
    type: PrintDocumentType | null;
    data: any;
  }>({
    isOpen: false,
    type: null,
    data: null,
  });

  // Logout Confirm Modal
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Footer Reset Demo Modal (Replaces browser confirm)
  const [showFooterResetModal, setShowFooterResetModal] = useState(false);
  const [isResettingFooter, setIsResettingFooter] = useState(false);
  const [footerResetMsg, setFooterResetMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Full Reset Modal State (Owner Total Reset)
  const [showFullResetModal, setShowFullResetModal] = useState(false);
  const [resetToastMessage, setResetToastMessage] = useState<string | null>(null);
  const [contohGrafikMode, setContohGrafikMode] = useState<ContohGrafikMode>(() => {
    const saved = loadFromStorage<string>(STORAGE_KEYS.CONTOH_GRAFIK_OMSET, 'auto');
    return saved === 'sample' || saved === 'reset' ? saved : 'auto';
  });
  const handleChangeContohGrafikMode = (mode: ContohGrafikMode) => {
    setContohGrafikMode(mode);
    saveToStorage(STORAGE_KEYS.CONTOH_GRAFIK_OMSET, mode);
  };
  const [appToast, setAppToast] = useState<{ type: 'error' | 'success' | 'info'; message: string } | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);
  const lastSyncThrottleRef = useRef<number>(0);

  const markFirestoreSynced = () => {
    const now = Date.now();
    if (now - lastSyncThrottleRef.current >= 1000) {
      lastSyncThrottleRef.current = now;
      setLastSyncAt(new Date(now));
    }
  };

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setLastSyncAt(new Date());
      lastSyncThrottleRef.current = Date.now();
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const showAppToast = (type: 'error' | 'success' | 'info', message: string) => {
    setAppToast({ type, message });
    setTimeout(() => {
      setAppToast((prev) => (prev?.message === message ? null : prev));
    }, 5000);
  };

  // Sync route in browser address bar & enforce login check on every route
  useEffect(() => {
    try {
      const searchSuffix = window.location.search || '';
      if (!currentUser) {
        window.history.replaceState(null, '', `/login${searchSuffix}`);
      } else {
        window.history.replaceState(null, '', `/${activeTab}${searchSuffix}`);
      }
    } catch {
      // Safe fallback
    }
  }, [currentUser, activeTab]);

  // Apply App Theme (CSS vars + light/dark mode) & In-App Document Branding (independen dari Setting Manifest)
  useEffect(() => {
    applyAppTheme(appSettings);
    syncDocumentBranding(appSettings);
  }, [appSettings]);

  // Sinkronkan tag <link rel="manifest"> & meta install ke Setting Manifest & branch aktif tanpa mengubah header dalam app
  useEffect(() => {
    const isShowingBootSplash = Boolean(showBootSplash && !currentUser);
    if (!isShowingBootSplash && typeof document !== 'undefined') {
      document.documentElement.classList.remove('boot-splashing');
      document.documentElement.style.removeProperty('--boot-splash-bg');
    }
    syncManifestSettingsToDocument(manifestSettings, urlSplashBranchId, isShowingBootSplash);
  }, [manifestSettings, urlSplashBranchId, showBootSplash, currentUser]);

  // Baca Splash Screen langsung dari Firebase Firestore (REST cepat saat boot + realtime onSnapshot)
  useEffect(() => {
    let cancelled = false;

    const safetyTimer = window.setTimeout(() => {
      if (!cancelled) {
        setIsSplashLoading(false);
      }
    }, 2000);

    // Fetch cepat via Firestore REST (~150ms) agar logo & teks tampil instan tanpa menunggu antrian long-polling SDK
    void fetchEffectiveSplashViaRest(urlSplashBranchId, 1500).then((restSplash) => {
      if (cancelled || !restSplash) return;
      setCachedBootSplashBg(urlSplashBranchId, restSplash.warnaBackgroundLoading);
      setSplashData((prev) => prev || restSplash);
      setIsSplashLoading(false);
    });

    const unsubscribeSplash = subscribeToSplashSettings(urlSplashBranchId, ({
      effectiveSplash,
      loading,
    }) => {
      if (cancelled) return;
      if (effectiveSplash || !loading) {
        setCachedBootSplashBg(urlSplashBranchId, effectiveSplash?.warnaBackgroundLoading ?? null);
        setSplashData(effectiveSplash);
      }
      if (!loading) {
        window.clearTimeout(safetyTimer);
        setIsSplashLoading(false);
      }
    });

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
      unsubscribeSplash();
    };
  }, [urlSplashBranchId]);

  // Realtime Firestore synchronization for all data (AUTO-SEED PERMANENTLY DISABLED)
  useEffect(() => {
    void testConnection();
    // Listen to real-time changes directly from Firestore
    const unsubscribe = subscribeToRealtimeFirestore({
      onCabang: (list) => {
        setDataCabangList(list);
        saveToStorage(STORAGE_KEYS.CABANG, list);
        markFirestoreSynced();
      },
      onKatalog: (list) => {
        setKatalogList(list);
        saveToStorage(STORAGE_KEYS.KATALOG, list);
        markFirestoreSynced();
      },
      onKaryawan: (list) => {
        const formatted = list.map((k) => normalizeOwnerRecord(k));
        setKaryawanList(formatted);
        saveToStorage(STORAGE_KEYS.KARYAWAN, formatted);
        markFirestoreSynced();
      },
      onBahanBaku: (list) => {
        setBahanBakuList(list);
        saveToStorage(STORAGE_KEYS.BAHAN_BAKU, list);
        markFirestoreSynced();
      },
      onStokCabang: (map) => {
        setStokCabang(map);
        saveToStorage(STORAGE_KEYS.STOK_CABANG, map);
        markFirestoreSynced();
      },
      onStatusToko: (state) => {
        setTokoState(state);
        saveToStorage(STORAGE_KEYS.TOKO_STATE, state);
        markFirestoreSynced();
      },
      onTransaksi: (list) => {
        setTransaksiList((prev) => {
          const prevMap = new Map(prev.map((t) => [t.id, t]));
          const merged = list.map((incoming) => {
            const existing = prevMap.get(incoming.id);
            if (!existing) return incoming;
            const incRank = getStatusRank(incoming.statusPesanan);
            const existRank = getStatusRank(existing.statusPesanan);
            // Status hanya boleh maju, tidak boleh mundur
            const isSpecialStatus =
              incoming.status === 'Retur' ||
              incoming.statusPesanan === 'DIVOID' ||
              incoming.statusPesanan === 'DIBATALKAN';
            if (!isSpecialStatus && existRank > incRank) {
              return { ...incoming, statusPesanan: existing.statusPesanan };
            }
            return incoming;
          });
          saveToStorage(STORAGE_KEYS.TRANSAKSI, merged);
          return merged;
        });
        markFirestoreSynced();
      },
      onPengeluaran: (list) => {
        setPengeluaranList(list);
        saveToStorage(STORAGE_KEYS.PENGELUARAN, list);
        markFirestoreSynced();
      },
      onAbsensi: (list) => {
        setAbsensiList(list);
        saveToStorage(STORAGE_KEYS.ABSENSI, list);
        markFirestoreSynced();
      },
      onPengaturanOff: (list) => {
        setPengaturanOffList(list);
        saveToStorage(STORAGE_KEYS.PENGATURAN_OFF, list);
        markFirestoreSynced();
      },
      onPengaturanGaji: (map) => {
        setGajiSettings(map);
        saveToStorage(STORAGE_KEYS.PENGATURAN_GAJI, map);
        markFirestoreSynced();
      },
      onMenuCabang: (list) => {
        setMenuCabangList(list);
        saveToStorage(STORAGE_KEYS.MENU_CABANG, list);
        markFirestoreSynced();
      },
      onAppSettings: (settings) => {
        const normalized = normalizeAppSettings(settings);
        setAppSettings(normalized);
        saveToStorage(STORAGE_KEYS.APP_SETTINGS, normalized);
        markFirestoreSynced();
      },
      onManifestSettings: (settings) => {
        const normalized = normalizeManifestSettings(settings);
        setManifestSettings(normalized);
        saveToStorage(STORAGE_KEYS.MANIFEST_SETTINGS, normalized);
        markFirestoreSynced();
      },
      onSuratJalan: (list) => {
        setSuratJalanList(list);
        saveToStorage(STORAGE_KEYS.SURAT_JALAN, list);
        markFirestoreSynced();
      },
      onPermintaan: (list) => {
        setPermintaanList(list);
        saveToStorage(STORAGE_KEYS.PERMINTAAN_BARANG, list);
        markFirestoreSynced();
      },
      onLaporanHarian: (list) => {
        setLaporanHarianList(list);
        saveToStorage(STORAGE_KEYS.LAPORAN_HARIAN, list);
        markFirestoreSynced();
      },
      onAuditLog: (list) => {
        setAuditLogList(list);
        saveToStorage(STORAGE_KEYS.AUDIT_LOG, list);
        markFirestoreSynced();
      },
      onSetoranToko: (list) => {
        setSetoranTokoList(list);
        saveToStorage(STORAGE_KEYS.SETORAN_TOKO, list);
        markFirestoreSynced();
      },
      onReturBahan: (list) => {
        setReturBahanList(list);
        saveToStorage(STORAGE_KEYS.RETUR_BAHAN, list);
        markFirestoreSynced();
      },
    });

    return () => unsubscribe();
  }, []);

  // Transaksi local cache & anti-fraud hashes
  useEffect(() => {
    saveToStorage(STORAGE_KEYS.TRANSAKSI, transaksiList);
  }, [transaksiList]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.USED_NOTA_HASHES, usedNotaHashes);
  }, [usedNotaHashes]);

  // Auto-hapus foto bukti Setoran Toko 1x24 jam setelah laporan selesai (status SUDAH SETOR)
  // HANYA foto yang dihapus di Firebase; seluruh data laporan tetap dipertahankan
  useEffect(() => {
    const RETENTION_MS = 24 * 60 * 60 * 1000;

    const getUploadedTimestampMs = (item: SetoranToko): number | null => {
      if (item.fotoUploadedAt) {
        const ms = Date.parse(item.fotoUploadedAt);
        if (!Number.isNaN(ms)) return ms;
      }
      if (item.updatedAt) {
        const ms = Date.parse(item.updatedAt);
        if (!Number.isNaN(ms)) return ms;
      }
      if (item.tanggalSetor) {
        const hhmm = item.jamSetor && item.jamSetor.includes(':') ? item.jamSetor : '00:00';
        const safeTime = hhmm.length === 5 ? `${hhmm}:00` : hhmm;
        const ms = Date.parse(`${item.tanggalSetor}T${safeTime}`);
        if (!Number.isNaN(ms)) return ms;
      }
      return null;
    };

    const runAutoDeleteExpiredPhotos = () => {
      const list = setoranTokoRef.current;
      if (!list || list.length === 0) return;

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const expiredIds: string[] = [];

      for (const item of list) {
        if (item.status !== 'SUDAH SETOR') continue;
        if (!item.fotoBuktiUrl || item.fotoBuktiUrl.trim() === '') continue;
        if (autoClearedSetoranPhotoIdsRef.current.has(item.id)) continue;

        const uploadedMs = getUploadedTimestampMs(item);
        if (uploadedMs !== null && nowMs - uploadedMs >= RETENTION_MS) {
          expiredIds.push(item.id);
        }
      }

      if (expiredIds.length === 0) return;

      expiredIds.forEach((id) => {
        autoClearedSetoranPhotoIdsRef.current.add(id);
        void firestoreClearSetoranTokoPhoto(id, nowIso);
      });

      const expiredSet = new Set(expiredIds);
      setSetoranTokoList((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          if (!expiredSet.has(item.id)) return item;
          changed = true;
          const rest = { ...item };
          delete rest.fotoBuktiUrl;
          return {
            ...rest,
            fotoDihapusOtomatis: true,
            fotoDihapusPada: nowIso,
            updatedAt: nowIso,
          };
        });
        if (changed) {
          saveToStorage(STORAGE_KEYS.SETORAN_TOKO, next);
          return next;
        }
        return prev;
      });
    };

    runAutoDeleteExpiredPhotos();
    const timer = window.setInterval(runAutoDeleteExpiredPhotos, 60_000);
    return () => window.clearInterval(timer);
  }, [setoranTokoList]);

  // Keep logged-in currentUser synchronized with latest Karyawan schedule/profile changes
  useEffect(() => {
    if (!currentUser) return;
    const latest = karyawanList.find((k) => k.id === currentUser.id);
    if (!latest) return;
    const roleNorm = (latest.jabatan || '').trim().toLowerCase();
    const effectiveCabang = (
      (roleNorm === 'owner' || roleNorm === 'supervisor area') && !isPusatBranch(currentUser.cabang)
        ? currentUser.cabang
        : latest.cabang
    ) as Cabang;
    if (
      latest.jamMasukJadwal !== currentUser.jamMasukJadwal ||
      latest.jamPulangJadwal !== currentUser.jamPulangJadwal ||
      latest.nama !== currentUser.nama ||
      latest.jabatan !== currentUser.jabatan ||
      effectiveCabang !== currentUser.cabang ||
      latest.cabang_id !== currentUser.cabang_id ||
      latest.branchId !== currentUser.branchId ||
      latest.status !== currentUser.status ||
      latest.hp !== currentUser.hp
    ) {
      setCurrentUser({
        ...latest,
        cabang: effectiveCabang,
      });
    }
  }, [karyawanList, currentUser]);

  // Auth Handlers
  const handleLoginSuccess = (user: Karyawan, selectedCabang: string) => {
    const normalizedUser = normalizeOwnerRecord(user);
    const roleNorm = (normalizedUser.jabatan || '').trim().toLowerCase();
    // If Owner or Supervisor Area chooses a specific branch at login, set duty to that branch
    const effectiveCabang = (
      (roleNorm === 'owner' || roleNorm === 'supervisor area') && !isPusatBranch(selectedCabang)
        ? selectedCabang
        : normalizedUser.cabang
    ) as Cabang;

    const loggedInUser: Karyawan = {
      ...normalizedUser,
      cabang: effectiveCabang,
    };

    setCurrentUser(loggedInUser);

    if (roleNorm === 'kitchen' || roleNorm === 'crew store') {
      setActiveTab('pesanan');
    } else if (roleNorm === 'driver') {
      setActiveTab('pengirimanDriver');
    } else if (isPusatBranch(effectiveCabang) || roleNorm === 'owner') {
      setActiveTab('dashboard');
    } else {
      setActiveTab('pos');
    }
  };

  const handleLogout = () => {
    setShowLogoutConfirm(true);
  };

  const confirmLogout = () => {
    setCurrentUser(null);
    setShowLogoutConfirm(false);
    setActiveTab('dashboard');
    try {
      window.history.replaceState(null, '', '/login');
    } catch {}
  };

  // Restock DC Handler (Kulakan)
  const handleRestockDc = (bahanId: string, qtyTambah: number) => {
    const target = bahanBakuList.find((b) => b.id === bahanId);
    if (!target) return;
    const updated = { ...target, stokDC: target.stokDC + qtyTambah };
    setBahanBakuList((prev) =>
      prev.map((b) => (b.id === bahanId ? updated : b))
    );
    firestoreSaveBahanBaku(updated);
  };

  // Surat Jalan Creation Handler (Kurangi stok DC secara lokal dan ke Firestore)
  const handleAddSuratJalan = (newSj: SuratJalan) => {
    const deductMap = new Map<string, number>();
    (newSj.items || []).forEach((it) => {
      deductMap.set(it.bahanId, (deductMap.get(it.bahanId) || 0) + it.qtyKirim);
    });
    const updatedBahanList: BahanBaku[] = [];
    const nextBahanState = bahanBakuList.map((b) => {
      const deduct = deductMap.get(b.id) || 0;
      if (deduct > 0) {
        const updatedB = { ...b, stokDC: Math.max(0, b.stokDC - deduct) };
        updatedBahanList.push(updatedB);
        return updatedB;
      }
      return b;
    });
    if (updatedBahanList.length > 0) {
      setBahanBakuList(nextBahanState);
      updatedBahanList.forEach((ub) => firestoreSaveBahanBaku(ub));
    }
    setSuratJalanList((prev) => [...prev, newSj]);
    firestoreSaveSuratJalan(newSj);
  };

  // Update Permintaan Status Handler
  const handleUpdatePermintaanStatus = (
    permintaanId: string,
    status: PermintaanBarang['status'],
    sjId?: string
  ) => {
    const target = permintaanList.find((p) => p.id === permintaanId);
    if (target) {
      const updated = {
        ...target,
        status,
        suratJalanId: sjId || target.suratJalanId,
      };
      setPermintaanList((prev) =>
        prev.map((p) => (p.id === permintaanId ? updated : p))
      );
      firestoreSavePermintaan(updated);
    }
  };

  // Auto-create / sync SetoranToko entry when Driver / Cabang confirms receipt
  const createOrSyncSetoranFromSuratJalan = (sj: SuratJalan, nominalOverride?: number, tanggalTerima?: string, jamTerima?: string) => {
    const setoranId = `setoran-${sj.id}`;
    const resolvedCabang = getBranchName(sj.cabangTujuan, dataCabangList) || sj.cabangTujuan;
    const matchedBranch = dataCabangList.find(
      (b) => b.nama === resolvedCabang || b.id === sj.cabangTujuan || b.branchId === sj.cabangTujuan
    );
    const nominalSetoran =
      nominalOverride !== undefined ? Number(nominalOverride) || 0 : Number(sj.setoran) || 0;

    setSetoranTokoList((prev) => {
      const existing = prev.find((s) => s.id === setoranId || s.suratJalanId === sj.id);
      if (existing) {
        if (existing.status === 'SUDAH SETOR') return prev;
        const updatedExisting: SetoranToko = {
          ...existing,
          nominalSetoran: nominalOverride !== undefined ? nominalSetoran : existing.nominalSetoran,
          updatedAt: new Date().toISOString(),
        };
        const next = prev.map((s) => (s.id === existing.id ? updatedExisting : s));
        saveToStorage(STORAGE_KEYS.SETORAN_TOKO, next);
        firestoreSaveSetoranToko(updatedExisting);
        return next;
      }

      const newEntry: SetoranToko = {
        id: setoranId,
        suratJalanId: sj.id,
        noSuratJalan: sj.noSuratJalan,
        tanggal: tanggalTerima || sj.tanggalTerima || getTodayStr(),
        jam: jamTerima || sj.jamTerima || getNowShortTime(),
        cabang: resolvedCabang,
        cabangId: matchedBranch?.branchId || matchedBranch?.id,
        driverNama: sj.driver || 'Driver',
        nominalSetoran,
        status: 'BELUM SETOR',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const next = [newEntry, ...prev];
      saveToStorage(STORAGE_KEYS.SETORAN_TOKO, next);
      firestoreSaveSetoranToko(newEntry);
      return next;
    });
  };

  // Confirm Penerimaan Barang di Cabang
  const handleConfirmTerimaSuratJalan = (
    sjId: string,
    penerimaNama: string,
    verifiedItems: SuratJalanItem[],
    catatan?: string
  ) => {
    const target = suratJalanList.find((s) => s.id === sjId);
    if (target) {
      const today = getTodayStr();
      const timeNow = getNowShortTime();
      const updated = {
        ...target,
        status: 'Selesai' as const,
        tanggalTerima: today,
        jamTerima: timeNow,
        penerimaNama,
        items: verifiedItems,
        catatanPenerima: catatan,
      };
      setSuratJalanList((prev) =>
        prev.map((s) => (s.id === sjId ? updated : s))
      );
      firestoreSaveSuratJalan(updated);
      createOrSyncSetoranFromSuratJalan(updated, undefined, today, timeNow);

      if (target.permintaanId) {
        handleUpdatePermintaanStatus(target.permintaanId, 'Selesai');
      }
    }
  };

  // Driver Delivery Status Update Handler
  const handleUpdateSuratJalanStatus = (
    sjId: string,
    status: 'Dikirim' | 'Terkirim' | 'Diterima' | 'Selesai',
    meta?: {
      penerimaNama?: string;
      tanggalTerima?: string;
      jamTerima?: string;
      catatanPenerima?: string;
      nominalSetoran?: number;
    }
  ) => {
    const target = suratJalanList.find((s) => s.id === sjId);
    if (target) {
      const updated = {
        ...target,
        status,
        setoran: meta?.nominalSetoran !== undefined ? meta.nominalSetoran : target.setoran,
        penerimaNama: meta?.penerimaNama || target.penerimaNama,
        tanggalTerima: meta?.tanggalTerima || target.tanggalTerima,
        jamTerima: meta?.jamTerima || target.jamTerima,
        catatanPenerima: meta?.catatanPenerima || target.catatanPenerima,
      };
      setSuratJalanList((prev) =>
        prev.map((s) => (s.id === sjId ? updated : s))
      );
      firestoreSaveSuratJalan(updated);

      if (status === 'Diterima' || status === 'Selesai') {
        createOrSyncSetoranFromSuratJalan(
          updated,
          meta?.nominalSetoran,
          meta?.tanggalTerima,
          meta?.jamTerima
        );
        if (target.permintaanId) {
          handleUpdatePermintaanStatus(target.permintaanId, 'Selesai');
        }
      }
    }
  };

  // Admin DC Pusat Konfirmasi Terima Uang Setoran Toko
  const handleConfirmSetoranToko = (payload: {
    setoranId: string;
    nominalDiterima: number;
    selisih: number;
    fotoBuktiUrl: string;
    catatanKonfirmasi?: string;
    tanggalSetor: string;
    jamSetor: string;
  }) => {
    const target = setoranTokoList.find((s) => s.id === payload.setoranId);
    if (!target) return;

    const diterimaOleh = currentUser
      ? `${currentUser.nama} (${currentUser.jabatan})`
      : 'Admin DC Pusat';

    const nowIso = new Date().toISOString();
    autoClearedSetoranPhotoIdsRef.current.delete(payload.setoranId);

    const updated: SetoranToko = {
      ...target,
      status: 'SUDAH SETOR',
      nominalDiterima: payload.nominalDiterima,
      selisih: payload.selisih,
      fotoBuktiUrl: payload.fotoBuktiUrl,
      fotoUploadedAt: nowIso,
      fotoDihapusOtomatis: false,
      fotoDihapusPada: undefined,
      catatanKonfirmasi: payload.catatanKonfirmasi,
      diterimaOleh,
      tanggalSetor: payload.tanggalSetor,
      jamSetor: payload.jamSetor,
      updatedAt: nowIso,
    };

    setSetoranTokoList((prev) => {
      const next = prev.map((s) => (s.id === payload.setoranId ? updated : s));
      saveToStorage(STORAGE_KEYS.SETORAN_TOKO, next);
      return next;
    });
    firestoreSaveSetoranToko(updated);

    if (currentUser) {
      handleAddAuditLog({
        siapa: diterimaOleh,
        cabang: target.cabang,
        aksi: 'Konfirmasi Setoran Toko',
        nominal: payload.nominalDiterima,
        keterangan: `Terima setoran ${target.noSuratJalan} dari driver ${target.driverNama} (${target.cabang}): Nominal Setoran ${formatRupiah(target.nominalSetoran)}, Diterima ${formatRupiah(payload.nominalDiterima)}${
          payload.selisih !== 0
            ? `, Selisih ${payload.selisih > 0 ? '+' : ''}${formatRupiah(payload.selisih)}`
            : ''
        }`,
      });
    }
  };

  // Owner Update Handler (NIB and profile)
  const handleUpdateOwner = async (updatedOwner: Karyawan) => {
    const updatedList = karyawanList.map((k) => (k.id === updatedOwner.id ? updatedOwner : k));
    setKaryawanList(updatedList);
    saveToStorage(STORAGE_KEYS.KARYAWAN, updatedList);
    if (currentUser && currentUser.id === updatedOwner.id) {
      setCurrentUser(updatedOwner);
    }
    await firestoreSaveKaryawan(updatedOwner);
  };

  // Update Identitas Usaha (Logo, Nama Usaha, Tagline) & Tema dengan Cascade Nama Usaha ke Data Terkait
  const handleSaveAppSettings = async (nextSettings: AppSettings) => {
    const oldBusinessName = (appSettings.namaUsaha || '').trim();
    const normalized = normalizeAppSettings({
      ...nextSettings,
      id: 'branding',
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser?.nama || nextSettings.updatedBy || 'Owner',
    });
    const newBusinessName = normalized.namaUsaha.trim();

    setAppSettings(normalized);
    saveToStorage(STORAGE_KEYS.APP_SETTINGS, normalized);
    applyAppTheme(normalized);
    syncDocumentBranding(normalized);

    await firestoreSaveAppSettings(normalized);

    // Cascade ganti nama usaha pada data master yang menyebut nama usaha sebelumnya
    if (
      oldBusinessName &&
      newBusinessName &&
      oldBusinessName.toLowerCase() !== newBusinessName.toLowerCase()
    ) {
      const updatedCabang: DataCabang[] = [];
      const nextCabangList = dataCabangList.map((c) => {
        const nextNama = replaceBusinessNameText(c.nama, oldBusinessName, newBusinessName) || c.nama;
        const nextAlamat = replaceBusinessNameText(c.alamat, oldBusinessName, newBusinessName) || c.alamat;
        const nextAtasNama = replaceBusinessNameText(c.atasNama, oldBusinessName, newBusinessName);
        if (nextNama !== c.nama || nextAlamat !== c.alamat || nextAtasNama !== c.atasNama) {
          const item = { ...c, nama: nextNama, name: nextNama, alamat: nextAlamat, atasNama: nextAtasNama };
          updatedCabang.push(item);
          return item;
        }
        return c;
      });
      if (updatedCabang.length > 0) {
        setDataCabangList(nextCabangList);
        saveToStorage(STORAGE_KEYS.CABANG, nextCabangList);
        await Promise.allSettled(updatedCabang.map((c) => firestoreSaveCabang(c)));
      }

      const updatedBahan: BahanBaku[] = [];
      const nextBahanList = bahanBakuList.map((b) => {
        const nextNama = replaceBusinessNameText(b.nama, oldBusinessName, newBusinessName) || b.nama;
        const nextKet = replaceBusinessNameText(b.keterangan, oldBusinessName, newBusinessName);
        if (nextNama !== b.nama || nextKet !== b.keterangan) {
          const item = { ...b, nama: nextNama, keterangan: nextKet };
          updatedBahan.push(item);
          return item;
        }
        return b;
      });
      if (updatedBahan.length > 0) {
        setBahanBakuList(nextBahanList);
        saveToStorage(STORAGE_KEYS.BAHAN_BAKU, nextBahanList);
        await Promise.allSettled(updatedBahan.map((b) => firestoreSaveBahanBaku(b)));
      }

      const updatedKatalog: KatalogMenu[] = [];
      const nextKatalogList = katalogList.map((k) => {
        const nextNama = replaceBusinessNameText(k.nama, oldBusinessName, newBusinessName) || k.nama;
        const nextDesc = replaceBusinessNameText(k.deskripsi, oldBusinessName, newBusinessName);
        const nextFree = replaceBusinessNameText(k.free_minuman, oldBusinessName, newBusinessName);
        if (nextNama !== k.nama || nextDesc !== k.deskripsi || nextFree !== k.free_minuman) {
          const item = { ...k, nama: nextNama, deskripsi: nextDesc, free_minuman: nextFree };
          updatedKatalog.push(item);
          return item;
        }
        return k;
      });
      if (updatedKatalog.length > 0) {
        setKatalogList(nextKatalogList);
        saveToStorage(STORAGE_KEYS.KATALOG, nextKatalogList);
        await Promise.allSettled(updatedKatalog.map((k) => firestoreSaveKatalog(k)));
      }
    }
  };

  const handleSaveManifestSettings = async (nextManifest: ManifestSettings) => {
    const saved = await firestoreSaveManifestSettings(nextManifest);
    setManifestSettings(saved);
    saveToStorage(STORAGE_KEYS.MANIFEST_SETTINGS, saved);
    syncManifestSettingsToDocument(saved);
  };

  // Requirement 3: Permanent Audit Log Handler (anti-fraud, read-only)
  const handleAddAuditLog = (
    log: Omit<AuditLog, 'id' | 'tanggal' | 'jam'> & { tanggal?: string; jam?: string }
  ) => {
    const newEntry: AuditLog = {
      id: 'aud-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      tanggal: log.tanggal || getTodayStr(),
      jam: log.jam || getNowTimeStr(),
      siapa: log.siapa,
      cabang: log.cabang,
      aksi: log.aksi,
      nominal: log.nominal,
      keterangan: log.keterangan,
    };
    setAuditLogList((prev) => [...prev, newEntry]);
    firestoreSaveAuditLog(newEntry);
  };

  // Requirement 2: Register used receipt signature/hash
  const handleRegisterNotaHash = (hash: string) => {
    if (!hash) return;
    setUsedNotaHashes((prev) => (prev.includes(hash) ? prev : [...prev, hash]));
  };

  // Transaksi Handlers
  const handleAddTransaksi = (trx: Transaksi) => {
    setTransaksiList((prev) => [trx, ...prev]);
    firestoreSaveTransaksi(trx);
    handleAddAuditLog({
      siapa: `${trx.kasirNama} (${trx.kasirJabatan || 'KASIR'})`,
      cabang: trx.cabang,
      aksi: 'Transaksi Kasir',
      nominal: trx.total,
      keterangan: `Invoice #${trx.invoiceNo} (${trx.metodeBayar}) - ${(trx.items || []).length} menu`,
      tanggal: trx.tanggal,
      jam: trx.jam,
    });
  };

  // Retur Bahan Baku Handlers (Khusus bahan baku tidak layak jual / pakai)
  const adjustStockForReturBahan = (
    retur: ReturBahanBaku,
    direction: 'deduct' | 'restore'
  ) => {
    const qtyByBahan = new Map<string, number>();
    (retur.items || []).forEach((it) => {
      qtyByBahan.set(it.bahanId, (qtyByBahan.get(it.bahanId) || 0) + (Number(it.qtyRetur) || 0));
    });
    if (qtyByBahan.size === 0) return;

    const isDc = retur.sumberLokasi === 'DC PUSAT' || retur.cabang === 'DC PUSAT';
    if (isDc) {
      const updatedBahanList: BahanBaku[] = [];
      setBahanBakuList((prev) => {
        const next = prev.map((b) => {
          const delta = qtyByBahan.get(b.id) || 0;
          if (delta <= 0) return b;
          const nextStok =
            direction === 'deduct'
              ? Math.max(0, Number(((b.stokDC || 0) - delta).toFixed(2)))
              : Number(((b.stokDC || 0) + delta).toFixed(2));
          const updatedB = { ...b, stokDC: nextStok };
          updatedBahanList.push(updatedB);
          return updatedB;
        });
        saveToStorage(STORAGE_KEYS.BAHAN_BAKU, next);
        return next;
      });
      updatedBahanList.forEach((ub) => {
        void firestoreSaveBahanBaku(ub);
      });
      return;
    }

    const resolvedBranch = getBranchName(retur.cabang, dataCabangList) || retur.cabang;
    handleUpdateStokCabang((prev) => {
      const currentKey =
        prev[resolvedBranch] !== undefined
          ? resolvedBranch
          : prev[retur.cabang] !== undefined
          ? retur.cabang
          : resolvedBranch;
      const branchStock = { ...(prev[currentKey] || {}) };
      qtyByBahan.forEach((delta, bahanId) => {
        const currentQty = Number(branchStock[bahanId]) || 0;
        branchStock[bahanId] =
          direction === 'deduct'
            ? Math.max(0, Number((currentQty - delta).toFixed(2)))
            : Number((currentQty + delta).toFixed(2));
      });
      return {
        ...prev,
        [currentKey]: branchStock,
      };
    });
  };

  const handleAddReturBahan = (newRetur: ReturBahanBaku) => {
    adjustStockForReturBahan(newRetur, 'deduct');
    setReturBahanList((prev) => {
      const next = [newRetur, ...prev];
      saveToStorage(STORAGE_KEYS.RETUR_BAHAN, next);
      return next;
    });
    void firestoreSaveReturBahan(newRetur);

    const itemSummary = (newRetur.items || [])
      .map((it) => `${it.namaBahan} (${it.qtyRetur} ${it.satuan} - ${it.kondisi})`)
      .join(', ');
    handleAddAuditLog({
      siapa: currentUser
        ? `${currentUser.nama} (${currentUser.jabatan})`
        : `${newRetur.petugasNama} (${newRetur.petugasJabatan || 'Petugas'})`,
      cabang: newRetur.cabang,
      aksi: 'Retur Bahan Baku',
      nominal: newRetur.totalKerugian,
      keterangan: `${newRetur.noRetur}: ${itemSummary}${newRetur.catatan ? ` | Catatan: ${newRetur.catatan}` : ''}`,
      tanggal: newRetur.tanggal,
      jam: newRetur.jam,
    });
    showAppToast('success', `Retur bahan baku ${newRetur.noRetur} berhasil disimpan & stok diperbarui.`);
  };

  const handleVerifikasiReturBahan = (returId: string, catatanVerifikasi?: string) => {
    const target = returBahanList.find((r) => r.id === returId);
    if (!target || target.status !== 'Menunggu Verifikasi') return;

    const updated: ReturBahanBaku = {
      ...target,
      status: 'Selesai',
      verifikasiOleh: currentUser ? `${currentUser.nama} (${currentUser.jabatan})` : 'Admin DC Pusat',
      verifikasiWaktu: `${getTodayStr()} ${getNowShortTime()}`,
      catatanVerifikasi: catatanVerifikasi?.trim() || target.catatanVerifikasi || 'Disetujui & dicatat selesai',
    };
    setReturBahanList((prev) => {
      const next = prev.map((r) => (r.id === returId ? updated : r));
      saveToStorage(STORAGE_KEYS.RETUR_BAHAN, next);
      return next;
    });
    void firestoreSaveReturBahan(updated);

    handleAddAuditLog({
      siapa: currentUser ? `${currentUser.nama} (${currentUser.jabatan})` : 'Admin DC Pusat',
      cabang: target.cabang,
      aksi: 'Retur Bahan Baku',
      nominal: target.totalKerugian,
      keterangan: `Verifikasi Selesai ${target.noRetur}${catatanVerifikasi?.trim() ? ` - ${catatanVerifikasi.trim()}` : ''}`,
    });
    showAppToast('success', `Retur bahan baku ${target.noRetur} telah diverifikasi selesai.`);
  };

  const handleBatalkanReturBahan = (returId: string, alasanBatal?: string) => {
    const target = returBahanList.find((r) => r.id === returId);
    if (!target || target.status === 'Dibatalkan') return;

    adjustStockForReturBahan(target, 'restore');
    const updated: ReturBahanBaku = {
      ...target,
      status: 'Dibatalkan',
      verifikasiOleh: currentUser ? `${currentUser.nama} (${currentUser.jabatan})` : 'Admin DC Pusat',
      verifikasiWaktu: `${getTodayStr()} ${getNowShortTime()}`,
      catatanVerifikasi: alasanBatal?.trim() || 'Dibatalkan & stok dikembalikan',
    };
    setReturBahanList((prev) => {
      const next = prev.map((r) => (r.id === returId ? updated : r));
      saveToStorage(STORAGE_KEYS.RETUR_BAHAN, next);
      return next;
    });
    void firestoreSaveReturBahan(updated);

    handleAddAuditLog({
      siapa: currentUser ? `${currentUser.nama} (${currentUser.jabatan})` : 'Admin DC Pusat',
      cabang: target.cabang,
      aksi: 'Retur Bahan Baku',
      nominal: target.totalKerugian,
      keterangan: `Pembatalan ${target.noRetur} (Stok dikembalikan)${alasanBatal?.trim() ? `: ${alasanBatal.trim()}` : ''}`,
    });
    showAppToast('info', `Retur bahan baku ${target.noRetur} dibatalkan dan stok dikembalikan.`);
  };

  // Helper: Kembalikan stok bahan & kemasan ke stok cabang
  const restoreStockItems = (
    cabang: Cabang,
    items: TransaksiItem[],
    tipePesanan?: TipePesanan
  ) => {
    const branchKey = getBranchName(cabang, dataCabangList);
    if (branchKey === 'DC PUSAT' || cabang === 'DC PUSAT') return;
    const currentCabang = branchKey as Exclude<Cabang, 'DC PUSAT'>;
    const branchStock = { ...(stokCabang[currentCabang] || stokCabang[cabang] || {}) };
    const safeItems = items || [];

    // 1. Kembalikan stok bahan makanan/minuman
    safeItems.forEach((cartItem) => {
      (cartItem.resep || []).forEach((recipe) => {
        const returnedQty = recipe.qtyPakai * cartItem.qty;
        branchStock[recipe.bahanId] = (branchStock[recipe.bahanId] || 0) + returnedQty;
      });
    });

    // 2. Kembalikan stok kemasan jika Take Away atau Delivery
    if (tipePesanan !== 'Dine In') {
      const kemasanBowl = bahanBakuList.find(
        (b) => (b.kategori === 'Kemasan' && b.nama.toLowerCase().includes('bowl')) || b.id === 'bhn-17'
      );
      const kemasanPlastik = bahanBakuList.find(
        (b) => (b.kategori === 'Kemasan' && b.nama.toLowerCase().includes('plastik')) || b.id === 'bhn-18'
      );
      const kemasanCup = bahanBakuList.find(
        (b) => (b.kategori === 'Kemasan' && b.nama.toLowerCase().includes('cup')) || b.id === 'bhn-19'
      );

      safeItems.forEach((cartItem) => {
        const hasKemasanInResep = (cartItem.resep || []).some((r) => {
          const b = bahanBakuList.find((bk) => bk.id === r.bahanId);
          return b?.kategori === 'Kemasan';
        });

        if (!hasKemasanInResep) {
          const isDrink =
            (cartItem.nama || '').toLowerCase().includes('teh') ||
            (cartItem.nama || '').toLowerCase().includes('jeruk') ||
            (cartItem.kode || '').startsWith('MN');

          if (isDrink && kemasanCup) {
            branchStock[kemasanCup.id] = (branchStock[kemasanCup.id] || 0) + cartItem.qty;
          } else {
            if (kemasanBowl) {
              branchStock[kemasanBowl.id] = (branchStock[kemasanBowl.id] || 0) + cartItem.qty;
            }
            if (kemasanPlastik) {
              branchStock[kemasanPlastik.id] = (branchStock[kemasanPlastik.id] || 0) + 1;
            }
          }
        }
      });
    }

    setStokCabang((prev) => ({
      ...prev,
      [currentCabang]: branchStock,
    }));
    firestoreSaveStokCabang(currentCabang, branchStock);
  };

  // Helper: Kurangi stok bahan & kemasan dari cabang
  const deductStockItems = (
    cabang: Cabang,
    items: TransaksiItem[],
    tipePesanan?: TipePesanan
  ) => {
    const branchKey = getBranchName(cabang, dataCabangList);
    if (branchKey === 'DC PUSAT' || cabang === 'DC PUSAT') return;
    const currentCabang = branchKey as Exclude<Cabang, 'DC PUSAT'>;
    const branchStock = { ...(stokCabang[currentCabang] || stokCabang[cabang] || {}) };
    const safeItems = items || [];

    // 1. Kurangi stok bahan makanan & resep
    safeItems.forEach((cartItem) => {
      (cartItem.resep || []).forEach((recipe) => {
        const usedQty = recipe.qtyPakai * cartItem.qty;
        branchStock[recipe.bahanId] = Math.max(0, (branchStock[recipe.bahanId] || 0) - usedQty);
      });
    });

    // 2. Kurangi stok kemasan jika Take Away atau Delivery
    if (tipePesanan !== 'Dine In') {
      const kemasanBowl = bahanBakuList.find(
        (b) => (b.kategori === 'Kemasan' && b.nama.toLowerCase().includes('bowl')) || b.id === 'bhn-17'
      );
      const kemasanPlastik = bahanBakuList.find(
        (b) => (b.kategori === 'Kemasan' && b.nama.toLowerCase().includes('plastik')) || b.id === 'bhn-18'
      );
      const kemasanCup = bahanBakuList.find(
        (b) => (b.kategori === 'Kemasan' && b.nama.toLowerCase().includes('cup')) || b.id === 'bhn-19'
      );

      safeItems.forEach((cartItem) => {
        const hasKemasanInResep = (cartItem.resep || []).some((r) => {
          const b = bahanBakuList.find((bk) => bk.id === r.bahanId);
          return b?.kategori === 'Kemasan';
        });

        if (!hasKemasanInResep) {
          const isDrink =
            (cartItem.nama || '').toLowerCase().includes('teh') ||
            (cartItem.nama || '').toLowerCase().includes('jeruk') ||
            (cartItem.kode || '').startsWith('MN');

          if (isDrink && kemasanCup) {
            branchStock[kemasanCup.id] = Math.max(0, (branchStock[kemasanCup.id] || 0) - cartItem.qty);
          } else {
            if (kemasanBowl) {
              branchStock[kemasanBowl.id] = Math.max(0, (branchStock[kemasanBowl.id] || 0) - cartItem.qty);
            }
            if (kemasanPlastik) {
              branchStock[kemasanPlastik.id] = Math.max(0, (branchStock[kemasanPlastik.id] || 0) - 1);
            }
          }
        }
      });
    }

    setStokCabang((prev) => ({
      ...prev,
      [currentCabang]: branchStock,
    }));
    firestoreSaveStokCabang(currentCabang, branchStock);
  };

  // Batalkan Pesanan: Pesanan belum bayar bisa dibatalkan, pesanan lunas TIDAK BISA dibatalkan (harus divoid)
  const handleBatalkanPesanan = (trxId: string, alasan: string) => {
    const targetTrx = transaksiList.find((t) => t.id === trxId);
    if (!targetTrx || targetTrx.status === 'Retur' || targetTrx.statusPesanan === 'DIBATALKAN') return;

    const isLunas =
      targetTrx.statusPembayaran === 'LUNAS' ||
      targetTrx.statusPesanan === 'LUNAS' ||
      targetTrx.statusPesanan === 'Selesai';

    const isOwnerOrAdminPusat =
      isOwnerRole(currentUser?.jabatan) ||
      isPusatBranch(currentUser?.cabang) ||
      isAdminDcRole(currentUser?.jabatan);

    if (isLunas && !isOwnerOrAdminPusat) {
      showAppToast(
        'error',
        'Pesanan yang SUDAH LUNAS tidak bisa dibatalkan oleh Crew Store. Hanya Owner atau Admin DC Pusat yang berhak, atau gunakan fitur Void & Ganti.'
      );
      return;
    }

    // Kembalikan stok bahan & kemasan
    restoreStockItems(targetTrx.cabang, targetTrx.items, targetTrx.tipePesanan);

    const updatedTrx: Transaksi = {
      ...targetTrx,
      status: 'Retur',
      statusPesanan: 'DIBATALKAN',
      alasanRetur: alasan,
      waktuRetur: `${getTodayStr()} ${getNowShortTime()}`,
    };
    setTransaksiList((prev) =>
      prev.map((t) => (t.id === trxId ? updatedTrx : t))
    );
    firestoreSaveTransaksi(updatedTrx);

    handleAddAuditLog({
      siapa: currentUser ? `${currentUser.nama} (${currentUser.jabatan})` : 'Petugas Kasir',
      cabang: targetTrx.cabang,
      aksi: isLunas ? 'Pembatalan Pesanan Lunas (Otorisasi Owner/Admin Pusat)' : 'Pembatalan Pesanan Belum Bayar',
      nominal: targetTrx.total,
      keterangan: `${isLunas ? '[BATAL PESANAN LUNAS - DANA KEMBALI KE PELANGGAN] ' : ''}Batal Pesanan #${(targetTrx.nomorPesanan || targetTrx.invoiceNo).replace(/^#/, '')}: ${alasan}`,
    });
  };

  // Ubah Pesanan Belum Bayar: Ubah menu/item, kembalikan stok lama & kurangi stok baru
  const handleEditPesananBelumBayar = (
    trxId: string,
    updatedData: {
      items: TransaksiItem[];
      nomorMeja?: string;
      pelangganNama?: string;
      pelangganTelepon?: string;
      pelangganAlamat?: string;
      tipePesanan?: TipePesanan;
      ongkir?: number;
      jarakKm?: number;
    }
  ) => {
    const targetTrx = transaksiList.find((t) => t.id === trxId);
    if (!targetTrx || targetTrx.status === 'Retur' || targetTrx.statusPesanan === 'DIBATALKAN') return;

    const isLunas =
      targetTrx.statusPembayaran === 'LUNAS' ||
      targetTrx.statusPesanan === 'LUNAS' ||
      targetTrx.statusPesanan === 'Selesai';

    if (isLunas) {
      showAppToast(
        'error',
        'Pesanan yang sudah lunas tidak bisa diedit secara langsung! Gunakan fitur VOID & Ganti Pesanan.'
      );
      return;
    }

    // 1. Kembalikan stok lama
    restoreStockItems(targetTrx.cabang, targetTrx.items, targetTrx.tipePesanan);

    // 2. Hitung total baru
    const newItems = updatedData.items;
    const newSubtotal = newItems.reduce((acc, i) => acc + i.subtotal, 0);
    const newTotalModal = newItems.reduce((acc, i) => acc + i.hargaModal * i.qty, 0);
    const newOngkir = updatedData.ongkir !== undefined ? updatedData.ongkir : (targetTrx.ongkir || 0);
    const newTotal = newSubtotal + newOngkir;
    const newTotalUntung = newTotal - newTotalModal;
    const effectiveTipe = updatedData.tipePesanan || targetTrx.tipePesanan;

    // 3. Kurangi stok baru
    deductStockItems(targetTrx.cabang, newItems, effectiveTipe);

    const updatedTrx: Transaksi = {
      ...targetTrx,
      items: newItems,
      subtotalPesanan: newSubtotal,
      ongkir: newOngkir,
      jarakKm: updatedData.jarakKm !== undefined ? updatedData.jarakKm : targetTrx.jarakKm,
      total: newTotal,
      totalModal: newTotalModal,
      totalUntung: newTotalUntung,
      nomorMeja: updatedData.nomorMeja ?? targetTrx.nomorMeja,
      pelangganNama: updatedData.pelangganNama ?? targetTrx.pelangganNama,
      pelangganTelepon: updatedData.pelangganTelepon ?? targetTrx.pelangganTelepon,
      pelangganAlamat: updatedData.pelangganAlamat ?? targetTrx.pelangganAlamat,
      tipePesanan: effectiveTipe,
    };

    setTransaksiList((prev) =>
      prev.map((t) => (t.id === trxId ? updatedTrx : t))
    );
    firestoreSaveTransaksi(updatedTrx);

    handleAddAuditLog({
      siapa: currentUser ? `${currentUser.nama} (${currentUser.jabatan})` : 'Petugas Kasir',
      cabang: targetTrx.cabang,
      aksi: 'Ubah Pesanan Belum Bayar',
      nominal: newTotal,
      keterangan: `Ubah Pesanan #${(targetTrx.nomorPesanan || targetTrx.invoiceNo).replace(/^#/, '')}: ${newItems.length} menu (Total baru: ${formatRupiah(newTotal)})`,
    });
  };

  // VOID & Ganti Pesanan Lunas:
  // Data lama TIDAK DIHAPUS di Firebase, statusnya diubah jadi DIVOID & Retur, buatkan pesanan baru
  // Hitung selisih: jika baru lebih murah -> uang kembalian; jika baru lebih mahal -> tagihan tambahan
  const handleVoidPesananLunas = (
    oldTrxId: string,
    payload: {
      newItems: TransaksiItem[];
      nomorMeja?: string;
      pelangganNama?: string;
      pelangganTelepon?: string;
      pelangganAlamat?: string;
      alasanVoid: string;
      metodeBayarTambahan?: 'Cash' | 'QRIS';
      bayarTambahan?: number;
    }
  ): { oldTrx: Transaksi; newTrx: Transaksi; selisih: number } | null => {
    const oldTrx = transaksiList.find((t) => t.id === oldTrxId);
    if (!oldTrx || oldTrx.status === 'Retur' || oldTrx.statusPesanan === 'DIVOID') {
      showAppToast('error', 'Pesanan tidak ditemukan atau sudah divoid/retur.');
      return null;
    }

    const isLunas =
      oldTrx.statusPembayaran === 'LUNAS' ||
      oldTrx.statusPesanan === 'LUNAS' ||
      oldTrx.statusPesanan === 'Selesai';

    if (!isLunas) {
      showAppToast('info', 'Pesanan belum lunas dapat langsung diedit atau dibatalkan tanpa proses void.');
      return null;
    }

    // Requirement 3: Hanya bisa di-VOID saat status masih MENUNGGU
    const normStatus = normalizeStatusPesanan(oldTrx.statusPesanan, oldTrx.status);
    if (normStatus !== 'MENUNGGU') {
      showAppToast('error', 'Sesuai aturan, pesanan lunas hanya dapat di-VOID saat masih berstatus MENUNGGU sebelum diproses/dimasak di dapur.');
      return null;
    }

    // Requirement 7: Hanya 1 kali VOID
    if (oldTrx.voidDariInvoice) {
      showAppToast('error', 'Pesanan ini sudah pernah melalui proses VOID pengganti. Maksimal VOID 1 kali.');
      return null;
    }

    // 1. Kembalikan stok pesanan lama
    restoreStockItems(oldTrx.cabang, oldTrx.items, oldTrx.tipePesanan);

    // 2. Hitung harga dan selisih (Requirement 4: Jangan jumlahkan menu lama dengan baru, hitung selisihnya)
    const newSubtotal = payload.newItems.reduce((acc, i) => acc + i.subtotal, 0);
    const newTotalModal = payload.newItems.reduce((acc, i) => acc + i.hargaModal * i.qty, 0);
    const newOngkir = oldTrx.ongkir || 0;
    const newTotal = newSubtotal + newOngkir;
    const newTotalUntung = newTotal - newTotalModal;
    const selisih = newTotal - oldTrx.total; // > 0: tagihan tambahan, < 0: kembalian

    // Generate Invoice Baru
    const newInvoiceNo = generateInvoiceNo(oldTrx.cabang);
    const nowTime = getNowTimeStr();
    const todayDate = getTodayStr();

    let newStatusPembayaran: 'LUNAS' | 'BELUM BAYAR' = 'LUNAS';
    let newBayar = newTotal;
    let newKembali = 0;

    if (selisih > 0) {
      // Lebih mahal: butuh tagihan tambahan
      const tambahan = payload.bayarTambahan || 0;
      if (tambahan >= selisih) {
        newStatusPembayaran = 'LUNAS';
        newBayar = oldTrx.total + tambahan;
        newKembali = Math.max(0, tambahan - selisih);
      } else {
        newStatusPembayaran = 'BELUM BAYAR';
        newBayar = oldTrx.total;
        newKembali = 0;
      }
    } else if (selisih < 0) {
      // Lebih murah: uang kembalian diserahkan kasir ke pelanggan
      newStatusPembayaran = 'LUNAS';
      newBayar = newTotal;
      newKembali = 0;
    } else {
      // Pas
      newStatusPembayaran = 'LUNAS';
      newBayar = newTotal;
      newKembali = 0;
    }

    // 3. Update transaksi lama: JANGAN DIHAPUS di Firebase, ubah status jadi DIVOID & Retur (Requirement 3 & 6)
    const updatedOldTrx: Transaksi = {
      ...oldTrx,
      status: 'Retur',
      statusPesanan: 'DIVOID',
      voidKeInvoice: newInvoiceNo,
      selisihVoid: selisih,
      keteranganVoid: payload.alasanVoid,
      alasanRetur: `Void & Ganti ke #${newInvoiceNo}: ${payload.alasanVoid}`,
      waktuRetur: `${todayDate} ${getNowShortTime()}`,
      itemsPengganti: payload.newItems,
      totalPengganti: newTotal,
    };

    // 4. Buat pesanan baru (Requirement 4 & 7: total hanya menu baru, status awal MENUNGGU, max 1x void)
    const newTrx: Transaksi = {
      id: 'trx-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      invoiceNo: newInvoiceNo,
      cabang: oldTrx.cabang,
      tanggal: todayDate,
      jam: nowTime,
      kasirId: currentUser?.id || oldTrx.kasirId,
      kasirNama: currentUser?.nama || oldTrx.kasirNama,
      kasirJabatan: currentUser?.jabatan || oldTrx.kasirJabatan,
      kasirBertugas: currentUser?.nama || oldTrx.kasirBertugas,
      items: payload.newItems,
      tipePesanan: oldTrx.tipePesanan,
      subtotalPesanan: newSubtotal,
      ongkir: newOngkir,
      jarakKm: oldTrx.jarakKm,
      nomorMeja: payload.nomorMeja ?? oldTrx.nomorMeja,
      pelangganNama: payload.pelangganNama ?? oldTrx.pelangganNama,
      pelangganTelepon: payload.pelangganTelepon ?? oldTrx.pelangganTelepon,
      pelangganAlamat: payload.pelangganAlamat ?? oldTrx.pelangganAlamat,
      takeAwayId: oldTrx.takeAwayId,
      nomorPesanan: oldTrx.nomorPesanan,
      statusPesanan: 'MENUNGGU',
      statusPembayaran: newStatusPembayaran,
      total: newTotal,
      totalModal: newTotalModal,
      totalUntung: newTotalUntung,
      metodeBayar: payload.metodeBayarTambahan || oldTrx.metodeBayar,
      bayar: newBayar,
      kembali: newKembali,
      status: 'Sukses',
      voidDariInvoice: oldTrx.invoiceNo,
      selisihVoid: selisih,
      keteranganVoid: payload.alasanVoid,
      itemsLama: oldTrx.items,
      totalLama: oldTrx.total,
    };

    // 5. Kurangi stok baru
    deductStockItems(oldTrx.cabang, payload.newItems, oldTrx.tipePesanan);

    // 6. Simpan transaksi lama (status DIVOID) dan transaksi baru ke Firestore
    firestoreSaveTransaksi(updatedOldTrx);
    firestoreSaveTransaksi(newTrx);

    // 7. Update state transaksiList
    setTransaksiList((prev) => [
      newTrx,
      ...prev.map((t) => (t.id === oldTrxId ? updatedOldTrx : t)),
    ]);

    // 8. Catat ke Audit Log
    const selisihDesc =
      selisih < 0
        ? `Kembalikan Uang: ${formatRupiah(Math.abs(selisih))}`
        : selisih > 0
        ? `Tagihan Tambahan: ${formatRupiah(selisih)}`
        : 'Biaya Pas';

    handleAddAuditLog({
      siapa: currentUser ? `${currentUser.nama} (${currentUser.jabatan})` : 'Petugas Kasir',
      cabang: oldTrx.cabang,
      aksi: 'Void & Ganti Pesanan',
      nominal: oldTrx.total,
      keterangan: `Void #${oldTrx.invoiceNo} ➔ Baru #${newInvoiceNo} (${selisihDesc}) - Alasan: ${payload.alasanVoid}`,
    });

    return { oldTrx: updatedOldTrx, newTrx, selisih };
  };

  // Handler Update Status Pesanan (MENUNGGU -> DIPROSES -> SIAP ANTAR -> BELUM BAYAR -> LUNAS)
  const handleUpdateStatusPesanan = (
    trxId: string,
    statusPesanan: StatusPesanan,
    paymentMeta?: { bayar?: number; kembali?: number; metodeBayar?: 'Cash' | 'QRIS' }
  ): Transaksi | null => {
    const existing = transaksiList.find((t) => t.id === trxId);
    if (!existing) return null;

    const nowTime = getNowTimeStr();
    const currentRank = getStatusRank(existing.statusPesanan);
    const targetRank = getStatusRank(statusPesanan);
    const isBatalOrVoid = statusPesanan === 'DIBATALKAN' || statusPesanan === 'DIVOID';

    if (!isBatalOrVoid && currentRank > 0 && targetRank > 0 && targetRank < currentRank) {
      console.warn(
        `[Status Protection] Mencegah status pesanan mundur dari ${existing.statusPesanan} (rank ${currentRank}) ke ${statusPesanan} (rank ${targetRank})`
      );
      return existing;
    }

    const normTarget = normalizeStatusPesanan(statusPesanan);
    const isDiproses = normTarget === 'DIPROSES';
    const isSelesai = normTarget === 'LUNAS';

    const updatedTarget: Transaksi = {
      ...existing,
      statusPesanan: normTarget,
      ...(paymentMeta || isSelesai ? { statusPembayaran: 'LUNAS' } : {}),
      ...(paymentMeta?.metodeBayar ? { metodeBayar: paymentMeta.metodeBayar } : {}),
      ...(paymentMeta?.bayar !== undefined ? { bayar: paymentMeta.bayar } : {}),
      ...(paymentMeta?.kembali !== undefined ? { kembali: paymentMeta.kembali } : {}),
      ...(isDiproses || existing.waktuMulaiDibuat
        ? { waktuMulaiDibuat: existing.waktuMulaiDibuat || nowTime }
        : {}),
      ...(isSelesai || existing.waktuSelesai
        ? { waktuSelesai: existing.waktuSelesai || nowTime }
        : {}),
    };

    setTransaksiList((prev) =>
      prev.map((t) => (t.id === trxId ? updatedTarget : t))
    );
    firestoreSaveTransaksi(updatedTarget);
    return updatedTarget;
  };

  // Absensi Handlers (deduplicated per karyawan + tanggal to prevent duplicate Firestore docs)
  const handleAddAbsensi = (newAbsen: Absensi) => {
    const empId = newAbsen.karyawanId || newAbsen.karyawan_id || '';
    const canonicalBranch = getBranchName(newAbsen.cabang_id || newAbsen.cabang, dataCabangList) || newAbsen.cabang;
    const canonicalBranchId =
      newAbsen.cabang_id || getBranchId(canonicalBranch, dataCabangList) || canonicalBranch;

    const existingMatches = absensiList.filter(
      (a) =>
        a.id === newAbsen.id ||
        (Boolean(empId) &&
          (a.karyawanId === empId || a.karyawan_id === empId) &&
          a.tanggal === newAbsen.tanggal)
    );

    const primaryExisting =
      existingMatches.find((a) => a.id === newAbsen.id) || existingMatches[0];
    const resolvedId = primaryExisting?.id || newAbsen.id;

    const normalizedAbsen: Absensi = {
      ...newAbsen,
      id: resolvedId,
      cabang: canonicalBranch,
      cabang_id: canonicalBranchId,
      karyawanId: empId,
      karyawan_id: empId,
    };

    const staleIdsToDelete = existingMatches
      .map((a) => a.id)
      .filter((id) => id && id !== resolvedId);

    setAbsensiList((prev) => {
      const filtered = prev.filter(
        (a) =>
          a.id !== resolvedId &&
          !staleIdsToDelete.includes(a.id) &&
          !(
            Boolean(empId) &&
            (a.karyawanId === empId || a.karyawan_id === empId) &&
            a.tanggal === newAbsen.tanggal
          )
      );
      const next = [...filtered, normalizedAbsen];
      saveToStorage(STORAGE_KEYS.ABSENSI, next);
      return next;
    });

    staleIdsToDelete.forEach((staleId) => {
      firestoreDeleteAbsensi(staleId);
    });
    firestoreSaveAbsensi(normalizedAbsen);
  };

  const handleDeleteAbsensi = (absenId: string) => {
    setAbsensiList((prev) => {
      const next = prev.filter((a) => a.id !== absenId);
      saveToStorage(STORAGE_KEYS.ABSENSI, next);
      return next;
    });
    firestoreDeleteAbsensi(absenId);
  };

  const handleAbsenPulang = (absenId: string, jamPulang: string, durasi: string) => {
    const existing = absensiList.find((a) => a.id === absenId);
    if (existing) {
      const updated = { ...existing, jamPulang, durasi };
      firestoreSaveAbsensi(updated);
    }
    setAbsensiList((prev) => {
      const next = prev.map((a) =>
        a.id === absenId ? { ...a, jamPulang, durasi } : a
      );
      saveToStorage(STORAGE_KEYS.ABSENSI, next);
      return next;
    });
  };

  // Toko State Handlers
  const handleUpdateTokoState = (
    cabang: Exclude<Cabang, 'DC PUSAT'>,
    newState: any
  ) => {
    const canonicalCabang = (getBranchName(cabang, dataCabangList) || cabang) as Exclude<Cabang, 'DC PUSAT'>;
    const current =
      getTokoStateForBranch(tokoState, canonicalCabang, dataCabangList) || {
        status: 'Belum Buka' as const,
      };
    const updated = {
      ...current,
      ...newState,
    };

    setTokoState((prev) => {
      const prevCurrent =
        getTokoStateForBranch(prev, canonicalCabang, dataCabangList) || {
          status: 'Belum Buka' as const,
        };
      const merged = {
        ...prevCurrent,
        ...newState,
      };
      const next = {
        ...prev,
        [canonicalCabang]: merged,
      };
      saveToStorage(STORAGE_KEYS.TOKO_STATE, next);
      return next;
    });

    firestoreSaveStatusToko(canonicalCabang, updated);
  };

  const handleAddLaporanHarian = (lap: LaporanHarian) => {
    setLaporanHarianList((prev) => {
      const filtered = prev.filter((item) => item.id !== lap.id);
      const next = [...filtered, lap];
      saveToStorage(STORAGE_KEYS.LAPORAN_HARIAN, next);
      return next;
    });
    firestoreSaveLaporanHarian(lap);
  };

  // Pengeluaran Toko Handlers (Input Kasir & 1-Click ACC DC Pusat / Owner)
  const handleAddPengeluaran = (item: PengeluaranToko) => {
    setPengeluaranList((prev) => [item, ...prev]);
    firestoreSavePengeluaran(item);
  };

  const handleUpdateStatusPengeluaran = (
    id: string,
    status: StatusPengeluaran,
    catatan?: string
  ) => {
    const target = pengeluaranList.find((p) => p.id === id);
    if (!target) return;

    const updatedTarget: PengeluaranToko = {
      ...target,
      status,
      accOleh: currentUser ? `${currentUser.nama} (${currentUser.jabatan})` : 'Owner DC Pusat',
      accWaktu: `${getTodayStr()} ${getNowShortTime()}`,
      catatanAcc:
        catatan ||
        (status === 'Disetujui'
          ? 'Disetujui oleh Owner DC Pusat'
          : 'Ditolak oleh Owner DC Pusat'),
    };

    setPengeluaranList((prev) =>
      prev.map((p) => (p.id === id ? updatedTarget : p))
    );
    firestoreSavePengeluaran(updatedTarget);

    // Audit Log Permanen Otomatis
    if (currentUser) {
      handleAddAuditLog({
        siapa: `${currentUser.nama} (${currentUser.jabatan})`,
        cabang: target.cabang,
        aksi: status === 'Disetujui' ? 'ACC Pengeluaran' : 'Tolak Pengeluaran',
        nominal: target.nominal,
        keterangan: `${status === 'Disetujui' ? 'Menyetujui (ACC)' : 'Menolak'} pengeluaran toko ${target.keterangan} sebesar ${formatRupiah(target.nominal)} untuk cabang ${target.cabang}${catatan ? ` - Catatan: ${catatan}` : ''}`,
      });
    }
  };

  // Data Cabang Handlers with Cascading Updates
  const handleAddCabang = (newC: DataCabang) => {
    setDataCabangList((prev) => [...prev, newC]);
    firestoreSaveCabang(newC);
    setStokCabang((prev) => ({
      ...prev,
      [newC.nama]: prev[newC.nama] || {},
    }));
    firestoreSaveStokCabang(newC.nama, {});
    firestoreSaveStatusToko(newC.nama, { status: 'Belum Buka' });
  };

  const handleUpdateCabang = (updatedC: DataCabang) => {
    const oldBranch = dataCabangList.find((c) => c.id === updatedC.id);
    const oldName = oldBranch?.nama;
    const newName = updatedC.nama;

    setDataCabangList((prev) =>
      prev.map((c) => (c.id === updatedC.id ? updatedC : c))
    );
    firestoreSaveCabang(updatedC);

    // Jika nama cabang diubah/diedit, cascade ke semua data yang berhubungan otomatis!
    if (oldName && oldName !== newName) {
      // 1. Data Karyawan
      karyawanList.forEach((k) => {
        if (k.cabang === oldName) {
          firestoreSaveKaryawan({ ...k, cabang: newName });
        }
      });
      setKaryawanList((prev) =>
        prev.map((k) => (k.cabang === oldName ? { ...k, cabang: newName } : k))
      );

      // 2. Sesi login user yang aktif
      if (currentUser && currentUser.cabang === oldName) {
        setCurrentUser({ ...currentUser, cabang: newName });
      }

      // 3. Stok Cabang
      if (stokCabang[oldName]) {
        firestoreSaveStokCabang(newName, stokCabang[oldName]);
      }
      setStokCabang((prev) => {
        const next = { ...prev };
        if (next[oldName] !== undefined) {
          next[newName] = next[oldName];
          delete next[oldName];
        }
        return next;
      });

      // 4. Status Buka / Tutup Toko State
      if (tokoState[oldName]) {
        firestoreSaveStatusToko(newName, tokoState[oldName]);
      }
      setTokoState((prev) => {
        const next = { ...prev };
        if (next[oldName] !== undefined) {
          next[newName] = next[oldName];
          delete next[oldName];
        }
        return next;
      });

      // 5. Transaksi POS
      transaksiList.forEach((t) => {
        if (t.cabang === oldName) {
          firestoreSaveTransaksi({ ...t, cabang: newName });
        }
      });
      setTransaksiList((prev) =>
        prev.map((t) => (t.cabang === oldName ? { ...t, cabang: newName } : t))
      );

      // 6. Absensi
      absensiList.forEach((a) => {
        if (a.cabang === oldName) {
          firestoreSaveAbsensi({ ...a, cabang: newName });
        }
      });
      setAbsensiList((prev) =>
        prev.map((a) => (a.cabang === oldName ? { ...a, cabang: newName } : a))
      );

      // 7. Permintaan Barang
      permintaanList.forEach((p) => {
        if (p.cabang === oldName) {
          firestoreSavePermintaan({ ...p, cabang: newName });
        }
      });
      setPermintaanList((prev) =>
        prev.map((p) => (p.cabang === oldName ? { ...p, cabang: newName } : p))
      );

      // 8. Surat Jalan DC
      suratJalanList.forEach((s) => {
        if (s.cabangTujuan === oldName) {
          firestoreSaveSuratJalan({ ...s, cabangTujuan: newName });
        }
      });
      setSuratJalanList((prev) =>
        prev.map((s) => (s.cabangTujuan === oldName ? { ...s, cabangTujuan: newName } : s))
      );

      // 9. Pengeluaran Toko
      pengeluaranList.forEach((p) => {
        if (p.cabang === oldName) {
          firestoreSavePengeluaran({ ...p, cabang: newName });
        }
      });
      setPengeluaranList((prev) =>
        prev.map((p) => (p.cabang === oldName ? { ...p, cabang: newName } : p))
      );

      // 10. Laporan Harian
      laporanHarianList.forEach((l) => {
        if (l.cabang === oldName) {
          firestoreSaveLaporanHarian({ ...l, cabang: newName });
        }
      });
      setLaporanHarianList((prev) =>
        prev.map((l) => (l.cabang === oldName ? { ...l, cabang: newName } : l))
      );

      // 11. Pengaturan Jadwal OFF Cabang
      pengaturanOffList.forEach((p) => {
        if (p.cabangNama === oldName || p.cabangId === updatedC.id) {
          firestoreSavePengaturanOff({ ...p, cabangNama: newName });
        }
      });
      setPengaturanOffList((prev) =>
        prev.map((p) =>
          p.cabangNama === oldName || p.cabangId === updatedC.id
            ? { ...p, cabangNama: newName }
            : p
        )
      );

      // 12. Setoran Toko
      setoranTokoList.forEach((s) => {
        if (s.cabang === oldName || s.cabangId === updatedC.id) {
          firestoreSaveSetoranToko({ ...s, cabang: newName });
        }
      });
      setSetoranTokoList((prev) => {
        const next = prev.map((s) =>
          s.cabang === oldName || s.cabangId === updatedC.id ? { ...s, cabang: newName } : s
        );
        saveToStorage(STORAGE_KEYS.SETORAN_TOKO, next);
        return next;
      });
    }
  };

  const handleDeleteCabang = (id: string) => {
    setDataCabangList((prev) => prev.filter((c) => c.id !== id));
    firestoreDeleteCabang(id);
  };

  // Katalog Menu Handlers with Firestore Realtime Sync
  const handleAddKatalog = (menu: KatalogMenu) => {
    setKatalogList((prev) => [...prev, menu]);
    firestoreSaveKatalog(menu);
    // Sync menu_cabang table
    firestoreSaveMenuCabangBatch(menu.id, menu.cabang_ids || [], dataCabangList);
  };
  const handleUpdateKatalog = (menu: KatalogMenu) => {
    setKatalogList((prev) => prev.map((k) => (k.id === menu.id ? menu : k)));
    firestoreSaveKatalog(menu);
    // Sync menu_cabang table
    firestoreSaveMenuCabangBatch(menu.id, menu.cabang_ids || [], dataCabangList);
  };
  const handleDeleteKatalog = (id: string) => {
    setKatalogList((prev) => prev.filter((k) => k.id !== id));
    firestoreDeleteKatalog(id);
  };

  // Menu Categories CRUD Handler (persisted in appSettings.kategoriMenu + cascade to KatalogMenu)
  const handleSaveMenuCategories = async (
    nextCategories: MenuCategoryItem[],
    cascade?: { oldName: string; newName: string }
  ) => {
    await handleSaveAppSettings({
      ...appSettings,
      kategoriMenu: nextCategories,
    });

    if (cascade && cascade.oldName && cascade.newName && cascade.oldName !== cascade.newName) {
      const oldLower = cascade.oldName.trim().toLowerCase();
      const updatedItems: KatalogMenu[] = [];
      setKatalogList((prev) =>
        prev.map((item) => {
          if ((item.kategori || '').trim().toLowerCase() === oldLower) {
            const updated = { ...item, kategori: cascade.newName };
            updatedItems.push(updated);
            return updated;
          }
          return item;
        })
      );
      updatedItems.forEach((updated) => {
        firestoreSaveKatalog(updated);
      });
    }
  };

  // Quick toggle menu visibility per branch (menu_cabang table)
  const handleToggleMenuCabang = (menuId: string, cabangId: string, isTampil: boolean) => {
    const docId = `${menuId}_${cabangId}`;
    const updatedRecord: MenuCabang = {
      id: docId,
      menu_id: menuId,
      cabang_id: cabangId,
      is_tampil: isTampil,
      updatedAt: new Date().toISOString(),
    };
    setMenuCabangList((prev) => {
      const idx = prev.findIndex((m) => m.id === docId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = updatedRecord;
        return next;
      }
      return [...prev, updatedRecord];
    });
    firestoreSaveMenuCabang(updatedRecord);
  };

  // Pengaturan OFF Handlers
  const handleSavePengaturanOff = (poff: PengaturanOff) => {
    setPengaturanOffList((prev) => {
      const idx = prev.findIndex((p) => p.cabangId === poff.cabangId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = poff;
        return next;
      }
      return [...prev, poff];
    });
    firestoreSavePengaturanOff(poff);
  };

  // Pengaturan Gaji Harian Handlers
  const handleSaveGajiSettings = async (settingsList: GajiKaryawanSetting[]) => {
    const next = { ...gajiSettingsRef.current };
    settingsList.forEach((s) => {
      next[s.karyawanId] = s;
    });
    gajiSettingsRef.current = next;
    setGajiSettings(next);
    saveToStorage(STORAGE_KEYS.PENGATURAN_GAJI, next);
    await firestoreSavePengaturanGajiBatch(settingsList);
  };

  // Bahan Baku Handlers with Firestore Realtime Sync
  const handleAddBahanBaku = (b: BahanBaku) => {
    setBahanBakuList((prev) => [...prev, b]);
    firestoreSaveBahanBaku(b);
  };
  const handleUpdateBahanBaku = (b: BahanBaku) => {
    setBahanBakuList((prev) => prev.map((item) => (item.id === b.id ? b : item)));
    firestoreSaveBahanBaku(b);
  };
  const handleDeleteBahanBaku = (id: string) => {
    setBahanBakuList((prev) => prev.filter((item) => item.id !== id));
    firestoreDeleteBahanBaku(id);
  };

  // Karyawan Handlers with Firestore Realtime Sync
  const handleAddKaryawan = (k: Karyawan) => {
    setKaryawanList((prev) => [...prev, k]);
    firestoreSaveKaryawan(k);
  };
  const handleUpdateKaryawan = (k: Karyawan) => {
    setKaryawanList((prev) => prev.map((item) => (item.id === k.id ? k : item)));
    firestoreSaveKaryawan(k);
  };
  const handleDeleteKaryawan = (id: string) => {
    setKaryawanList((prev) => prev.filter((item) => item.id !== id));
    firestoreDeleteKaryawan(id);
  };

  // Permintaan Barang Handler with Firestore Realtime Sync
  const handleAddPermintaan = (req: PermintaanBarang) => {
    setPermintaanList((prev) => [...prev, req]);
    firestoreSavePermintaan(req);
  };

  // Stock Cabang Handler with Realtime Firestore Persistence
  const handleUpdateStokCabang: React.Dispatch<React.SetStateAction<StokCabangMap>> = (action) => {
    const prev = stokCabangRef.current;
    const next = typeof action === 'function' ? (action as any)(prev) : action;
    stokCabangRef.current = next;
    setStokCabang(next);
    Object.entries(next).forEach(([cabangName, stockObj]) => {
      if (JSON.stringify(prev[cabangName]) !== JSON.stringify(stockObj)) {
        firestoreSaveStokCabang(cabangName, stockObj as Record<string, number>);
      }
    });
  };

  // Full Reset Trigger & Execution (Owner Total Reset)
  const handleOpenFullResetModal = () => {
    setShowFullResetModal(true);
  };

  const handleExecuteFullReset = async (options: FullResetOptions): Promise<FullResetResult> => {
    const userEmail = currentUser?.email || (isOwnerRole(currentUser?.jabatan) ? OWNER_EMAIL : '');
    const result = await executeFullResetInFirestore(options, userEmail);

    if (result.success) {
      // 1. Pesanan
      if (options.pesanan) {
        setTransaksiList([]);
        saveToStorage(STORAGE_KEYS.TRANSAKSI, []);
        handleChangeContohGrafikMode('reset');
      }

      // 2. Pengeluaran Toko
      if (options.pengeluaran) {
        setPengeluaranList([]);
        saveToStorage(STORAGE_KEYS.PENGELUARAN, []);
      }

      // 3. Permintaan & Stock Cabang
      if (options.permintaanStokCabang) {
        setPermintaanList([]);
        setStokCabang({});
        setReturBahanList([]);
        saveToStorage(STORAGE_KEYS.PERMINTAAN_BARANG, []);
        saveToStorage(STORAGE_KEYS.STOK_CABANG, {});
        saveToStorage(STORAGE_KEYS.RETUR_BAHAN, []);
      }

      // 4. Surat Jalan DC
      if (options.suratJalan) {
        setSuratJalanList([]);
        saveToStorage(STORAGE_KEYS.SURAT_JALAN, []);
      }

      // 5. Absensi
      if (options.absensi) {
        setAbsensiList([]);
        saveToStorage(STORAGE_KEYS.ABSENSI, []);
      }

      // 6. Buka/Tutup Toko
      if (options.bukaTutupToko) {
        setTokoState({});
        saveToStorage(STORAGE_KEYS.TOKO_STATE, {});
      }

      // 7. Laporan
      if (options.laporan) {
        setLaporanHarianList([]);
        setAuditLogList([]);
        saveToStorage(STORAGE_KEYS.LAPORAN_HARIAN, []);
        saveToStorage(STORAGE_KEYS.AUDIT_LOG, []);
        handleChangeContohGrafikMode('reset');
      }

      // 8. Bahan Baku & DC
      if (options.bahanBakuDc) {
        setBahanBakuList([]);
        setReturBahanList([]);
        saveToStorage(STORAGE_KEYS.BAHAN_BAKU, []);
        saveToStorage(STORAGE_KEYS.RETUR_BAHAN, []);
      }

      // 9. Katalog Menu
      if (options.katalogMenu) {
        setKatalogList([]);
        saveToStorage(STORAGE_KEYS.KATALOG, []);
      }

      // 10. Data Cabang
      if (options.dataCabang) {
        setDataCabangList([]);
        saveToStorage(STORAGE_KEYS.CABANG, []);
      }

      // 11. Data Karyawan (Amankan Owner)
      if (options.dataKaryawan) {
        setKaryawanList((prev) => {
          const preserved = prev.filter(
            (k) =>
              k.id === 'usr-0' ||
              isOwnerRole(k.jabatan) ||
              (k.email && k.email.toLowerCase() === OWNER_EMAIL.toLowerCase())
          );
          saveToStorage(STORAGE_KEYS.KARYAWAN, preserved);
          return preserved;
        });
      }

      setResetToastMessage(result.message);
    }

    return result;
  };

  // Reset to initial demo data (Manual Action only from Pengaturan / Owner with UI modal)
  const handleResetData = () => {
    setFooterResetMsg(null);
    setShowFooterResetModal(true);
  };

  const handleExecuteFooterReset = async () => {
    const userEmail = currentUser?.email || (isOwnerRole(currentUser?.jabatan) ? OWNER_EMAIL : '');
    if (userEmail.trim().toLowerCase() !== OWNER_EMAIL.toLowerCase()) {
      setFooterResetMsg({
        type: 'error',
        text: `Akses ditolak: Hanya akun Owner (${OWNER_EMAIL}) yang berhak menjalankan reset data demo.`,
      });
      return;
    }

    setIsResettingFooter(true);
    setFooterResetMsg(null);
    try {
      const res = await resetToDemoDataInFirestore(userEmail);
      if (res.success) {
        handleChangeContohGrafikMode('auto');
        setFooterResetMsg({
          type: 'success',
          text: 'Data demo (dengan isDemo: true) berhasil di-reset ke Firestore.',
        });
      } else {
        setFooterResetMsg({
          type: 'error',
          text: res.message,
        });
      }
    } catch (e: any) {
      setFooterResetMsg({
        type: 'error',
        text: e?.message || 'Gagal mereset data demo.',
      });
    } finally {
      setIsResettingFooter(false);
    }
  };

  // Print Modal Triggers
  const openPrintModal = (type: PrintDocumentType, data: any) => {
    setPrintModalState({
      isOpen: true,
      type,
      data,
    });
  };

  const closePrintModal = () => {
    setPrintModalState({
      isOpen: false,
      type: null,
      data: null,
    });
  };

  // Requirement 2: Enforce Login on link open (redirect ke /login dulu)
  if (!currentUser) {
    if (showBootSplash) {
      return (
        <SplashScreenOverlay
          isLoadingFirestore={isSplashLoading}
          splashData={splashData}
          branchId={urlSplashBranchId}
          fallbackBgColor={getInitialBootSplashBg(urlSplashBranchId)}
          onFinish={() => setShowBootSplash(false)}
        />
      );
    }

    return (
      <LoginModal
        karyawanList={karyawanList}
        dataCabangList={dataCabangList}
        appSettings={appSettings}
        onLoginSuccess={handleLoginSuccess}
        onUpdateKaryawan={(updatedK) => {
          setKaryawanList((prev) =>
            prev.map((item) => (item.id === updatedK.id ? updatedK : item))
          );
          firestoreSaveKaryawan(updatedK);
        }}
      />
    );
  }

  const isDcPusatOrOwner =
    isPusatBranch(currentUser.cabang) ||
    isOwnerRole(currentUser.jabatan) ||
    isAdminDcRole(currentUser.jabatan);
  const userBranchName = getBranchName(currentUser.cabang, dataCabangList);
  const activeOrdersCount = transaksiList.filter((t) => {
    if (t.status === 'Retur' || t.statusPesanan === 'DIVOID' || t.statusPesanan === 'DIBATALKAN') return false;
    const norm = normalizeStatusPesanan(t.statusPesanan, t.status);
    const isOngoing = norm === 'MENUNGGU' || norm === 'DIPROSES' || norm === 'SIAP ANTAR' || norm === 'BELUM BAYAR';
    if (!isOngoing) return false;
    if (isDcPusatOrOwner) return true;
    const tBranch = getBranchName(t.cabang, dataCabangList);
    return tBranch === userBranchName || t.cabang === currentUser.cabang;
  }).length;

  const isOwnerAccount = isOwnerRole(currentUser.jabatan);
  const rawFooterBrand = (appSettings.namaUsaha || 'Telaga Warna').trim();
  const footerBrandName =
    rawFooterBrand.toLowerCase() === 'telaga warna' ? 'Telaga Warna' : rawFooterBrand;
  const lastSyncTimeLabel = lastSyncAt
    ? `${String(lastSyncAt.getHours()).padStart(2, '0')}:${String(lastSyncAt.getMinutes()).padStart(2, '0')}:${String(lastSyncAt.getSeconds()).padStart(2, '0')}`
    : 'Menunggu...';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col font-sans text-slate-800 dark:text-slate-100 transition-colors">
      {/* Top Navbar */}
      <Navbar
        currentUser={currentUser}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onLogout={handleLogout}
        suratJalanList={suratJalanList}
        permintaanList={permintaanList}
        pengeluaranList={pengeluaranList}
        setoranTokoList={setoranTokoList}
        returBahanList={returBahanList}
        dataCabangList={dataCabangList}
        activeOrdersCount={activeOrdersCount}
        appSettings={appSettings}
      />

      {/* Offline Alert Banner (tampil hanya saat internet terputus) */}
      {!isOnline && (
        <div className="bg-red-700 text-white text-xs font-bold px-4 py-2 text-center no-print">
          Tidak ada koneksi, hubungkan ke internet untuk memantau penjualan
        </div>
      )}

      {/* Main Content Body */}
      <main className={`flex-1 max-w-7xl w-full mx-auto px-4 py-6 ${printModalState.isOpen ? 'no-print' : ''}`}>
        {activeTab === 'dashboard' && (
          <DashboardView
            currentUser={currentUser}
            setActiveTab={setActiveTab}
            bahanBakuList={bahanBakuList}
            transaksiList={transaksiList}
            permintaanList={permintaanList}
            suratJalanList={suratJalanList}
            absensiList={absensiList}
            tokoState={tokoState}
            dataCabangList={dataCabangList}
            appSettings={appSettings}
            onOpenResetModal={handleOpenFullResetModal}
            contohGrafikMode={contohGrafikMode}
            onChangeContohGrafikMode={handleChangeContohGrafikMode}
          />
        )}

        {activeTab === 'pos' && (
          <PosView
            currentUser={currentUser}
            katalogList={katalogList}
            bahanBakuList={bahanBakuList}
            stokCabang={stokCabang}
            onUpdateStokCabang={handleUpdateStokCabang}
            transaksiList={transaksiList}
            onAddTransaksi={handleAddTransaksi}
            tokoState={tokoState}
            absensiList={absensiList}
            onOpenPrintModal={openPrintModal}
            onNavigateToTab={setActiveTab}
            dataCabangList={dataCabangList}
            menuCabangList={menuCabangList}
            appSettings={appSettings}
          />
        )}

        {activeTab === 'pesanan' && (
          <PesananView
            currentUser={currentUser}
            transaksiList={transaksiList}
            katalogList={katalogList}
            bahanBakuList={bahanBakuList}
            stokCabang={stokCabang}
            onUpdateStatusPesanan={handleUpdateStatusPesanan}
            onBatalkanPesanan={handleBatalkanPesanan}
            onEditPesananBelumBayar={handleEditPesananBelumBayar}
            onVoidPesananLunas={handleVoidPesananLunas}
            dataCabangList={dataCabangList}
            tokoState={tokoState}
            absensiList={absensiList}
            onNavigateToTab={setActiveTab}
            onOpenPrintModal={openPrintModal}
            onNavigateToPos={() => setActiveTab('pos')}
          />
        )}

        {activeTab === 'katalog' && (
          <KatalogMenuView
            currentUser={currentUser}
            katalogList={katalogList}
            bahanBakuList={bahanBakuList}
            stokCabang={stokCabang}
            dataCabangList={dataCabangList}
            menuCabangList={menuCabangList}
            onToggleMenuCabang={handleToggleMenuCabang}
            onAddKatalog={handleAddKatalog}
            onUpdateKatalog={handleUpdateKatalog}
            onDeleteKatalog={handleDeleteKatalog}
            onOpenPrintModal={(type, data) => openPrintModal(type, data)}
            onNavigateToPos={() => setActiveTab('pos')}
            tokoState={tokoState}
            appSettings={appSettings}
            onSaveMenuCategories={handleSaveMenuCategories}
          />
        )}

        {activeTab === 'dataCabang' && isDcPusatOrOwner && (
          <DataCabangView
            dataCabangList={dataCabangList}
            appSettings={appSettings}
            onAddCabang={handleAddCabang}
            onUpdateCabang={handleUpdateCabang}
            onDeleteCabang={handleDeleteCabang}
          />
        )}

        {activeTab === 'bahanBaku' && isDcPusatOrOwner && (
          <BahanBakuView
            bahanBakuList={bahanBakuList}
            dataCabangList={dataCabangList}
            appSettings={appSettings}
            onAddBahanBaku={handleAddBahanBaku}
            onUpdateBahanBaku={handleUpdateBahanBaku}
            onDeleteBahanBaku={handleDeleteBahanBaku}
            onRestockDc={handleRestockDc}
            onOpenPrintModal={openPrintModal}
          />
        )}

        {activeTab === 'stokCabang' && (
          <StokCabangView
            currentUser={currentUser}
            bahanBakuList={bahanBakuList}
            stokCabang={stokCabang}
            permintaanList={permintaanList}
            dataCabangList={dataCabangList}
            tokoState={tokoState}
            absensiList={absensiList}
            onNavigateToTab={setActiveTab}
            onAddPermintaan={handleAddPermintaan}
          />
        )}

        {activeTab === 'returBahan' && (
          <ReturBahanView
            currentUser={currentUser}
            bahanBakuList={bahanBakuList}
            stokCabang={stokCabang}
            returBahanList={returBahanList}
            dataCabangList={dataCabangList}
            tokoState={tokoState}
            absensiList={absensiList}
            onNavigateToTab={setActiveTab}
            onAddReturBahan={handleAddReturBahan}
            onVerifikasiReturBahan={handleVerifikasiReturBahan}
            onBatalkanReturBahan={handleBatalkanReturBahan}
          />
        )}

        {activeTab === 'suratJalan' && isDcPusatOrOwner && (
          <SuratJalanDcView
            currentUser={currentUser}
            bahanBakuList={bahanBakuList}
            permintaanList={permintaanList}
            suratJalanList={suratJalanList}
            karyawanList={karyawanList}
            dataCabangList={dataCabangList}
            onAddSuratJalan={handleAddSuratJalan}
            onUpdatePermintaanStatus={handleUpdatePermintaanStatus}
            onOpenPrintModal={openPrintModal}
          />
        )}

        {activeTab === 'setoranToko' && isDcPusatOrOwner && (
          <SetoranTokoView
            currentUser={currentUser}
            setoranTokoList={setoranTokoList}
            dataCabangList={dataCabangList}
            onConfirmSetoranToko={handleConfirmSetoranToko}
          />
        )}

        {activeTab === 'terimaBarang' && !isPusatBranch(currentUser.cabang) && (
          <TerimaBarangView
            currentUser={currentUser}
            suratJalanList={suratJalanList}
            stokCabang={stokCabang}
            onUpdateStokCabang={handleUpdateStokCabang}
            onConfirmTerimaSuratJalan={handleConfirmTerimaSuratJalan}
            dataCabangList={dataCabangList}
            tokoState={tokoState}
            absensiList={absensiList}
            onNavigateToTab={setActiveTab}
          />
        )}

        {activeTab === 'absensi' && (
          <AbsensiView
            currentUser={currentUser}
            absensiList={absensiList}
            karyawanList={karyawanList}
            onAddAbsensi={handleAddAbsensi}
            onDeleteAbsensi={handleDeleteAbsensi}
            onAbsenPulang={handleAbsenPulang}
            onOpenPrintModal={openPrintModal}
            dataCabangList={dataCabangList}
            pengaturanOffList={pengaturanOffList}
            onSavePengaturanOff={handleSavePengaturanOff}
            gajiSettings={gajiSettings}
            onSaveGajiSettings={handleSaveGajiSettings}
            tokoState={tokoState}
            onNavigateToTab={setActiveTab}
            appSettings={appSettings}
          />
        )}

        {activeTab === 'bukaTutup' && (
          <BukaTutupTokoView
            currentUser={currentUser}
            transaksiList={transaksiList}
            laporanHarianList={laporanHarianList}
            tokoState={tokoState}
            onUpdateTokoState={handleUpdateTokoState}
            onAddLaporanHarian={handleAddLaporanHarian}
            absensiList={absensiList}
            karyawanList={karyawanList}
            onAddAuditLog={handleAddAuditLog}
            pengeluaranList={pengeluaranList}
            onOpenPrintModal={openPrintModal}
            onNavigateToTab={setActiveTab}
            ownerPhone={
              karyawanList.find((k) => isOwnerRole(k.jabatan) && k.status === 'Aktif')?.hp ||
              karyawanList.find((k) => isOwnerRole(k.jabatan))?.hp
            }
            dataCabangList={dataCabangList}
            appSettings={appSettings}
          />
        )}

        {/* Menu PENGELUARAN TOKO (Input Kasir Cabang & ACC 1-Klik Owner DC Pusat) */}
        {activeTab === 'pengeluaran' && (
          <PengeluaranView
            currentUser={currentUser}
            pengeluaranList={pengeluaranList}
            onAddPengeluaran={handleAddPengeluaran}
            onUpdateStatusPengeluaran={handleUpdateStatusPengeluaran}
            usedNotaHashes={usedNotaHashes}
            onRegisterNotaHash={handleRegisterNotaHash}
            onAddAuditLog={handleAddAuditLog}
            dataCabangList={dataCabangList}
            tokoState={tokoState}
            absensiList={absensiList}
            onNavigateToTab={setActiveTab}
          />
        )}

        {activeTab === 'pengirimanDriver' && (
          <PengirimanDriverView
            currentUser={currentUser}
            suratJalanList={suratJalanList}
            stokCabang={stokCabang}
            onUpdateStokCabang={handleUpdateStokCabang}
            onUpdateSuratJalanStatus={handleUpdateSuratJalanStatus}
            onOpenPrintModal={openPrintModal}
            dataCabangList={dataCabangList}
            appSettings={appSettings}
          />
        )}

        {activeTab === 'karyawan' && isDcPusatOrOwner && (
          <KaryawanView
            karyawanList={karyawanList}
            dataCabangList={dataCabangList}
            onAddKaryawan={handleAddKaryawan}
            onUpdateKaryawan={handleUpdateKaryawan}
            onDeleteKaryawan={handleDeleteKaryawan}
            onOpenPrintModal={openPrintModal}
          />
        )}

        {activeTab === 'dataOwner' && isOwnerRole(currentUser.jabatan) && (
          <DataOwnerView
            currentUser={currentUser}
            onUpdateOwner={handleUpdateOwner}
          />
        )}

        {activeTab === 'laporan' && (
          <LaporanView
            currentUser={currentUser}
            transaksiList={transaksiList}
            laporanHarianList={laporanHarianList}
            bahanBakuList={bahanBakuList}
            stokCabang={stokCabang}
            katalogList={katalogList}
            karyawanList={karyawanList}
            auditLogList={auditLogList}
            pengeluaranList={pengeluaranList}
            dataCabangList={dataCabangList}
            onOpenPrintModal={openPrintModal}
            appSettings={appSettings}
            contohGrafikMode={contohGrafikMode}
            onChangeContohGrafikMode={handleChangeContohGrafikMode}
            onNavigateToPengaturan={() => setActiveTab('pengaturan')}
          />
        )}

        {activeTab === 'pengaturan' && isDcPusatOrOwner && (
          <PengaturanView
            currentUser={currentUser}
            dataCabangList={dataCabangList}
            karyawanList={karyawanList}
            katalogList={katalogList}
            bahanBakuList={bahanBakuList}
            transaksiList={transaksiList}
            pengeluaranList={pengeluaranList}
            absensiList={absensiList}
            appSettings={appSettings}
            onSaveAppSettings={handleSaveAppSettings}
            manifestSettings={manifestSettings}
            onSaveManifestSettings={handleSaveManifestSettings}
            onUpdateCabang={handleUpdateCabang}
            onManualResetSuccess={() => {
              handleChangeContohGrafikMode('auto');
            }}
            onOpenResetModal={handleOpenFullResetModal}
            contohGrafikMode={contohGrafikMode}
            onChangeContohGrafikMode={handleChangeContohGrafikMode}
          />
        )}
      </main>

      {/* Footer & Owner-only Reset Data Demo */}
      <footer className="mt-auto border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-4 text-center text-xs text-slate-500 dark:text-slate-400 no-print">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            © 2026 <strong className="text-slate-700 dark:text-slate-200">{footerBrandName}</strong> • My Kasir POS v1.0
          </span>
          <div className="flex flex-wrap items-center justify-center gap-3 text-[11px]">
            <span>
              <span
                className={
                  isOnline
                    ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                    : 'font-semibold text-red-600 dark:text-red-400'
                }
              >
                {isOnline ? 'Online' : 'Offline'}
              </span>{' '}
              • Terakhir sinkron {lastSyncTimeLabel}
            </span>
            {isOwnerAccount && (
              <button
                type="button"
                onClick={handleResetData}
                className="text-[11px] text-slate-400 hover:text-red-600 dark:hover:text-red-400 flex items-center gap-1 cursor-pointer transition"
                title="Kembalikan semua data ke setelan awal demo"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Data Demo</span>
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* PRINT MODAL OVERLAY */}
      {printModalState.isOpen && (
        <PrintModal
          type={printModalState.type}
          data={printModalState.data}
          onClose={closePrintModal}
          katalogList={katalogList}
          bahanBakuList={bahanBakuList}
          dataCabangList={dataCabangList}
          karyawanList={karyawanList}
          appSettings={appSettings}
        />
      )}

      {/* LOGOUT CONFIRMATION MODAL */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-sm w-full p-6 text-center space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="w-14 h-14 bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 rounded-full mx-auto flex items-center justify-center">
              <LogOut className="w-7 h-7" />
            </div>

            <div>
              <h3 className="text-base font-black text-slate-800 dark:text-slate-100">
                Konfirmasi Logout
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Apakah Anda ingin keluar dari akun <strong>{currentUser.nama}</strong> ({currentUser.cabang})?
              </p>
            </div>

            <div className="flex gap-2 justify-center pt-2">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                className="flex-1 py-2.5 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs cursor-pointer transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmLogout}
                className="flex-1 py-2.5 px-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-xs transition"
              >
                Ya, Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESET DATA DEMO UI MODAL (Bukan confirm() browser) */}
      {showFooterResetModal && (() => {
        const userEmail = currentUser?.email || (isOwnerRole(currentUser?.jabatan) ? OWNER_EMAIL : '');
        const isOwnerEmail = userEmail.trim().toLowerCase() === OWNER_EMAIL.toLowerCase();

        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
            <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 text-center space-y-4 shadow-2xl border border-slate-200 dark:border-slate-700">
              <div className="w-14 h-14 bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 rounded-full mx-auto flex items-center justify-center">
                <RotateCcw className="w-7 h-7" />
              </div>

              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                  Konfirmasi Reset Data Demo
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Security Check: Otorisasi Akun Owner
                </p>
              </div>

              {/* Status Message */}
              {footerResetMsg ? (
                <div
                  className={`p-3 rounded-2xl text-xs font-bold text-left ${
                    footerResetMsg.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800'
                      : 'bg-red-50 dark:bg-red-950/50 text-red-900 dark:text-red-200 border border-red-300 dark:border-red-800'
                  }`}
                >
                  {footerResetMsg.text}
                </div>
              ) : (
                <div className="text-left text-xs space-y-2 bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center justify-between text-[11px] pb-1 border-b border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400 font-semibold">Email Pengguna:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{userEmail || 'Tidak terdeteksi'}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] pb-1 border-b border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400 font-semibold">Email Wajib (Owner):</span>
                    <span className="font-mono font-bold text-red-600 dark:text-red-400">{OWNER_EMAIL}</span>
                  </div>

                  {isOwnerEmail ? (
                    <p className="text-slate-600 dark:text-slate-300 pt-1 leading-relaxed">
                      Apakah Anda yakin ingin mengisi ulang database Firestore dengan data contoh demo {appSettings.namaUsaha}?
                      Dokumen demo akan diberi tanda <code className="bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded font-mono">isDemo: true</code> dan hanya dapat dihapus oleh Owner.
                    </p>
                  ) : (
                    <div className="p-2.5 bg-red-100/80 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-red-800 dark:text-red-200 rounded-xl font-bold text-center">
                      Akses Ditolak: Hanya akun dengan email <strong>{OWNER_EMAIL}</strong> yang berhak menjalankan reset data demo.
                    </div>
                  )}
                </div>
              )}

              <div className="flex gap-2 justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setShowFooterResetModal(false)}
                  disabled={isResettingFooter}
                  className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs cursor-pointer transition"
                >
                  {footerResetMsg ? 'Tutup' : 'Batal'}
                </button>
                {!footerResetMsg && isOwnerEmail && (
                  <button
                    type="button"
                    onClick={handleExecuteFooterReset}
                    disabled={isResettingFooter}
                    className="flex-1 py-2.5 px-4 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-extrabold rounded-xl text-xs cursor-pointer shadow-md transition flex items-center justify-center gap-1.5"
                  >
                    {isResettingFooter ? 'Mereset Data...' : 'Ya, Reset Sekarang'}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* FULL RESET TOTAL MODAL (Owner Total Reset) */}
      {currentUser && (
        <ResetTotalModal
          isOpen={showFullResetModal}
          onClose={() => setShowFullResetModal(false)}
          userEmail={currentUser.email || (isOwnerRole(currentUser.jabatan) ? OWNER_EMAIL : '')}
          isOwner={isOwnerRole(currentUser.jabatan)}
          onExecuteReset={handleExecuteFullReset}
          dataCounts={{
            pesanan: transaksiList.length,
            pengeluaran: pengeluaranList.length,
            permintaanStokCabang: permintaanList.length + Object.keys(stokCabang).length,
            suratJalan: suratJalanList.length,
            absensi: absensiList.length,
            bukaTutupToko: Object.keys(tokoState).length,
            laporan: laporanHarianList.length + auditLogList.length,
            bahanBakuDc: bahanBakuList.length,
            katalogMenu: katalogList.length,
            dataCabang: dataCabangList.length,
            dataKaryawan: karyawanList.filter(
              (k) =>
                k.id !== 'usr-0' &&
                !isOwnerRole(k.jabatan) &&
                (!k.email || k.email.toLowerCase() !== OWNER_EMAIL.toLowerCase())
            ).length,
          }}
        />
      )}

      {/* FLOATING SUCCESS TOAST NOTIFICATION */}
      {resetToastMessage && (
        <div className="fixed bottom-6 right-6 z-50 max-w-md bg-slate-900 text-white p-4 rounded-2xl shadow-2xl border-2 border-emerald-500 flex items-start gap-3 animate-in slide-in-from-bottom duration-300 no-print">
          <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-extrabold text-white">Full Reset Berhasil!</div>
            <div className="text-slate-300">{resetToastMessage}</div>
          </div>
          <button
            onClick={() => setResetToastMessage(null)}
            className="text-slate-400 hover:text-white p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* GLOBAL APP FEEDBACK TOAST */}
      {appToast && (
        <div
          className={`fixed bottom-6 left-6 z-[70] max-w-md p-4 rounded-2xl shadow-2xl border-2 flex items-start gap-3 no-print ${
            appToast.type === 'error'
              ? 'bg-red-950 text-red-100 border-red-500'
              : appToast.type === 'success'
              ? 'bg-emerald-950 text-emerald-100 border-emerald-500'
              : 'bg-slate-900 text-slate-100 border-amber-500'
          }`}
        >
          {appToast.type === 'error' || appToast.type === 'info' ? (
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          )}
          <div className="text-xs font-semibold leading-relaxed flex-1">
            {appToast.message}
          </div>
          <button
            type="button"
            onClick={() => setAppToast(null)}
            className="opacity-70 hover:opacity-100 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
