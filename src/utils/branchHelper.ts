import { AllTokoState, DataCabang, ShiftKasir, TokoState } from '../types';

/**
 * Helper to dynamically resolve branch name from Firestore branches collection based on branchId.
 * When a branch's name is modified in Firestore, all places using getBranchName will update automatically.
 */
export function getBranchName(branchIdOrName: string | undefined, branches: DataCabang[] = []): string {
  if (!branchIdOrName) return '';
  const trimmed = branchIdOrName.trim();
  const found = branches.find(
    (b) =>
      b.id === trimmed ||
      b.branchId === trimmed ||
      (b.nama || '').toLowerCase() === trimmed.toLowerCase() ||
      (b.name && b.name.toLowerCase() === trimmed.toLowerCase())
  );
  return found ? (found.nama || trimmed) : trimmed;
}

/**
 * Compare two branch names/IDs canonically (case-insensitive & resolving branchId <-> nama).
 */
export function isSameBranch(
  branchA: string | undefined,
  branchB: string | undefined,
  branches: DataCabang[] = []
): boolean {
  if (!branchA || !branchB) return false;
  const resolvedA = (getBranchName(branchA, branches) || branchA).trim().toLowerCase();
  const resolvedB = (getBranchName(branchB, branches) || branchB).trim().toLowerCase();
  return Boolean(resolvedA) && resolvedA === resolvedB;
}

/**
 * Lookup TokoState for a branch regardless of key casing, branchId vs nama, or legacy keys.
 */
export function getTokoStateForBranch(
  tokoState: AllTokoState | undefined,
  branchIdOrName: string | undefined,
  branches: DataCabang[] = []
): TokoState | undefined {
  if (!tokoState || !branchIdOrName) return undefined;
  const resolvedName = getBranchName(branchIdOrName, branches) || branchIdOrName.trim();
  const branchObj = branches.find(
    (b) =>
      b.id === branchIdOrName.trim() ||
      b.branchId === branchIdOrName.trim() ||
      (b.nama || '').toLowerCase() === resolvedName.toLowerCase()
  );

  const candidates = [
    resolvedName,
    branchIdOrName.trim(),
    branchObj?.nama,
    branchObj?.branchId,
    branchObj?.id,
  ].filter(Boolean) as string[];

  for (const key of candidates) {
    if (tokoState[key]) return tokoState[key];
  }

  const lowerCandidates = new Set(candidates.map((c) => c.toLowerCase()));
  for (const [key, val] of Object.entries(tokoState)) {
    const keyResolved = (getBranchName(key, branches) || key).trim().toLowerCase();
    if (lowerCandidates.has(key.trim().toLowerCase()) || lowerCandidates.has(keyResolved)) {
      return val;
    }
  }
  return undefined;
}

export function getTokoStateClosedDate(state: TokoState | undefined): string {
  if (!state || state.status !== 'Tutup') return '';
  if (state.terakhirTutupTanggal) return state.terakhirTutupTanggal.slice(0, 10);
  if (state.terakhirUpdate && /^\d{4}-\d{2}-\d{2}/.test(state.terakhirUpdate)) {
    return state.terakhirUpdate.slice(0, 10);
  }
  return '';
}

export function getTokoStateOpenDate(state: TokoState | undefined): string {
  if (!state || state.status !== 'Buka') return '';
  if (state.terakhirUpdate && /^\d{4}-\d{2}-\d{2}/.test(state.terakhirUpdate)) {
    return state.terakhirUpdate.slice(0, 10);
  }
  return '';
}

/**
 * True ONLY if the branch was closed ON todayStr (prevents permanent lockout across days).
 */
export function isTokoClosedToday(state: TokoState | undefined, todayStr: string): boolean {
  if (!state || state.status !== 'Tutup') return false;
  const closedDate = getTokoStateClosedDate(state);
  return closedDate === todayStr;
}

/**
 * True if the branch is still marked 'Buka' from an earlier date (< todayStr).
 */
