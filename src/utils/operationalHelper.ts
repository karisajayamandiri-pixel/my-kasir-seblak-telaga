import {
  Absensi,
  AllTokoState,
  DataCabang,
  Karyawan,
  ShiftKasir,
  TokoState,
} from '../types';
import { getTodayStr } from './storage';
import {
  getActiveShiftForBranch,
  getBranchName,
  getEffectiveTokoStatus,
  getTokoStateForBranch,
  isPusatBranch,
  isShiftOpenForBranch,
  isTokoClosedToday,
} from './branchHelper';

export function normalizeHHmm(timeStr?: string, fallback = '08:00'): string {
  if (!timeStr || typeof timeStr !== 'string') return fallback;
  const parts = timeStr.trim().split(':');
  if (parts.length < 2) return fallback;
  const hh = Number(parts[0]);
  const mm = Number(parts[1]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return fallback;
  }
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function timeToMinutes(timeStr?: string): number {
  if (!timeStr || typeof timeStr !== 'string') return -1;
  const parts = timeStr.trim().split(':');
  if (parts.length < 2) return -1;
  const hh = Number(parts[0]);
  const mm = Number(parts[1]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return -1;
  return hh * 60 + mm;
}

export function compareHHmm(timeA?: string, timeB?: string): number {
  const minA = timeToMinutes(timeA);
  const minB = timeToMinutes(timeB);
  if (minA < 0 || minB < 0) return 0;
  if (minA < minB) return -1;
  if (minA > minB) return 1;
  return 0;
}

export function isClockInLate(jamMasuk: string, batasJamMasuk = '08:00'): boolean {
  const normalizedTarget = normalizeHHmm(batasJamMasuk, '08:00');
  return compareHHmm(jamMasuk, normalizedTarget) > 0;
}

export function isAbsensiMissingClockOut(absen: Absensi, todayStr: string): boolean {
  if (!absen) return false;
  if (absen.status !== 'Tepat Waktu' && absen.status !== 'Terlambat') return false;
  if (!absen.tanggal || absen.tanggal >= todayStr) return false;
  const jp = (absen.jamPulang || '').trim();
  return !jp || jp === '-';
}

export function getEffectiveAbsensiStatus(
  absen: Absensi,
  todayStr: string = getTodayStr()
): Absensi['status'] {
  if (absen.status === 'Tidak Absen Pulang' || isAbsensiMissingClockOut(absen, todayStr)) {
    return 'Tidak Absen Pulang';
  }
  return absen.status;
}

export function shouldEnforceBranchOperationalGate(
  currentUser: Karyawan,
  branches: DataCabang[] = []
): boolean {
  const roleUpper = (currentUser.jabatan || '').trim().toUpperCase();
  if (['OWNER', 'ADMIN DC PUSAT', 'ADMIN', 'SUPERVISOR AREA', 'DRIVER'].includes(roleUpper)) {
    return false;
  }
  if (isPusatBranch(currentUser.cabang_id || currentUser.branchId || currentUser.cabang, branches)) {
    return false;
  }
  return true;
}

export interface BranchOperationalReadiness {
  enforceGate: boolean;
  branchName: string;
  isAbsenToday: boolean;
  isAlreadyClockedOut: boolean;
  isTokoBuka: boolean;
  isSudahTutupHariIni: boolean;
  branchState: TokoState | undefined;
  activeShift: ShiftKasir | null;
  isShiftOpen: boolean;
  isMyShiftActive: boolean;
  isOtherCashierShiftActive: boolean;
  canManageBukaTutup: boolean;
  isReady: boolean;
  blockTitle: string;
  blockMessage: string;
}

export function evaluateBranchOperationalReadiness(params: {
  currentUser: Karyawan;
  absensiList?: Absensi[];
  tokoState?: AllTokoState;
  dataCabangList?: DataCabang[];
  todayStr?: string;
  requireOwnShift?: boolean;
}): BranchOperationalReadiness {
  const {
    currentUser,
    absensiList = [],
    tokoState,
    dataCabangList = [],
    todayStr = getTodayStr(),
    requireOwnShift = false,
  } = params;

  const branchName =
    getBranchName(currentUser.cabang_id || currentUser.branchId || currentUser.cabang, dataCabangList) ||
    currentUser.cabang ||
    '';

  const enforceGate = shouldEnforceBranchOperationalGate(currentUser, dataCabangList);
  const roleUpper = (currentUser.jabatan || '').trim().toUpperCase();
  const canManageBukaTutup = !['KITCHEN', 'CREW STORE', 'DRIVER'].includes(roleUpper);

  const todayWorkAbsenRecords = absensiList.filter(
    (a) =>
      (a.karyawanId === currentUser.id || a.karyawan_id === currentUser.id) &&
      a.tanggal === todayStr &&
      (a.status === 'Tepat Waktu' || a.status === 'Terlambat')
  );
  const isAbsenToday = todayWorkAbsenRecords.some(
    (a) => !a.jamPulang || a.jamPulang.trim() === '-' || a.jamPulang.trim() === ''
  );
  const isAlreadyClockedOut = todayWorkAbsenRecords.length > 0 && !isAbsenToday;

  const branchState = getTokoStateForBranch(tokoState, branchName || currentUser.cabang, dataCabangList);
  const effectiveStatus = getEffectiveTokoStatus(branchState, todayStr);
  const isTokoBuka = effectiveStatus === 'Buka';
  const isSudahTutupHariIni = isTokoClosedToday(branchState, todayStr);
  const activeShift = getActiveShiftForBranch(branchState, todayStr);
  const isShiftOpen = isShiftOpenForBranch(branchState, todayStr);
  const isMyShiftActive = Boolean(
    activeShift && activeShift.status === 'Buka' && activeShift.kasirId === currentUser.id
  );
  const isOtherCashierShiftActive = Boolean(
    activeShift && activeShift.status === 'Buka' && activeShift.kasirId !== currentUser.id
  );

  const shiftOk = requireOwnShift ? isMyShiftActive : isShiftOpen;
  const isReady = !enforceGate || (isAbsenToday && isTokoBuka && shiftOk);

  let blockTitle = 'Menu Operasional Siap Digunakan';
  let blockMessage = 'Seluruh syarat operasional cabang telah terpenuhi.';

  if (enforceGate) {
    if (!isTokoBuka) {
      blockTitle = isSudahTutupHariIni ? 'Toko Sudah Tutup Hari Ini' : 'Toko Belum Dibuka';
      blockMessage = isSudahTutupHariIni
        ? `Cabang ${branchName} telah closing dan ditutup untuk hari ini.`
        : canManageBukaTutup
        ? `Cabang ${branchName} belum berstatus BUKA. Silakan buka toko di menu Buka / Tutup Toko terlebih dahulu sebelum melakukan Absen Masuk & Buka Shift Kasir.`
        : `Cabang ${branchName} belum berstatus BUKA. Minta Cashier atau Kepala Toko untuk melakukan Buka Toko terlebih dahulu sebelum Absen Masuk.`;
    } else if (!isAbsenToday) {
      blockTitle = isAlreadyClockedOut
        ? 'Anda Sudah Tercatat Absen Pulang'
        : 'Wajib Absen Masuk Terlebih Dahulu';
      blockMessage = isAlreadyClockedOut
        ? 'Anda sudah melakukan Absen Pulang hari ini. Sesi kerja Anda untuk hari ini telah selesai.'
        : 'Toko sudah BUKA. Sebelum mengakses menu operasional cabang, Anda wajib melakukan Absen Masuk di menu Absensi.';
    } else if (!shiftOk) {
      if (requireOwnShift && isOtherCashierShiftActive && activeShift) {
        blockTitle = `Shift Aktif Dipegang oleh ${activeShift.kasirNama}`;
        blockMessage = `Saat ini Shift #${activeShift.shiftKe} masih dibuka atas nama ${activeShift.kasirNama}. Harap tutup shift tersebut terlebih dahulu lalu buka shift kasir atas nama Anda (${currentUser.nama}).`;
      } else {
        blockTitle = 'Shift Kasir Belum Dibuka';
        blockMessage = canManageBukaTutup
          ? `Toko sudah BUKA dan Anda sudah Absen Masuk, namun belum ada Shift Kasir yang dibuka. Buka Shift Kasir (dan input modal kas laci shift) di menu Buka / Tutup Toko.`
          : `Toko sudah BUKA, namun Shift Kasir belum dibuka. Minta Cashier atau Kepala Toko untuk melakukan Buka Shift Kasir terlebih dahulu.`;
      }
    }
  }

  return {
    enforceGate,
    branchName,
    isAbsenToday,
    isAlreadyClockedOut,
    isTokoBuka,
    isSudahTutupHariIni,
    branchState,
    activeShift,
    isShiftOpen,
    isMyShiftActive,
    isOtherCashierShiftActive,
    canManageBukaTutup,
    isReady,
    blockTitle,
    blockMessage,
  };
}
