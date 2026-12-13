import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  getDoc,
  getDocFromServer,
  getDocs,
  writeBatch,
  deleteField,
} from 'firebase/firestore';
import {
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
} from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import { db, storage, handleFirestoreError, OperationType } from '../firebase';
import {
  DataCabang,
  KatalogMenu,
  Karyawan,
  BahanBaku,
  StokCabangMap,
  AllTokoState,
  Transaksi,
  PengeluaranToko,
  Absensi,
  SuratJalan,
  PermintaanBarang,
  LaporanHarian,
  AuditLog,
  TokoState,
  PengaturanOff,
  MenuCabang,
  GajiKaryawanSetting,
  AppSettings,
  ManifestSettings,
  SplashSettings,
  SetoranToko,
  ReturBahanBaku,
  OWNER_EMAIL,
  FullResetOptions,
  FullResetResult,
} from '../types';
import { normalizeAppSettings } from '../utils/theme';
import { normalizeManifestSettings } from '../utils/manifestSettings';
import { parseSplashSettingsDoc } from '../utils/splashSettings';
import { prepareManifestIconAsset } from '../utils/storage';
import {
  INITIAL_DATA_CABANG,
  INITIAL_KATALOG,
  INITIAL_KARYAWAN,
  INITIAL_BAHAN_BAKU,
  INITIAL_STOK_CABANG,
  INITIAL_TOKO_STATE,
  buildInitialTransaksi,
  INITIAL_PERMINTAAN,
  INITIAL_SURAT_JALAN,
  INITIAL_ABSENSI,
  INITIAL_LAPORAN_HARIAN,
  INITIAL_AUDIT_LOG,
  INITIAL_PENGELUARAN,
} from '../data/initialData';

// Firestore collection names
export const FIRESTORE_COLLECTIONS = {
  BRANCHES: 'branches',
  CABANG: 'branches',
  KATALOG: 'katalog',
  KARYAWAN: 'karyawan',
  BAHAN_BAKU: 'bahanBaku',
  STOK_CABANG: 'stokCabang',
  STATUS_TOKO: 'statusToko',
  TRANSAKSI: 'transaksi',
  PENGELUARAN: 'pengeluaran',
  ABSENSI: 'absensi',
  PENGATURAN_OFF: 'pengaturan_off',
  PENGATURAN_GAJI: 'pengaturan_gaji',
  MENU_CABANG: 'menu_cabang',
  PENGATURAN_APLIKASI: 'pengaturan_aplikasi',
  SETTINGS: 'settings',
  SURAT_JALAN: 'suratJalan',
  PERMINTAAN: 'permintaan',
  LAPORAN_HARIAN: 'laporanHarian',
  AUDIT_LOG: 'auditLog',
  SETORAN_TOKO: 'setoranToko',
  RETUR_BAHAN: 'returBahan',
};

/**
 * Auto-seeding otomatis saat aplikasi dibuka dimatikan permanen (Sesuai instruksi).
 * Fungsi ini HANYA mengeksekusi jika dipanggil secara manual dari tombol 'Reset Data Demo' di Pengaturan oleh Owner.
 */
export async function seedInitialFirestoreDataIfEmpty(force = false, callerEmail?: string): Promise<boolean> {
  if (!force) {
    // AUTO-SEED MATI PERMANEN. Tidak pernah mengisi data otomatis saat app dibuka/refresh/publish.
    return false;
  }
  return (await resetToDemoDataInFirestore(callerEmail)).success;
}

export async function resetToDemoDataInFirestore(callerEmail?: string): Promise<{ success: boolean; message: string }> {
  try {
    const emailToCheck = (callerEmail || '').trim().toLowerCase();
    if (emailToCheck !== OWNER_EMAIL.toLowerCase()) {
      console.warn(`Unauthorized reset attempt by email: "${emailToCheck}". Expected: "${OWNER_EMAIL}"`);
      return {
        success: false,
        message: `Akses Ditolak: Fungsi reset hanya bisa dijalankan jika user.email == ${OWNER_EMAIL}. Akun saat ini: ${emailToCheck || '(tidak terdaftar email)'}.`,
      };
    }

    console.log(`Security check passed for Owner (${emailToCheck}). Seeding demo data with isDemo=true into Firestore...`);
    const batch = writeBatch(db);

    // 1. Branches
    INITIAL_DATA_CABANG.forEach((c) => {
      const branchId = c.branchId || c.id;
      const ref = doc(db, FIRESTORE_COLLECTIONS.BRANCHES, branchId);
      batch.set(ref, sanitizeForFirestore({
        ...c,
        id: branchId,
        branchId,
        name: c.nama,
        isDemo: true,
      }));
    });

    // 2. Katalog
    INITIAL_KATALOG.forEach((k) => {
      const ref = doc(db, FIRESTORE_COLLECTIONS.KATALOG, k.id);
      batch.set(ref, sanitizeForFirestore({ ...k, isDemo: true }));
    });

    // 3. Karyawan
    INITIAL_KARYAWAN.forEach((k) => {
      const ref = doc(db, FIRESTORE_COLLECTIONS.KARYAWAN, k.id);
      batch.set(ref, sanitizeForFirestore({ ...k, isDemo: true }));
    });

    // 4. Bahan Baku
    INITIAL_BAHAN_BAKU.forEach((b) => {
      const ref = doc(db, FIRESTORE_COLLECTIONS.BAHAN_BAKU, b.id);
      batch.set(ref, sanitizeForFirestore({ ...b, isDemo: true }));
    });

    // 5. Stok Cabang
    Object.entries(INITIAL_STOK_CABANG).forEach(([cabangName, stok]) => {
      const safeId = encodeURIComponent(cabangName);
      const ref = doc(db, FIRESTORE_COLLECTIONS.STOK_CABANG, safeId);
      batch.set(ref, sanitizeForFirestore({ cabang: cabangName, stok, isDemo: true }));
    });

    // 6. Status Toko
    Object.entries(INITIAL_TOKO_STATE).forEach(([cabangName, state]) => {
      const safeId = encodeURIComponent(cabangName);
      const ref = doc(db, FIRESTORE_COLLECTIONS.STATUS_TOKO, safeId);
      batch.set(ref, sanitizeForFirestore({ cabang: cabangName, ...state, isDemo: true }));
    });

    // 7. Transaksi (generated fresh relative to today)
    buildInitialTransaksi().forEach((t) => {
      const ref = doc(db, FIRESTORE_COLLECTIONS.TRANSAKSI, t.id);
      batch.set(ref, sanitizeForFirestore({ ...t, isDemo: true }));
    });

    // 8. Pengeluaran
    INITIAL_PENGELUARAN.forEach((p) => {
      const ref = doc(db, FIRESTORE_COLLECTIONS.PENGELUARAN, p.id);
      batch.set(ref, sanitizeForFirestore({ ...p, isDemo: true }));
    });

    // 9. Absensi
    INITIAL_ABSENSI.forEach((a) => {
      const ref = doc(db, FIRESTORE_COLLECTIONS.ABSENSI, a.id);
      batch.set(ref, sanitizeForFirestore({ ...a, isDemo: true }));
    });

    // 10. Surat Jalan
    INITIAL_SURAT_JALAN.forEach((sj) => {
      const ref = doc(db, FIRESTORE_COLLECTIONS.SURAT_JALAN, sj.id);
      batch.set(ref, sanitizeForFirestore({ ...sj, isDemo: true }));
    });

    // 11. Permintaan
    INITIAL_PERMINTAAN.forEach((req) => {
      const ref = doc(db, FIRESTORE_COLLECTIONS.PERMINTAAN, req.id);
      batch.set(ref, sanitizeForFirestore({ ...req, isDemo: true }));
    });

    // 12. Laporan Harian
    INITIAL_LAPORAN_HARIAN.forEach((lap) => {
      const ref = doc(db, FIRESTORE_COLLECTIONS.LAPORAN_HARIAN, lap.id);
      batch.set(ref, sanitizeForFirestore({ ...lap, isDemo: true }));
    });

    // 13. Audit Log
    INITIAL_AUDIT_LOG.forEach((log) => {
      const ref = doc(db, FIRESTORE_COLLECTIONS.AUDIT_LOG, log.id);
      batch.set(ref, sanitizeForFirestore({ ...log, isDemo: true }));
    });

    await batch.commit();
    console.log('Seeding initial data into Firestore complete with isDemo=true!');
    return { success: true, message: 'Data demo berhasil di-reset ke Firestore.' };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed');
    return { success: false, message: 'Gagal mereset data demo ke Firestore.' };
  }
}