export function isTokoOpenFromPastDay(state: TokoState | undefined, todayStr: string): boolean {
  if (!state || state.status !== 'Buka') return false;
  const openDate = getTokoStateOpenDate(state);
  return Boolean(openDate) && openDate < todayStr;
}

/**
 * Returns the effective operational status for todayStr.
 * A 'Tutup' status from a previous date resets visually to 'Belum Buka' for the new day.
 */
export function getEffectiveTokoStatus(
  state: TokoState | undefined,
  todayStr: string
): TokoState['status'] {
  if (!state) return 'Belum Buka';
  if (state.status === 'Tutup') {
    const closedDate = getTokoStateClosedDate(state);
    if (closedDate && closedDate !== todayStr) {
      return 'Belum Buka';
    }
    return 'Tutup';
  }
  return state.status || 'Belum Buka';
}

/**
 * Returns the active open cashier shift for a branch state (when store is not closed).
 */
export function getActiveShiftForBranch(
  state: TokoState | undefined,
  todayStr: string
): ShiftKasir | null {
  if (!state) return null;
  const effStatus = getEffectiveTokoStatus(state, todayStr);
  if (effStatus !== 'Buka') return null;
  if (state.activeShift && state.activeShift.status === 'Buka') {
    return state.activeShift;
  }
  return null;
}

/**
 * Checks if a branch currently has an open cashier shift that blocks store closing.
 */
export function isShiftOpenForBranch(
  state: TokoState | undefined,
  todayStr: string
): boolean {
  if (!state) return false;
  const effStatus = getEffectiveTokoStatus(state, todayStr);
  if (effStatus !== 'Buka') return false;
  return (
    state.shiftStatus === 'Buka' ||
    Boolean(state.activeShift && state.activeShift.status === 'Buka')
  );
}

/**
 * Returns recorded shift history entries matching a specific operational date.
 */
export function getShiftHistoryForDate(
  state: TokoState | undefined,
  dateStr: string
): ShiftKasir[] {
  if (!state || !Array.isArray(state.shiftHistory)) return [];
  return state.shiftHistory.filter((s) => s && s.tanggal === dateStr);
}

/**
 * Checks whether a branch ID or name points to DC PUSAT / headquarter branch.
 */
export function isPusatBranch(branchIdOrName: string | undefined, branches: DataCabang[] = []): boolean {
  if (!branchIdOrName) return false;
  const trimmed = branchIdOrName.trim();
  const upper = trimmed.toUpperCase();
  if (upper === 'DC PUSAT' || upper === 'PUSAT') return true;
  const found = branches.find(
    (b) =>
      b.id === trimmed ||
      b.branchId === trimmed ||
      (b.nama || '').toLowerCase() === trimmed.toLowerCase() ||
      (b.name && b.name.toLowerCase() === trimmed.toLowerCase())
  );
  if (!found) return false;
  return Boolean(found.isPusat) || (found.nama || '').trim().toUpperCase() === 'DC PUSAT';
}

/**
 * Resolve branchId from either an ID or a branch name
 */
export function getBranchId(branchIdOrName: string | undefined, branches: DataCabang[] = []): string {
  if (!branchIdOrName) return '';
  const trimmed = branchIdOrName.trim();
  const found = branches.find(
    (b) =>
      b.id === trimmed ||
      b.branchId === trimmed ||
      (b.nama || '').toLowerCase() === trimmed.toLowerCase() ||
      (b.name && b.name.toLowerCase() === trimmed.toLowerCase())
  );
  return found ? (found.branchId || found.id) : trimmed;
}

/**
 * Get branch object by branchId or branch name
 */
export function getBranchById(branchIdOrName: string | undefined, branches: DataCabang[] = []): DataCabang | undefined {
  if (!branchIdOrName) return undefined;
  const trimmed = branchIdOrName.trim();
  return branches.find(
    (b) =>
      b.id === trimmed ||
      b.branchId === trimmed ||
      (b.nama || '').toLowerCase() === trimmed.toLowerCase() ||
      (b.name && b.name.toLowerCase() === trimmed.toLowerCase())
  );
}

