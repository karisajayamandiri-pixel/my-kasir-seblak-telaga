import { DataCabang } from '../types';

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

/**
 * Checks whether Delivery Order is enabled for a branch (defaults to true if unset)
 */
export function isDeliveryEnabledForBranch(branch: DataCabang | undefined): boolean {
  if (!branch) return true;
  return branch.deliveryEnabled !== false;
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