/**
 * Helper: Menghapus seluruh dokumen dalam collection menggunakan writeBatch dalam kelipatan 400 dokumen
 * Menjamin tidak melebihi limit 500 operasi Firestore per batch.
 */
async function deleteCollectionInBatches(
  collectionName: string,
  filterFn?: (docData: any, docId: string) => boolean
): Promise<number> {
  let count = 0;
  try {
    const colRef = collection(db, collectionName);
    const snap = await getDocs(colRef);
    if (snap.empty) {
      console.log(`Menghapus collection ${collectionName}: 0 dokumen`);
      return 0;
    }

    const docsToDelete = snap.docs.filter((d) => {
      if (!filterFn) return true;
      return filterFn(d.data(), d.id);
    });

    console.log(`Menghapus collection ${collectionName}: ${docsToDelete.length} dokumen`);

    const CHUNK_SIZE = 400;
    for (let i = 0; i < docsToDelete.length; i += CHUNK_SIZE) {
      const chunk = docsToDelete.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const d of chunk) {
        batch.delete(d.ref);
      }
      await batch.commit();
      count += chunk.length;
    }
  } catch (err) {
    console.warn(`Gagal menghapus dokumen dari collection ${collectionName}:`, err);
  }
  return count;
}

/**
 * FUNGSI FULL RESET TOTAL:
 * Menghapus data trial/uji coba berdasarkan kategori yang dicentang oleh Owner.
 * Menjamin akun Owner dan konfigurasi toko tidak terhapus.
 */
export async function executeFullResetInFirestore(
  options: FullResetOptions,
  callerEmail?: string
): Promise<FullResetResult> {
  const emailToCheck = (callerEmail || '').trim().toLowerCase();
  if (emailToCheck !== OWNER_EMAIL.toLowerCase()) {
    console.warn(`Akses ditolak: Full reset hanya diizinkan untuk email ${OWNER_EMAIL}. Akun saat ini: ${emailToCheck || 'anonim'}`);
    return {
      success: false,
      totalDeleted: 0,
      collectionCount: 0,
      message: `Akses Ditolak: Hanya akun Owner (${OWNER_EMAIL}) yang berhak menjalankan Full Reset Total.`,
      affectedCategories: [],
    };
  }

  let totalDeleted = 0;
  const affectedCollections: string[] = [];
  const affectedCategories: string[] = [];

  try {
    // 1. Pesanan
    if (options.pesanan) {
      affectedCategories.push('Pesanan');
      const collectionsToClean = ['transaksi', 'orders', 'pesanan', 'transactions', 'sales'];
      for (const col of collectionsToClean) {
        const deleted = await deleteCollectionInBatches(col);
        if (deleted > 0) {
          totalDeleted += deleted;
          if (!affectedCollections.includes(col)) affectedCollections.push(col);
        }
      }
    }

    // 2. Pengeluaran Toko
    if (options.pengeluaran) {
      affectedCategories.push('Pengeluaran Toko');
      const collectionsToClean = ['pengeluaran'];
      for (const col of collectionsToClean) {
        const deleted = await deleteCollectionInBatches(col);
        if (deleted > 0) {
          totalDeleted += deleted;
          if (!affectedCollections.includes(col)) affectedCollections.push(col);
        }
      }
    }

    // 3. Permintaan & Stock Cabang
    if (options.permintaanStokCabang) {
      affectedCategories.push('Permintaan & Stock Cabang');
      const collectionsToClean = ['permintaan', 'stokCabang', 'stocks', 'returBahan'];
      for (const col of collectionsToClean) {
        const deleted = await deleteCollectionInBatches(col);
        if (deleted > 0) {
          totalDeleted += deleted;
          if (!affectedCollections.includes(col)) affectedCollections.push(col);
        }
      }
    }

    // 4. Surat Jalan DC
    if (options.suratJalan) {
      affectedCategories.push('Surat Jalan DC');
      const collectionsToClean = ['suratJalan'];
      for (const col of collectionsToClean) {
        const deleted = await deleteCollectionInBatches(col);
        if (deleted > 0) {
          totalDeleted += deleted;
          if (!affectedCollections.includes(col)) affectedCollections.push(col);
        }
      }
    }

    // 5. Absensi
    if (options.absensi) {
      affectedCategories.push('Absensi');
      const collectionsToClean = ['absensi'];
      for (const col of collectionsToClean) {
        const deleted = await deleteCollectionInBatches(col);
        if (deleted > 0) {
          totalDeleted += deleted;
          if (!affectedCollections.includes(col)) affectedCollections.push(col);
        }
      }
    }

    // 6. Buka/Tutup Toko
    if (options.bukaTutupToko) {
      affectedCategories.push('Buka/Tutup Toko');
      const collectionsToClean = ['statusToko'];
      for (const col of collectionsToClean) {
        const deleted = await deleteCollectionInBatches(col);
        if (deleted > 0) {
          totalDeleted += deleted;
          if (!affectedCollections.includes(col)) affectedCollections.push(col);
        }
      }
    }

    // 7. Laporan
    if (options.laporan) {
      affectedCategories.push('Laporan');
      const collectionsToClean = [
        'laporanHarian',
        'auditLog',
        'divoid',
        'dibatalkan',
        'logs',
        'reports',
      ];
      for (const col of collectionsToClean) {
        const deleted = await deleteCollectionInBatches(col);
        if (deleted > 0) {
          totalDeleted += deleted;
          if (!affectedCollections.includes(col)) affectedCollections.push(col);
        }
      }
    }

    // 8. Bahan Baku & DC
    if (options.bahanBakuDc) {
      affectedCategories.push('Bahan Baku & DC');
      const collectionsToClean = ['bahanBaku', 'ingredients', 'bahan', 'returBahan'];
      for (const col of collectionsToClean) {
        const deleted = await deleteCollectionInBatches(col);
        if (deleted > 0) {
          totalDeleted += deleted;
          if (!affectedCollections.includes(col)) affectedCollections.push(col);
        }
      }
    }

    // 9. Katalog Menu
    if (options.katalogMenu) {
      affectedCategories.push('Katalog Menu');
      const collectionsToClean = ['katalog', 'menus', 'products', 'categories'];
      for (const col of collectionsToClean) {
        const deleted = await deleteCollectionInBatches(col);
        if (deleted > 0) {
          totalDeleted += deleted;
          if (!affectedCollections.includes(col)) affectedCollections.push(col);
        }
      }
    }

    // 10. Data Cabang
    if (options.dataCabang) {
      affectedCategories.push('Data Cabang');
      const collectionsToClean = ['branches', 'cabang', 'dataCabang'];
      for (const col of collectionsToClean) {
        const deleted = await deleteCollectionInBatches(col);
        if (deleted > 0) {
          totalDeleted += deleted;
          if (!affectedCollections.includes(col)) affectedCollections.push(col);
        }
      }
    }

    // 11. Data Karyawan (jangan hapus Owner)
    // KECUALI: JANGAN HAPUS akun Owner (Rizal Maulana, usr-0, jabatan Owner, email OWNER_EMAIL)
    if (options.dataKaryawan) {
      affectedCategories.push('Data Karyawan');
      const collectionsToClean = ['karyawan', 'employees'];
      for (const col of collectionsToClean) {
        const deleted = await deleteCollectionInBatches(col, (data, docId) => {
          const jab = String(data?.jabatan || '').trim().toLowerCase();
          const rol = String(data?.role || '').trim().toLowerCase();
          const isOwnerDoc =
            docId === 'usr-0' ||
            jab === 'owner' ||
            rol === 'owner' ||
            (data?.email && String(data.email).toLowerCase() === OWNER_EMAIL.toLowerCase());
          return !isOwnerDoc; // Hanya hapus jika BUKAN akun Owner
        });
        if (deleted > 0) {
          totalDeleted += deleted;
          if (!affectedCollections.includes(col)) affectedCollections.push(col);
        }
      }
    }

    console.log(`FULL RESET SELESAI: ${totalDeleted} dokumen dihapus dari ${affectedCollections.length} koleksi.`);
    return {
      success: true,
      totalDeleted,
      collectionCount: affectedCollections.length,
      message: `${totalDeleted} data trial berhasil dihapus di ${affectedCollections.length || 1} koleksi (${affectedCategories.join(', ')}).`,
      affectedCategories,
    };
  } catch (error: any) {
    console.error('Error saat menjalankan full reset:', error);
    return {
      success: false,
      totalDeleted,
      collectionCount: affectedCollections.length,
      message: `Gagal menjalankan reset: ${error?.message || String(error)}`,
      affectedCategories,
    };
  }
}