function normalizeDeliveryHHmm(timeStr: string | undefined, fallback: string): string {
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

function deliveryTimeToMinutes(timeStr: string): number {
  const parts = timeStr.trim().split(':');
  if (parts.length < 2) return -1;
  const hh = Number(parts[0]);
  const mm = Number(parts[1]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return -1;
  return hh * 60 + mm;
}

function getCurrentLocalHHmm(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export interface DeliveryAvailability {
  isManualEnabled: boolean;
  isWithinSchedule: boolean;
  isAvailable: boolean;
  reason: 'active' | 'disabled_manual' | 'before_start' | 'after_end';
  jamMulai: string;
  jamSelesai: string;
  statusLabel: string;
  detailMessage: string;
}

/**
 * Evaluates whether Delivery Order is currently available for a branch based on:
 * 1. Owner/Admin Pusat manual toggle (deliveryEnabled)
 * 2. Branch delivery time window (deliveryJamMulai - deliveryJamSelesai, default 08:00 - 17:00)
 */
export function getDeliveryAvailabilityForBranch(
  branch: DataCabang | undefined,
  nowHHmm?: string
): DeliveryAvailability {
  const jamMulai = normalizeDeliveryHHmm(branch?.deliveryJamMulai, '08:00');
  const jamSelesai = normalizeDeliveryHHmm(branch?.deliveryJamSelesai, '17:00');

  if (!branch) {
    return {
      isManualEnabled: true,
      isWithinSchedule: true,
      isAvailable: true,
      reason: 'active',
      jamMulai,
      jamSelesai,
      statusLabel: 'Aktif',
      detailMessage: `Layanan Delivery Order aktif (${jamMulai} - ${jamSelesai} WIB).`,
    };
  }

  const isManualEnabled = branch.deliveryEnabled !== false;
  if (!isManualEnabled) {
    return {
      isManualEnabled: false,
      isWithinSchedule: false,
      isAvailable: false,
      reason: 'disabled_manual',
      jamMulai,
      jamSelesai,
      statusLabel: 'Nonaktif',
      detailMessage: `Layanan Delivery Order sedang dinonaktifkan untuk cabang ${branch.nama} oleh Owner / Admin Pusat.`,
    };
  }

  const nowNorm = normalizeDeliveryHHmm(nowHHmm, getCurrentLocalHHmm());
  const nowMin = deliveryTimeToMinutes(nowNorm);
  const startMin = deliveryTimeToMinutes(jamMulai);
  const endMin = deliveryTimeToMinutes(jamSelesai);

  // If start === end, treat as no hourly restriction
  if (startMin === endMin || nowMin < 0 || startMin < 0 || endMin < 0) {
    return {
      isManualEnabled: true,
      isWithinSchedule: true,
      isAvailable: true,
      reason: 'active',
      jamMulai,
      jamSelesai,
      statusLabel: 'Aktif',
      detailMessage: `Layanan Delivery Order aktif (${jamMulai} - ${jamSelesai} WIB).`,
    };
  }

  const isOvernight = startMin > endMin;
  if (isOvernight) {
    const within = nowMin >= startMin || nowMin < endMin;
    if (within) {
      return {
        isManualEnabled: true,
        isWithinSchedule: true,
        isAvailable: true,
        reason: 'active',
        jamMulai,
        jamSelesai,
        statusLabel: 'Aktif',
        detailMessage: `Layanan Delivery Order aktif (${jamMulai} - ${jamSelesai} WIB).`,
      };
    }
    return {
      isManualEnabled: true,
      isWithinSchedule: false,
      isAvailable: false,
      reason: 'after_end',
      jamMulai,
      jamSelesai,
      statusLabel: 'Nonaktif (Di Luar Jam)',
      detailMessage: `Layanan Delivery Order cabang ${branch.nama} otomatis dinonaktifkan karena di luar jam layanan (${jamMulai} - ${jamSelesai} WIB).`,
    };
  }

  if (nowMin < startMin) {
    return {
      isManualEnabled: true,
      isWithinSchedule: false,
      isAvailable: false,
      reason: 'before_start',
      jamMulai,
      jamSelesai,
      statusLabel: 'Belum Buka',
      detailMessage: `Layanan Delivery Order cabang ${branch.nama} belum dibuka (jam layanan ${jamMulai} - ${jamSelesai} WIB).`,
    };
  }

  if (nowMin >= endMin) {
    return {
      isManualEnabled: true,
      isWithinSchedule: false,
      isAvailable: false,
      reason: 'after_end',
      jamMulai,
      jamSelesai,
      statusLabel: 'Nonaktif (Lewat Jam)',
      detailMessage: `Layanan Delivery Order cabang ${branch.nama} otomatis dinonaktifkan karena sudah melewati batas waktu (${jamMulai} - ${jamSelesai} WIB).`,
    };
  }

  return {
    isManualEnabled: true,
    isWithinSchedule: true,
    isAvailable: true,
    reason: 'active',
    jamMulai,
    jamSelesai,
    statusLabel: 'Aktif',
    detailMessage: `Layanan Delivery Order aktif (${jamMulai} - ${jamSelesai} WIB).`,
  };
}

/**
 * Checks whether Delivery Order is enabled AND within scheduled delivery hours for a branch
 */
export function isDeliveryEnabledForBranch(
  branch: DataCabang | undefined,
  nowHHmm?: string
): boolean {
  return getDeliveryAvailabilityForBranch(branch, nowHHmm).isAvailable;
}

/**
 * Get all active store branches (excluding DC Pusat) dynamically from branches collection
 */
export function getStoreBranches(branches: DataCabang[] = []): DataCabang[] {
  return branches.filter((b) => !b.isPusat && (b.nama || '').trim().toUpperCase() !== 'DC PUSAT' && b.status === 'Aktif');
}

/**
 * Get all active store branch names dynamically from branches collection
 */
export function getStoreBranchNames(branches: DataCabang[] = []): string[] {
  return getStoreBranches(branches).map((b) => b.nama);
}

/**
 * Get all store branches (active & nonaktif, excluding DC Pusat)
 */
export function getAllStoreBranches(branches: DataCabang[] = []): DataCabang[] {
  return branches.filter((b) => !b.isPusat && (b.nama || '').trim().toUpperCase() !== 'DC PUSAT');
}

/**
 * Checks if a promo is active for a specific branch based on promo_cabang_ids:
 * - If promo_cabang_ids is undefined or empty []: active for ALL branches.
 * - If promo_cabang_ids has items: active ONLY if current branch matches one of the target IDs or branch names.
 */
export function isPromoActiveForBranch(
  promoCabangIds: string[] | undefined,
  currentBranchIdOrName: string | undefined,
  branches: DataCabang[] = []
): boolean {
  if (!promoCabangIds || promoCabangIds.length === 0) {
    return true; // Empty array means active for all branches
  }
  if (!currentBranchIdOrName) {
    return false;
  }
  const targetBranch = getBranchById(currentBranchIdOrName, branches) ||
    branches.find((b) => (b.nama || '').toLowerCase() === currentBranchIdOrName.toLowerCase() || b.id === currentBranchIdOrName);

  const currentId = targetBranch?.branchId || targetBranch?.id || currentBranchIdOrName;
  const currentName = targetBranch?.nama || currentBranchIdOrName;

  return promoCabangIds.some((targetId) => {
    const trimmedTarget = targetId.trim().toLowerCase();
    return (
      trimmedTarget === currentId.toLowerCase() ||
      trimmedTarget === currentName.toLowerCase() ||
      (targetBranch?.id && trimmedTarget === targetBranch.id.toLowerCase()) ||
      (targetBranch?.branchId && trimmedTarget === targetBranch.branchId.toLowerCase())
    );
  });
}