/**
 * FUNGSI HAPUS CEPAT: CUMA PESANAN
 */
export async function executeQuickOrdersReset(callerEmail?: string): Promise<FullResetResult> {
  return executeFullResetInFirestore(
    {
      pesanan: true,
      pengeluaran: false,
      permintaanStokCabang: false,
      suratJalan: false,
      absensi: false,
      bukaTutupToko: false,
      laporan: false,
      bahanBakuDc: false,
      katalogMenu: false,
      dataCabang: false,
      dataKaryawan: false,
    },
    callerEmail
  );
}

function decodeFirestoreRestValue(val: any): any {
  if (!val || typeof val !== 'object') return val;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('stringValue' in val) return String(val.stringValue);
  if ('timestampValue' in val) return String(val.timestampValue);
  if ('referenceValue' in val) return String(val.referenceValue);
  if ('bytesValue' in val) return val.bytesValue;
  if ('arrayValue' in val) {
    const values = val.arrayValue?.values;
    return Array.isArray(values) ? values.map(decodeFirestoreRestValue) : [];
  }
  if ('mapValue' in val) {
    return decodeFirestoreRestFields(val.mapValue?.fields || {});
  }
  return null;
}

function decodeFirestoreRestFields(fields: Record<string, any> | undefined): Record<string, any> {
  const result: Record<string, any> = {};
  if (!fields) return result;
  for (const [k, v] of Object.entries(fields)) {
    result[k] = decodeFirestoreRestValue(v);
  }
  return result;
}

async function fetchCollectionViaRest(collectionId: string): Promise<Array<{ id: string; data: Record<string, any> }>> {
  const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents:runQuery?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`REST runQuery ${collectionId} failed (${res.status})`);
    }
    const rows = await res.json();
    if (!Array.isArray(rows)) return [];
    const docs: Array<{ id: string; data: Record<string, any> }> = [];
    for (const row of rows) {
      if (row?.document?.name) {
        const id = String(row.document.name).split('/').pop() || '';
        docs.push({
          id,
          data: decodeFirestoreRestFields(row.document.fields),
        });
      }
    }
    return docs;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Realtime Subscriptions
 */
export function subscribeToRealtimeFirestore(callbacks: {
  onCabang: (list: DataCabang[]) => void;
  onKatalog: (list: KatalogMenu[]) => void;
  onKaryawan: (list: Karyawan[]) => void;
  onBahanBaku: (list: BahanBaku[]) => void;
  onStokCabang: (map: StokCabangMap) => void;
  onStatusToko: (state: AllTokoState) => void;
  onTransaksi: (list: Transaksi[]) => void;
  onPengeluaran: (list: PengeluaranToko[]) => void;
  onAbsensi: (list: Absensi[]) => void;
  onPengaturanOff?: (list: PengaturanOff[]) => void;
  onPengaturanGaji?: (map: Record<string, GajiKaryawanSetting>) => void;
  onMenuCabang?: (list: MenuCabang[]) => void;
  onAppSettings?: (settings: AppSettings) => void;
  onManifestSettings?: (settings: ManifestSettings) => void;
  onSuratJalan: (list: SuratJalan[]) => void;
  onPermintaan: (list: PermintaanBarang[]) => void;
  onLaporanHarian: (list: LaporanHarian[]) => void;
  onAuditLog: (list: AuditLog[]) => void;
  onSetoranToko?: (list: SetoranToko[]) => void;
  onReturBahan?: (list: ReturBahanBaku[]) => void;
}): () => void {
  const unsubscribers: (() => void)[] = [];
  let isDisposed = false;
  let hasServerSync = false;
  const serverSyncedCollections = new Set<string>();
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

  const markServerSync = (colName: string, fromCache: boolean) => {
    if (!fromCache) {
      serverSyncedCollections.add(colName);
      if (!hasServerSync) {
        hasServerSync = true;
        if (fallbackTimer) {
          clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
      }
    }
  };

  const mapBranches = (rows: Array<{ id: string; data: Record<string, any> }>) =>
    rows.map(({ id, data }) => {
      const branchId = data.branchId || data.id || id;
      const branchName = data.nama || data.name || '';
      return {
        ...data,
        id: branchId,
        branchId,
        nama: branchName,
        name: branchName,
      } as DataCabang;
    });

  const mapStokCabang = (rows: Array<{ data: Record<string, any> }>) => {
    const map: StokCabangMap = {};
    rows.forEach(({ data }) => {
      if (data.cabang && data.stok) {
        map[data.cabang] = data.stok;
      }
    });
    return map;
  };

  const mapStatusToko = (rows: Array<{ id?: string; data: Record<string, any> }>) => {
    const state: AllTokoState = {};
    rows.forEach(({ id, data }) => {
      const cabangName =
        data.cabang || (id ? decodeURIComponent(id) : '');
      if (cabangName) {
        state[cabangName] = {
          status: data.status || 'Belum Buka',
          jamBuka: data.jamBuka,
          jamTutup: data.jamTutup,
          kasirNama: data.kasirNama,
          modalAwal: data.modalAwal,
          terakhirUpdate: data.terakhirUpdate,
          terakhirTutupTanggal: data.terakhirTutupTanggal,
          sudahTutupHariIni: data.sudahTutupHariIni,
          shiftStatus: data.shiftStatus,
          activeShift: data.activeShift ?? null,
          shiftHistory: Array.isArray(data.shiftHistory) ? data.shiftHistory : [],
        };
      }
    });
    return state;
  };

  // Fallback REST recovery if WebChannel has not synced from server within 2.5 seconds
  fallbackTimer = setTimeout(() => {
    if (isDisposed || hasServerSync || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return;
    }

    void (async () => {
      const jobs: Array<{ col: string; apply: (rows: Array<{ id: string; data: Record<string, any> }>) => void }> = [
        { col: FIRESTORE_COLLECTIONS.BRANCHES, apply: (rows) => callbacks.onCabang(mapBranches(rows)) },
        { col: FIRESTORE_COLLECTIONS.KATALOG, apply: (rows) => callbacks.onKatalog(rows.map((r) => r.data as KatalogMenu)) },
        { col: FIRESTORE_COLLECTIONS.KARYAWAN, apply: (rows) => callbacks.onKaryawan(rows.map((r) => r.data as Karyawan)) },
        { col: FIRESTORE_COLLECTIONS.BAHAN_BAKU, apply: (rows) => callbacks.onBahanBaku(rows.map((r) => r.data as BahanBaku)) },
        { col: FIRESTORE_COLLECTIONS.STOK_CABANG, apply: (rows) => callbacks.onStokCabang(mapStokCabang(rows)) },
        { col: FIRESTORE_COLLECTIONS.STATUS_TOKO, apply: (rows) => callbacks.onStatusToko(mapStatusToko(rows)) },
        { col: FIRESTORE_COLLECTIONS.TRANSAKSI, apply: (rows) => callbacks.onTransaksi(rows.map((r) => r.data as Transaksi)) },
        { col: FIRESTORE_COLLECTIONS.PENGELUARAN, apply: (rows) => callbacks.onPengeluaran(rows.map((r) => r.data as PengeluaranToko)) },
        { col: FIRESTORE_COLLECTIONS.ABSENSI, apply: (rows) => callbacks.onAbsensi(rows.map((r) => r.data as Absensi)) },
        { col: FIRESTORE_COLLECTIONS.PENGATURAN_OFF, apply: (rows) => callbacks.onPengaturanOff?.(rows.map((r) => r.data as PengaturanOff)) },
        ...(callbacks.onPengaturanGaji
          ? [{
              col: FIRESTORE_COLLECTIONS.PENGATURAN_GAJI,
              apply: (rows: Array<{ id: string; data: Record<string, any> }>) => {
                const map: Record<string, GajiKaryawanSetting> = {};
                rows.forEach(({ id, data }) => {
                  const setting = data as GajiKaryawanSetting;
                  map[setting.karyawanId || id] = setting;
                });
                callbacks.onPengaturanGaji?.(map);
              },
            }]
          : []),
        { col: FIRESTORE_COLLECTIONS.MENU_CABANG, apply: (rows) => callbacks.onMenuCabang?.(rows.map((r) => r.data as MenuCabang)) },
        ...(callbacks.onAppSettings
          ? [{
              col: FIRESTORE_COLLECTIONS.PENGATURAN_APLIKASI,
              apply: (rows: Array<{ id: string; data: Record<string, any> }>) => {
                const brandingRow = rows.find((r) => r.id === 'branding') || rows[0];
                if (brandingRow?.data) {
                  callbacks.onAppSettings?.(normalizeAppSettings(brandingRow.data as Partial<AppSettings>));
                }
              },
            }]
          : []),
        ...(callbacks.onManifestSettings
          ? [{
              col: FIRESTORE_COLLECTIONS.SETTINGS,
              apply: (rows: Array<{ id: string; data: Record<string, any> }>) => {
                const manifestRow = rows.find((r) => r.id === 'manifest');
                if (manifestRow?.data) {
                  callbacks.onManifestSettings?.(normalizeManifestSettings(manifestRow.data as Partial<ManifestSettings>));
                }
              },
            }]
          : []),
        { col: FIRESTORE_COLLECTIONS.SURAT_JALAN, apply: (rows) => callbacks.onSuratJalan(rows.map((r) => r.data as SuratJalan)) },
        { col: FIRESTORE_COLLECTIONS.PERMINTAAN, apply: (rows) => callbacks.onPermintaan(rows.map((r) => r.data as PermintaanBarang)) },
        { col: FIRESTORE_COLLECTIONS.LAPORAN_HARIAN, apply: (rows) => callbacks.onLaporanHarian(rows.map((r) => r.data as LaporanHarian)) },
        { col: FIRESTORE_COLLECTIONS.AUDIT_LOG, apply: (rows) => callbacks.onAuditLog(rows.map((r) => r.data as AuditLog)) },
        ...(callbacks.onSetoranToko
          ? [{ col: FIRESTORE_COLLECTIONS.SETORAN_TOKO, apply: (rows: Array<{ id: string; data: Record<string, any> }>) => callbacks.onSetoranToko?.(rows.map((r) => r.data as SetoranToko)) }]
          : []),
        ...(callbacks.onReturBahan
          ? [{ col: FIRESTORE_COLLECTIONS.RETUR_BAHAN, apply: (rows: Array<{ id: string; data: Record<string, any> }>) => callbacks.onReturBahan?.(rows.map((r) => r.data as ReturBahanBaku)) }]
          : []),
      ];

      await Promise.allSettled(
        jobs.map(async (job) => {
          if (isDisposed || serverSyncedCollections.has(job.col)) return;
          const rows = await fetchCollectionViaRest(job.col);
          if (!isDisposed && !serverSyncedCollections.has(job.col)) {
            job.apply(rows);
          }
        })
      );
    })();
  }, 2500);

  // 1. Branches (Firestore collection `branches` berdasarkan `branchId`)
  unsubscribers.push(
    onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.BRANCHES),
      (snap) => {
        markServerSync(FIRESTORE_COLLECTIONS.BRANCHES, snap.metadata.fromCache);
        const items = mapBranches(snap.docs.map((d) => ({ id: d.id, data: d.data() })));
        callbacks.onCabang(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.BRANCHES)
    )
  );

  // 2. Katalog
  unsubscribers.push(
    onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.KATALOG),
      (snap) => {
        markServerSync(FIRESTORE_COLLECTIONS.KATALOG, snap.metadata.fromCache);
        const items = snap.docs.map((d) => d.data() as KatalogMenu);
        callbacks.onKatalog(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.KATALOG)
    )
  );

  // 3. Karyawan
  unsubscribers.push(
    onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.KARYAWAN),
      (snap) => {
        markServerSync(FIRESTORE_COLLECTIONS.KARYAWAN, snap.metadata.fromCache);
        const items = snap.docs.map((d) => d.data() as Karyawan);
        callbacks.onKaryawan(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.KARYAWAN)
    )
  );

  // 4. Bahan Baku
  unsubscribers.push(
    onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.BAHAN_BAKU),
      (snap) => {
        markServerSync(FIRESTORE_COLLECTIONS.BAHAN_BAKU, snap.metadata.fromCache);
        const items = snap.docs.map((d) => d.data() as BahanBaku);
        callbacks.onBahanBaku(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.BAHAN_BAKU)
    )
  );

  // 5. Stok Cabang
  unsubscribers.push(
    onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.STOK_CABANG),
      (snap) => {
        markServerSync(FIRESTORE_COLLECTIONS.STOK_CABANG, snap.metadata.fromCache);
        const map = mapStokCabang(snap.docs.map((d) => ({ data: d.data() })));
        callbacks.onStokCabang(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.STOK_CABANG)
    )
  );

  // 6. Status Toko
  unsubscribers.push(
    onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.STATUS_TOKO),
      (snap) => {
        markServerSync(FIRESTORE_COLLECTIONS.STATUS_TOKO, snap.metadata.fromCache);
        const state = mapStatusToko(snap.docs.map((d) => ({ id: d.id, data: d.data() })));
        callbacks.onStatusToko(state);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.STATUS_TOKO)
    )
  );

  // 7. Transaksi
  unsubscribers.push(
    onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.TRANSAKSI),
      (snap) => {
        markServerSync(FIRESTORE_COLLECTIONS.TRANSAKSI, snap.metadata.fromCache);
        const items = snap.docs.map((d) => d.data() as Transaksi);
        callbacks.onTransaksi(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.TRANSAKSI)
    )
  );

  // 8. Pengeluaran
  unsubscribers.push(
    onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.PENGELUARAN),
      (snap) => {
        markServerSync(FIRESTORE_COLLECTIONS.PENGELUARAN, snap.metadata.fromCache);
        const items = snap.docs.map((d) => d.data() as PengeluaranToko);
        callbacks.onPengeluaran(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.PENGELUARAN)
    )
  );

  // 9. Absensi
  unsubscribers.push(
    onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.ABSENSI),
      (snap) => {
        markServerSync(FIRESTORE_COLLECTIONS.ABSENSI, snap.metadata.fromCache);
        const items = snap.docs.map((d) => d.data() as Absensi);
        callbacks.onAbsensi(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.ABSENSI)
    )
  );

  // 9b. Pengaturan Off
  unsubscribers.push(
    onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.PENGATURAN_OFF),
      (snap) => {
        markServerSync(FIRESTORE_COLLECTIONS.PENGATURAN_OFF, snap.metadata.fromCache);
        const items = snap.docs.map((d) => d.data() as PengaturanOff);
        if (callbacks.onPengaturanOff) callbacks.onPengaturanOff(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.PENGATURAN_OFF)
    )
  );

  // 9c. Menu Cabang
  unsubscribers.push(
    onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.MENU_CABANG),
      (snap) => {
        markServerSync(FIRESTORE_COLLECTIONS.MENU_CABANG, snap.metadata.fromCache);
        const items = snap.docs.map((d) => d.data() as MenuCabang);
        if (callbacks.onMenuCabang) callbacks.onMenuCabang(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.MENU_CABANG)
    )
  );

  // 9d. Pengaturan Gaji (optional)
  if (callbacks.onPengaturanGaji) {
    unsubscribers.push(
      onSnapshot(
        collection(db, FIRESTORE_COLLECTIONS.PENGATURAN_GAJI),
        (snap) => {
          markServerSync(FIRESTORE_COLLECTIONS.PENGATURAN_GAJI, snap.metadata.fromCache);
          const map: Record<string, GajiKaryawanSetting> = {};
          snap.docs.forEach((d) => {
            const data = d.data() as GajiKaryawanSetting;
            map[data.karyawanId || d.id] = data;
          });
          callbacks.onPengaturanGaji?.(map);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.PENGATURAN_GAJI)
      )
    );
  }

  // 9e. Pengaturan Aplikasi (Logo, Nama Usaha, Tema)
  if (callbacks.onAppSettings) {
    unsubscribers.push(
      onSnapshot(
        collection(db, FIRESTORE_COLLECTIONS.PENGATURAN_APLIKASI),
        (snap) => {
          markServerSync(FIRESTORE_COLLECTIONS.PENGATURAN_APLIKASI, snap.metadata.fromCache);
          if (snap.empty) return;
          const brandingDoc = snap.docs.find((d) => d.id === 'branding') || snap.docs[0];
          if (brandingDoc) {
            callbacks.onAppSettings?.(normalizeAppSettings(brandingDoc.data() as Partial<AppSettings>));
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.PENGATURAN_APLIKASI)
      )
    );
  }

  // 10. Surat Jalan
  unsubscribers.push(
    onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.SURAT_JALAN),
      (snap) => {
        markServerSync(FIRESTORE_COLLECTIONS.SURAT_JALAN, snap.metadata.fromCache);
        const items = snap.docs.map((d) => d.data() as SuratJalan);
        callbacks.onSuratJalan(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.SURAT_JALAN)
    )
  );

  // 11. Permintaan
  unsubscribers.push(
    onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.PERMINTAAN),
      (snap) => {
        markServerSync(FIRESTORE_COLLECTIONS.PERMINTAAN, snap.metadata.fromCache);
        const items = snap.docs.map((d) => d.data() as PermintaanBarang);
        callbacks.onPermintaan(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.PERMINTAAN)
    )
  );

  // 12. Laporan Harian
  unsubscribers.push(
    onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.LAPORAN_HARIAN),
      (snap) => {
        markServerSync(FIRESTORE_COLLECTIONS.LAPORAN_HARIAN, snap.metadata.fromCache);
        const items = snap.docs.map((d) => d.data() as LaporanHarian);
        callbacks.onLaporanHarian(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.LAPORAN_HARIAN)
    )
  );

  // 13. Audit Log
  unsubscribers.push(
    onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.AUDIT_LOG),
      (snap) => {
        markServerSync(FIRESTORE_COLLECTIONS.AUDIT_LOG, snap.metadata.fromCache);
        const items = snap.docs.map((d) => d.data() as AuditLog);
        callbacks.onAuditLog(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.AUDIT_LOG)
    )
  );

  // 14. Setoran Toko (optional)
  if (callbacks.onSetoranToko) {
    unsubscribers.push(
      onSnapshot(
        collection(db, FIRESTORE_COLLECTIONS.SETORAN_TOKO),
        (snap) => {
          markServerSync(FIRESTORE_COLLECTIONS.SETORAN_TOKO, snap.metadata.fromCache);
          const items = snap.docs.map((d) => d.data() as SetoranToko);
          callbacks.onSetoranToko?.(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.SETORAN_TOKO)
      )
    );
  }

  // 14b. Retur Bahan Baku (optional)
  if (callbacks.onReturBahan) {
    unsubscribers.push(
      onSnapshot(
        collection(db, FIRESTORE_COLLECTIONS.RETUR_BAHAN),
        (snap) => {
          markServerSync(FIRESTORE_COLLECTIONS.RETUR_BAHAN, snap.metadata.fromCache);
          const items = snap.docs.map((d) => d.data() as ReturBahanBaku);
          callbacks.onReturBahan?.(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.RETUR_BAHAN)
      )
    );
  }

  // 15. Settings Manifest (collection: settings, doc: manifest)
  if (callbacks.onManifestSettings) {
    unsubscribers.push(
      onSnapshot(
        doc(db, FIRESTORE_COLLECTIONS.SETTINGS, 'manifest'),
        (snap) => {
          markServerSync(FIRESTORE_COLLECTIONS.SETTINGS, snap.metadata.fromCache);
          if (!snap.exists()) return;
          const rawData = snap.data() as Partial<ManifestSettings>;
          callbacks.onManifestSettings?.(
            normalizeManifestSettings({
              ...rawData,
              updatedAt: rawData.updatedAt || new Date().toISOString(),
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.GET, `${FIRESTORE_COLLECTIONS.SETTINGS}/manifest`)
      )
    );
  }

  return () => {
    isDisposed = true;
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    unsubscribers.forEach((unsub) => unsub());
  };
}

/**
 * Recursively removes keys with `undefined` values from an object or array,
 * because Firestore setDoc/updateDoc fails when an unsupported undefined value is passed.
 */
export function sanitizeForFirestore<T>(data: T): T {
  if (data === null || data === undefined) {
    return data;
  }
  if (typeof data === 'number' && !Number.isFinite(data)) {
    return 0 as unknown as T;
  }
  if (Array.isArray(data)) {
    return data.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof data === 'object' && !(data instanceof Date)) {
    const sanitized: Record<string, any> = {};
    for (const [key, value] of Object.entries(data as Record<string, any>)) {
      if (value !== undefined) {
        sanitized[key] = sanitizeForFirestore(value);
      }
    }
    return sanitized as T;
  }
  return data;
}

/**
 * Mutation helpers with immediate Firestore persist
 */
export async function firestoreSaveCabang(cabang: DataCabang) {
  try {
    const branchId = cabang.branchId || cabang.id;
    const branchName = cabang.nama || cabang.name || '';
    const payload = sanitizeForFirestore({
      ...cabang,
      id: branchId,
      branchId,
      nama: branchName,
      name: branchName,
      updatedAt: new Date().toISOString(),
    });
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.BRANCHES, branchId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.BRANCHES}/${cabang.id}`);
  }
}

export async function firestoreDeleteCabang(id: string) {
  try {
    await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.BRANCHES, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${FIRESTORE_COLLECTIONS.BRANCHES}/${id}`);
  }
}

export async function firestoreSaveKatalog(menu: KatalogMenu) {
  try {
    const payload: Record<string, unknown> = {
      ...(sanitizeForFirestore(menu) as unknown as Record<string, unknown>),
    };
    if (!menu.fotoUrl) {
      payload.fotoUrl = deleteField();
    }
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.KATALOG, menu.id), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.KATALOG}/${menu.id}`);
  }
}

export async function firestoreDeleteKatalog(id: string) {
  try {
    await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.KATALOG, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${FIRESTORE_COLLECTIONS.KATALOG}/${id}`);
  }
}

export async function firestoreSaveKaryawan(karyawan: Karyawan) {
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.KARYAWAN, karyawan.id), sanitizeForFirestore(karyawan), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.KARYAWAN}/${karyawan.id}`);
  }
}

export async function firestoreDeleteKaryawan(id: string) {
  try {
    await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.KARYAWAN, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${FIRESTORE_COLLECTIONS.KARYAWAN}/${id}`);
  }
}

export async function firestoreSaveBahanBaku(bahan: BahanBaku) {
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.BAHAN_BAKU, bahan.id), sanitizeForFirestore(bahan), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.BAHAN_BAKU}/${bahan.id}`);
  }
}

export async function firestoreDeleteBahanBaku(id: string) {
  try {
    await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.BAHAN_BAKU, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${FIRESTORE_COLLECTIONS.BAHAN_BAKU}/${id}`);
  }
}

export async function firestoreSaveStokCabang(cabangName: string, stok: Record<string, number>) {
  try {
    const safeId = encodeURIComponent(cabangName);
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.STOK_CABANG, safeId), sanitizeForFirestore({ cabang: cabangName, stok }));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.STOK_CABANG}/${cabangName}`);
  }
}

export async function firestoreSaveStatusToko(cabangName: string, state: TokoState) {
  try {
    const safeId = encodeURIComponent(cabangName);
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.STATUS_TOKO, safeId), sanitizeForFirestore({
      cabang: cabangName,
      ...state,
    }), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.STATUS_TOKO}/${cabangName}`);
  }
}

export async function firestoreSaveTransaksi(trx: Transaksi) {
  try {
    const cleanTrx = sanitizeForFirestore(trx);
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.TRANSAKSI, trx.id), cleanTrx, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.TRANSAKSI}/${trx.id}`);
  }
}

export async function firestoreSavePengeluaran(pengeluaran: PengeluaranToko) {
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.PENGELUARAN, pengeluaran.id), sanitizeForFirestore(pengeluaran), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.PENGELUARAN}/${pengeluaran.id}`);
  }
}

export async function firestoreSaveAbsensi(absensi: Absensi) {
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.ABSENSI, absensi.id), sanitizeForFirestore(absensi), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.ABSENSI}/${absensi.id}`);
  }
}

export async function firestoreDeleteAbsensi(id: string) {
  try {
    await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.ABSENSI, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${FIRESTORE_COLLECTIONS.ABSENSI}/${id}`);
  }
}

export async function firestoreSaveSuratJalan(sj: SuratJalan) {
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.SURAT_JALAN, sj.id), sanitizeForFirestore(sj), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.SURAT_JALAN}/${sj.id}`);
  }
}

export async function firestoreSavePermintaan(req: PermintaanBarang) {
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.PERMINTAAN, req.id), sanitizeForFirestore(req), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.PERMINTAAN}/${req.id}`);
  }
}

export async function firestoreSaveLaporanHarian(lap: LaporanHarian) {
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.LAPORAN_HARIAN, lap.id), sanitizeForFirestore(lap), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.LAPORAN_HARIAN}/${lap.id}`);
  }
}

export async function firestoreSaveAuditLog(log: AuditLog) {
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.AUDIT_LOG, log.id), sanitizeForFirestore(log), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.AUDIT_LOG}/${log.id}`);
  }
}

export async function firestoreSavePengaturanOff(poff: PengaturanOff) {
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.PENGATURAN_OFF, poff.cabangId), sanitizeForFirestore(poff), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.PENGATURAN_OFF}/${poff.cabangId}`);
  }
}

export async function firestoreSaveMenuCabang(mc: MenuCabang) {
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.MENU_CABANG, mc.id), sanitizeForFirestore(mc), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.MENU_CABANG}/${mc.id}`);
  }
}

export async function firestoreSaveMenuCabangBatch(menuId: string, cabangIds: string[], allBranches: DataCabang[]) {
  try {
    const isAll = cabangIds.length === 0 || cabangIds.includes('ALL');
    const batch = writeBatch(db);
    allBranches.forEach((b) => {
      const cId = b.branchId || b.id;
      const docId = `${menuId}_${cId}`;
      const isTampil = isAll || cabangIds.includes(cId) || cabangIds.includes(b.nama);
      const record: MenuCabang = {
        id: docId,
        menu_id: menuId,
        cabang_id: cId,
        is_tampil: isTampil,
        updatedAt: new Date().toISOString(),
      };
      batch.set(doc(db, FIRESTORE_COLLECTIONS.MENU_CABANG, docId), sanitizeForFirestore(record), { merge: true });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.MENU_CABANG}/batch_${menuId}`);
  }
}

export async function firestoreSavePengaturanGaji(setting: GajiKaryawanSetting) {
  try {
    await setDoc(
      doc(db, FIRESTORE_COLLECTIONS.PENGATURAN_GAJI, setting.karyawanId),
      sanitizeForFirestore(setting),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.PENGATURAN_GAJI}/${setting.karyawanId}`);
  }
}

export async function firestoreSavePengaturanGajiBatch(settings: GajiKaryawanSetting[]) {
  try {
    const batch = writeBatch(db);
    settings.forEach((setting) => {
      batch.set(
        doc(db, FIRESTORE_COLLECTIONS.PENGATURAN_GAJI, setting.karyawanId),
        sanitizeForFirestore(setting),
        { merge: true }
      );
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.PENGATURAN_GAJI}/batch`);
  }
}

export async function firestoreSaveAppSettings(settings: AppSettings) {
  try {
    const docId = settings.id || 'branding';
    const normalized = normalizeAppSettings({
      ...settings,
      id: docId,
      updatedAt: new Date().toISOString(),
    });
    await setDoc(
      doc(db, FIRESTORE_COLLECTIONS.PENGATURAN_APLIKASI, docId),
      sanitizeForFirestore(normalized),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.PENGATURAN_APLIKASI}/${settings.id || 'branding'}`);
  }
}

export async function firestoreSaveSetoranToko(item: SetoranToko) {
  try {
    await setDoc(
      doc(db, FIRESTORE_COLLECTIONS.SETORAN_TOKO, item.id),
      sanitizeForFirestore(item),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.SETORAN_TOKO}/${item.id}`);
  }
}

export async function firestoreClearSetoranTokoPhoto(id: string, clearedAtIso: string) {
  try {
    await setDoc(
      doc(db, FIRESTORE_COLLECTIONS.SETORAN_TOKO, id),
      {
        fotoBuktiUrl: deleteField(),
        fotoDihapusOtomatis: true,
        fotoDihapusPada: clearedAtIso,
        updatedAt: clearedAtIso,
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.SETORAN_TOKO}/${id}`);
  }
}

export async function firestoreDeleteSetoranToko(id: string) {
  try {
    await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.SETORAN_TOKO, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${FIRESTORE_COLLECTIONS.SETORAN_TOKO}/${id}`);
  }
}

export async function firestoreSaveReturBahan(item: ReturBahanBaku) {
  try {
    await setDoc(
      doc(db, FIRESTORE_COLLECTIONS.RETUR_BAHAN, item.id),
      sanitizeForFirestore(item),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.RETUR_BAHAN}/${item.id}`);
  }
}

export async function firestoreDeleteReturBahan(id: string) {
  try {
    await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.RETUR_BAHAN, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${FIRESTORE_COLLECTIONS.RETUR_BAHAN}/${id}`);
  }
}

export async function firestoreSaveManifestSettings(settings: ManifestSettings): Promise<ManifestSettings> {
  const payload = normalizeManifestSettings({
    appName: settings.appName,
    iconUrl: settings.iconUrl,
    splashIconUrl: settings.splashIconUrl,
    themeColor: settings.themeColor,
    updatedAt: new Date().toISOString(),
  });
  try {
    await setDoc(
      doc(db, FIRESTORE_COLLECTIONS.SETTINGS, 'manifest'),
      sanitizeForFirestore({
        appName: payload.appName,
        iconUrl: payload.iconUrl,
        splashIconUrl: payload.splashIconUrl,
        themeColor: payload.themeColor,
        updatedAt: payload.updatedAt,
      }),
      { merge: true }
    );
    if (typeof fetch !== 'undefined') {
      await fetch('/api/manifest-refresh', {
        method: 'POST',
        signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(1000) : undefined,
      }).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTIONS.SETTINGS}/manifest`);
  }
  return payload;
}

export async function uploadManifestIcon(
  file: File
): Promise<{ url: string; source: 'storage' | 'compressed' }> {
  const { blob, dataUrl, mimeType, ext } = await prepareManifestIconAsset(file);

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { url: dataUrl, source: 'compressed' };
  }

  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  try {
    try {
      storage.maxUploadRetryTime = 8000;
    } catch {
      // Ignore if read-only in some environments
    }

    const iconFileRef = storageRef(storage, `settings/manifest_icon_${Date.now()}.${ext}`);
    const uploadTask = (async () => {
      await uploadBytes(iconFileRef, blob, { contentType: mimeType });
      return getDownloadURL(iconFileRef);
    })();

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error('Upload Firebase Storage timeout'));
      }, 8000);
    });

    const downloadUrl = await Promise.race([uploadTask, timeoutPromise]);
    return { url: downloadUrl, source: 'storage' };
  } catch (err) {
    console.warn('Upload ke Firebase Storage tidak tersedia/gagal, menggunakan icon terkompresi:', err);
    return { url: dataUrl, source: 'compressed' };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

function getSplashBranchDocRef(branchId: string) {
  return doc(db, FIRESTORE_COLLECTIONS.SETTINGS, branchId, 'splash', 'default');
}

export async function fetchSplashSettingsFromFirestore(
  branchId?: string | null
): Promise<{ globalSplash: SplashSettings | null; branchSplash: SplashSettings | null }> {
  const cleanBranchId = (branchId || '').trim();
  const isSpecificBranch = Boolean(cleanBranchId && cleanBranchId !== 'global');

  let globalSplash: SplashSettings | null = null;
  let branchSplash: SplashSettings | null = null;

  try {
    const globalRef = doc(db, FIRESTORE_COLLECTIONS.SETTINGS, 'splash');
    const globalSnap = await getDocFromServer(globalRef).catch(() => getDoc(globalRef));
    if (globalSnap.exists()) {
      globalSplash = parseSplashSettingsDoc(globalSnap.data() as Record<string, unknown>, 'global');
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${FIRESTORE_COLLECTIONS.SETTINGS}/splash`);
  }

  if (isSpecificBranch) {
    try {
      const branchSubCol = collection(db, FIRESTORE_COLLECTIONS.SETTINGS, cleanBranchId, 'splash');
      const branchDocsSnap = await getDocs(branchSubCol);
      const preferredDoc =
        branchDocsSnap.docs.find((d) => d.id === 'default') ||
        branchDocsSnap.docs.find((d) => d.id === 'splash') ||
        branchDocsSnap.docs[0];
      if (preferredDoc && preferredDoc.exists()) {
        branchSplash = parseSplashSettingsDoc(
          preferredDoc.data() as Record<string, unknown>,
          cleanBranchId
        );
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.GET,
        `${FIRESTORE_COLLECTIONS.SETTINGS}/${cleanBranchId}/splash`
      );
    }
  }

  return { globalSplash, branchSplash };
}

export function subscribeToSplashSettings(
  branchId: string | null | undefined,
  onUpdate: (payload: {
    globalSplash: SplashSettings | null;
    branchSplash: SplashSettings | null;
    effectiveSplash: SplashSettings | null;
    loading: boolean;
  }) => void
): () => void {
  const cleanBranchId = (branchId || '').trim();
  const isSpecificBranch = Boolean(cleanBranchId && cleanBranchId !== 'global');

  let globalSplash: SplashSettings | null = null;
  let branchSplash: SplashSettings | null = null;
  let globalLoaded = false;
  let branchLoaded = !isSpecificBranch;

  const emit = () => {
    const effectiveSplash = (isSpecificBranch ? branchSplash : null) || globalSplash;
    onUpdate({
      globalSplash,
      branchSplash,
      effectiveSplash,
      loading: !(globalLoaded && branchLoaded),
    });
  };

  const unsubscribers: (() => void)[] = [];

  unsubscribers.push(
    onSnapshot(
      doc(db, FIRESTORE_COLLECTIONS.SETTINGS, 'splash'),
      (snap) => {
        globalLoaded = true;
        globalSplash = snap.exists()
          ? parseSplashSettingsDoc(snap.data() as Record<string, unknown>, 'global')
          : null;
        emit();
      },
      (err) => {
        globalLoaded = true;
        handleFirestoreError(err, OperationType.GET, `${FIRESTORE_COLLECTIONS.SETTINGS}/splash`);
        emit();
      }
    )
  );

  if (isSpecificBranch) {
    unsubscribers.push(
      onSnapshot(
        collection(db, FIRESTORE_COLLECTIONS.SETTINGS, cleanBranchId, 'splash'),
        (snap) => {
          branchLoaded = true;
          const preferredDoc =
            snap.docs.find((d) => d.id === 'default') ||
            snap.docs.find((d) => d.id === 'splash') ||
            snap.docs[0];
          branchSplash =
            preferredDoc && preferredDoc.exists()
              ? parseSplashSettingsDoc(preferredDoc.data() as Record<string, unknown>, cleanBranchId)
              : null;
          emit();
        },
        (err) => {
          branchLoaded = true;
          handleFirestoreError(
            err,
            OperationType.LIST,
            `${FIRESTORE_COLLECTIONS.SETTINGS}/${cleanBranchId}/splash`
          );
          emit();
        }
      )
    );
  }

  return () => {
    unsubscribers.forEach((unsub) => unsub());
  };
}

export async function firestoreSaveSplashSettings(
  settings: SplashSettings,
  branchId?: string | null
): Promise<SplashSettings> {
  const cleanBranchId = (branchId || '').trim();
  const isSpecificBranch = Boolean(cleanBranchId && cleanBranchId !== 'global');
  const targetRef = isSpecificBranch
    ? getSplashBranchDocRef(cleanBranchId)
    : doc(db, FIRESTORE_COLLECTIONS.SETTINGS, 'splash');
  const targetPath = isSpecificBranch
    ? `${FIRESTORE_COLLECTIONS.SETTINGS}/${cleanBranchId}/splash/default`
    : `${FIRESTORE_COLLECTIONS.SETTINGS}/splash`;

  const payload: SplashSettings = {
    logo: (settings.logo || '').trim(),
    judul: settings.judul || '',
    subJudul: settings.subJudul || '',
    copyright: settings.copyright || '',
    warnaBackgroundLoading: (settings.warnaBackgroundLoading || '').trim().toUpperCase(),
    durasi: Number.isFinite(Number(settings.durasi)) ? Number(settings.durasi) : 0,
    branchId: isSpecificBranch ? cleanBranchId : 'global',
    updatedAt: new Date().toISOString(),
  };

  try {
    await setDoc(targetRef, sanitizeForFirestore(payload), { merge: true });
    if (typeof fetch !== 'undefined') {
      await fetch('/api/manifest-refresh', {
        method: 'POST',
        signal:
          typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
            ? AbortSignal.timeout(1000)
            : undefined,
      }).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, targetPath);
  }
  return payload;
}

export async function firestoreDeleteBranchSplashSettings(branchId: string): Promise<void> {
  const cleanBranchId = branchId.trim();
  if (!cleanBranchId || cleanBranchId === 'global') return;
  try {
    await deleteDoc(getSplashBranchDocRef(cleanBranchId));
    if (typeof fetch !== 'undefined') {
      await fetch('/api/manifest-refresh', {
        method: 'POST',
        signal:
          typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
            ? AbortSignal.timeout(1000)
            : undefined,
      }).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `${FIRESTORE_COLLECTIONS.SETTINGS}/${cleanBranchId}/splash/default`
    );
  }
}

export async function uploadSplashLogo(
  file: File
): Promise<{ url: string; source: 'storage' | 'compressed' }> {
  const { blob, dataUrl, mimeType, ext } = await prepareManifestIconAsset(file);

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { url: dataUrl, source: 'compressed' };
  }

  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  try {
    try {
      storage.maxUploadRetryTime = 8000;
    } catch {
      // Ignore if read-only in some environments
    }

    const logoFileRef = storageRef(storage, `settings/splash_logo_${Date.now()}.${ext}`);
    const uploadTask = (async () => {
      await uploadBytes(logoFileRef, blob, { contentType: mimeType });
      return getDownloadURL(logoFileRef);
    })();

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error('Upload Firebase Storage timeout'));
      }, 8000);
    });

    const downloadUrl = await Promise.race([uploadTask, timeoutPromise]);
    return { url: downloadUrl, source: 'storage' };
  } catch (err) {
    console.warn('Upload logo splash ke Firebase Storage tidak tersedia/gagal, menggunakan gambar terkompresi:', err);
    return { url: dataUrl, source: 'compressed' };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}
