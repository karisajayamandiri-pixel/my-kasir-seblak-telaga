import React from 'react';
import {
  Store,
  DollarSign,
  TrendingUp,
  Package,
  AlertTriangle,
  Clock,
  CheckCircle,
  Truck,
  ArrowRight,
  UserCheck,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import {
  Karyawan,
  BahanBaku,
  Transaksi,
  PermintaanBarang,
  SuratJalan,
  Absensi,
  AllTokoState,
  ActiveTab,
  Cabang,
  DataCabang,
  AppSettings,
} from '../types';
import { formatRupiah, getTodayStr } from '../utils/storage';
import {
  getBranchName,
  getStoreBranchNames,
  getTokoStateForBranch,
  getEffectiveTokoStatus,
  getActiveShiftForBranch,
} from '../utils/branchHelper';
import { DEFAULT_BUSINESS_NAME, DEFAULT_LOGO_URL } from '../utils/theme';
import { GrafikOmsetHarianCard, ContohGrafikMode } from './GrafikOmsetHarianCard';

interface DashboardViewProps {
  currentUser: Karyawan;
  setActiveTab: (tab: ActiveTab) => void;
  bahanBakuList: BahanBaku[];
  transaksiList: Transaksi[];
  permintaanList: PermintaanBarang[];
  suratJalanList: SuratJalan[];
  absensiList: Absensi[];
  tokoState: AllTokoState;
  dataCabangList?: DataCabang[];
  appSettings?: AppSettings;
  onOpenResetModal?: () => void;
  contohGrafikMode?: ContohGrafikMode;
  onChangeContohGrafikMode?: (mode: ContohGrafikMode) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentUser,
  setActiveTab,
  bahanBakuList,
  transaksiList,
  permintaanList,
  suratJalanList,
  absensiList,
  tokoState,
  dataCabangList = [],
  appSettings,
  onOpenResetModal,
  contohGrafikMode = 'auto',
  onChangeContohGrafikMode,
}) => {
  const brandName = (appSettings?.namaUsaha || DEFAULT_BUSINESS_NAME).trim() || DEFAULT_BUSINESS_NAME;
  const brandLogoUrl = appSettings?.logoUrl || DEFAULT_LOGO_URL;
  const currentBranchName = getBranchName(currentUser.cabang, dataCabangList);
  const isDcPusat =
    currentBranchName.trim().toUpperCase() === 'DC PUSAT' ||
    (currentUser.cabang || '').trim().toUpperCase() === 'DC PUSAT';
  const today = getTodayStr();

  // Transactions today
  const todayTransactions = transaksiList.filter(
    (t) => t.tanggal === today && t.status === 'Sukses'
  );

  // If Cabang, filter for this branch
  const branchTransactions = isDcPusat
    ? todayTransactions
    : todayTransactions.filter((t) => getBranchName(t.cabang, dataCabangList) === currentBranchName);

  const totalOmzet = branchTransactions.reduce((acc, t) => acc + (Number(t.total) || 0), 0);
  const totalModal = branchTransactions.reduce((acc, t) => acc + (Number(t.totalModal) || 0), 0);
  const totalUntung = branchTransactions.reduce((acc, t) => acc + (Number(t.totalUntung) || 0), 0);
  const totalTrxCount = branchTransactions.length;

  // DC Pusat Low Stock Alert (hanya bahan baku berstatus Aktif)
  const lowStockDc = bahanBakuList.filter((b) => b.status !== 'Nonaktif' && b.stokDC <= b.stokMinimum);

  // DC Pending requests
  const pendingRequests = permintaanList.filter((p) => p.status === 'Menunggu');

  // Cabang incoming shipments
  const incomingShipments = suratJalanList.filter(
    (sj) => getBranchName(sj.cabangTujuan, dataCabangList) === currentBranchName && sj.status === 'Dikirim'
  );

  // Current branch status
  const currentBranchState = !isDcPusat
    ? getTokoStateForBranch(tokoState, currentBranchName || currentUser.cabang, dataCabangList)
    : undefined;
  const effectiveBranchStatus = getEffectiveTokoStatus(currentBranchState, today);

  const activeBranchShift = getActiveShiftForBranch(currentBranchState, today);

  // Kasir today attendance (supports karyawanId & karyawan_id, prefers active clock-in records)
  const todayAbsenMatches = absensiList.filter(
    (a) => (a.karyawanId === currentUser.id || a.karyawan_id === currentUser.id) && a.tanggal === today
  );
  const workAbsenMatches = todayAbsenMatches.filter(
    (a) => a.status === 'Tepat Waktu' || a.status === 'Terlambat'
  );
  const activeWorkAbsen = workAbsenMatches.find((a) => !a.jamPulang || a.jamPulang === '-');
  const userTodayAbsen = activeWorkAbsen || workAbsenMatches[0] || todayAbsenMatches[0];
  const isUserClockedOutToday = workAbsenMatches.length > 0 && !activeWorkAbsen;

  const branchKeys: string[] = getStoreBranchNames(dataCabangList);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="brand-gradient rounded-2xl p-6 sm:p-7 text-white shadow-md relative overflow-hidden">
        {/* Large Watermark Logo matching top-left splash-O logo (30% opacity right-aligned behind text) */}
        <div
          aria-hidden="true"
          className="absolute right-2 sm:right-8 top-1/2 -translate-y-1/2 pointer-events-none select-none opacity-30 flex items-center justify-center"
        >
          <img
            src={brandLogoUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="w-52 h-52 sm:w-64 sm:h-64 md:w-72 md:h-72 object-contain brightness-110 contrast-110 drop-shadow-[0_6px_22px_rgba(0,0,0,0.32)]"
          />
        </div>

        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-white/95 mb-2">
            <Store className="w-3.5 h-3.5 shrink-0" />
            <span>Cabang Aktif: {currentBranchName}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-balance">
            Selamat Datang, {currentUser.nama}!
          </h1>
          <p className="text-orange-100 text-xs sm:text-sm mt-1">
            {isDcPusat
              ? `Pusat Logistik & Manajemen Multi-Cabang ${brandName}. Pantau operasional seluruh cabang, master resep HPP, dan pengiriman surat jalan.`
              : `Operasional POS Kasir ${currentBranchName}. Lakukan absensi, buka toko, layani transaksi ${brandName}, dan pantau stok cabang.`}
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {!isDcPusat ? (
              <>
                <button
                  onClick={() => setActiveTab('pos')}
                  className="bg-white text-orange-700 hover:bg-orange-50 font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-2 shadow transition cursor-pointer active:scale-95"
                >
                  <ShoppingBag className="w-4 h-4" />
                  Buka POS Kasir
                </button>
                <button
                  onClick={() => setActiveTab('absensi')}
                  className="bg-orange-950/40 hover:bg-orange-950/60 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-2 transition cursor-pointer active:scale-95"
                >
                  <Clock className="w-4 h-4" />
                  Absensi Kasir
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => setActiveTab('suratJalan')}
                  className="bg-white text-orange-700 hover:bg-orange-50 font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-2 shadow transition cursor-pointer active:scale-95"
                >
                  <Truck className="w-4 h-4" />
                  Surat Jalan DC
                  {pendingRequests.length > 0 && (
                    <span className="bg-red-600 text-white text-[10px] px-1.5 py-0.2 rounded-full">
                      {pendingRequests.length}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setActiveTab('katalog')}
                  className="bg-orange-950/40 hover:bg-orange-950/60 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-2 transition cursor-pointer active:scale-95"
                >
                  <Package className="w-4 h-4" />
                  Katalog & HPP Menu
                </button>

                {/* Tombol Khusus Owner: Reset Total */}
                {(currentUser.jabatan || '').trim().toLowerCase() === 'owner' && onOpenResetModal && (
                  <div className="pt-1 sm:pt-0 sm:border-l sm:border-white/20 sm:pl-2">
                    <button
                      type="button"
                      onClick={() => onOpenResetModal()}
                      className="bg-rose-900 hover:bg-black text-white font-black px-4 py-2 rounded-xl text-xs flex items-center gap-2 shadow-lg shadow-rose-950/50 border border-rose-600/80 transition cursor-pointer active:scale-95"
                      title="Buka dialog pilih koleksi yang mau dihapus total"
                    >
                      <Trash2 className="w-4 h-4 text-rose-300 stroke-[2.5]" />
                      <span>RESET TOTAL - HAPUS SEMUA DATA TRIAL</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Incoming Delivery Alert for Branch */}
      {!isDcPusat && incomingShipments.length > 0 && (
        <div className="bg-red-50 dark:bg-red-950/40 border-2 border-red-300 dark:border-red-800 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-red-900 dark:text-red-200 text-sm">
                Ada {incomingShipments.length} Surat Jalan Dikirim dari DC!
              </h4>
              <p className="text-xs text-red-700 dark:text-red-300">
                Bahan baku sedang dalam perjalanan menuju {currentBranchName}. Harap verifikasi dan terima barang.
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveTab('terimaBarang')}
            className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <span>Terima Barang Sekarang</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Quick Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {isDcPusat ? 'Omzet Semua Cabang' : 'Omzet Hari Ini'}
            </span>
            <div className="w-8 h-8 rounded-lg bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-slate-800 dark:text-slate-100 tabular-nums">
            {formatRupiah(totalOmzet)}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {today} • Realtime Penjualan
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Transaksi Selesai
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-slate-800 dark:text-slate-100 tabular-nums">
            {totalTrxCount} Pesanan
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Total porsi dan menu terjual
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Keuntungan Bersih
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatRupiah(totalUntung)}
          </div>
          <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
            Margin: {totalOmzet > 0 ? ((totalUntung / totalOmzet) * 100).toFixed(1) : 0}% dari Omzet
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {isDcPusat ? 'Stok DC Menipis' : 'Status Toko'}
            </span>
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                isDcPusat
                  ? lowStockDc.length > 0
                    ? 'bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400'
                    : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                  : effectiveBranchStatus === 'Buka'
                  ? 'bg-emerald-100 text-emerald-600'
                  : 'bg-amber-100 text-amber-600'
              }`}
            >
              {isDcPusat ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <Store className="w-4 h-4" />
              )}
            </div>
          </div>
          <div className="text-xl font-black text-slate-800 dark:text-slate-100 tabular-nums">
            {isDcPusat
              ? `${lowStockDc.length} Bahan Baku`
              : effectiveBranchStatus}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {isDcPusat
              ? 'Perlu segera kulakan ke supplier'
              : `Buka: ${effectiveBranchStatus === 'Buka' ? (currentBranchState?.jamBuka || '-') : '-'}`}
          </p>
        </div>
      </div>

      {/* DC PUSAT: Branch Status Grid */}
      {isDcPusat && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Store className="w-4 h-4 text-orange-600" />
              Monitoring Real-Time Status {branchKeys.length} Cabang Operasional
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Data Sinkronisasi Otomatis
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {branchKeys.map((cabang) => {
              const state = getTokoStateForBranch(tokoState, cabang, dataCabangList) || { status: 'Belum Buka' as const };
              const effStatus = getEffectiveTokoStatus(state, today);
              const branchActiveShift = getActiveShiftForBranch(state, today);
              const branchTrx = todayTransactions.filter(
                (t) => getBranchName(t.cabang, dataCabangList) === cabang
              );
              const branchOmzetToday = branchTrx.reduce((acc, t) => acc + (Number(t.total) || 0), 0);

              const badgeColor =
                effStatus === 'Buka'
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                  : effStatus === 'Tutup'
                  ? 'bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                  : effStatus === 'Libur'
                  ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                  : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';

              return (
                <div
                  key={cabang}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs relative"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-black text-slate-800 dark:text-slate-100 text-base flex items-center gap-1.5">
                        <Store className="w-4 h-4 text-orange-600" />
                        {cabang}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Kasir:{' '}
                        <span className="font-semibold">
                          {effStatus === 'Belum Buka'
                            ? 'Belum Ditugaskan'
                            : branchActiveShift
                            ? `${branchActiveShift.kasirNama} (Shift #${branchActiveShift.shiftKe})`
                            : effStatus === 'Buka'
                            ? 'Menunggu Buka Shift'
                            : state.kasirNama || 'Belum Ditugaskan'}
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold border ${badgeColor}`}
                      >
                        {effStatus}
                      </span>
                      {effStatus === 'Buka' && (
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            branchActiveShift
                              ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {branchActiveShift ? `Shift #${branchActiveShift.shiftKe} Aktif` : 'Belum Buka Shift'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs tabular-nums">
                    <div>
                      <span className="text-slate-400 block text-[10px]">Jam Buka</span>
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        {effStatus === 'Belum Buka' ? '-' : (state.jamBuka || '-')}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Omzet Hari Ini</span>
                      <span className="font-extrabold text-orange-600 dark:text-orange-400">
                        {formatRupiah(branchOmzetToday)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Modal Kas Laci (Shift)</span>
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        {formatRupiah(branchActiveShift?.modalAwal ?? (Number(state.modalAwal) || 0))}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Total Transaksi</span>
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        {branchTrx.length} Nota
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Grafik Batangan Omset Harian (Contoh & Live Monitoring Owner / DC Pusat) */}
      {isDcPusat && (
        <GrafikOmsetHarianCard
          transaksiList={transaksiList}
          dataCabangList={dataCabangList}
          branchFilter="Semua"
          contohGrafikMode={contohGrafikMode}
          onChangeContohGrafikMode={onChangeContohGrafikMode}
          onNavigateToPengaturan={() => setActiveTab('pengaturan')}
        />
      )}

      {/* Alert Tables in Dashboard */}
      {isDcPusat ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Permintaan Cabang Menunggu */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h4 className="font-bold text-slate-800 dark:text-slate-100 text-sm flex items-center gap-2">
                <Truck className="w-4 h-4 text-orange-600" />
                Permintaan Barang Masuk ({pendingRequests.length})
              </h4>
              <button
                onClick={() => setActiveTab('suratJalan')}
                className="text-xs text-orange-600 dark:text-orange-400 font-bold hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>Kelola Surat Jalan</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {pendingRequests.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-800/60 rounded-xl">
                Tidak ada permintaan barang baru yang menunggu persetujuan.
              </div>
            ) : (
              <div className="space-y-2.5">
                {pendingRequests.slice(0, 3).map((p) => (
                  <div
                    key={p.id}
                    className="p-3 bg-orange-50/50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-900/60 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-800 dark:text-slate-100">
                        {p.noPermintaan} • <span className="text-orange-700 dark:text-orange-400">{p.cabang}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {(p.items || []).length} macam bahan baku diminta
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 font-bold text-[10px]">
                      Menunggu
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Stok DC Menipis */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h4 className="font-bold text-slate-800 dark:text-slate-100 text-sm flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                Peringatan Stok DC Menipis ({lowStockDc.length})
              </h4>
              <button
                onClick={() => setActiveTab('bahanBaku')}
                className="text-xs text-orange-600 dark:text-orange-400 font-bold hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>Kulakan Stok DC</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {lowStockDc.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-800/60 rounded-xl">
                Semua stok bahan baku di Gudang DC berada di atas batas minimum. Aman!
              </div>
            ) : (
              <div className="space-y-2.5">
                {lowStockDc.slice(0, 3).map((b) => (
                  <div
                    key={b.id}
                    className="p-3 bg-red-50/50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-800 dark:text-slate-100">{b.nama}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Batas Minimum: {b.stokMinimum} {b.satuan}
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <span className="text-red-700 dark:text-red-400 font-extrabold text-sm">
                        {b.stokDC} {b.satuan}
                      </span>
                      <span className="block text-[10px] text-red-600 dark:text-red-400 font-semibold">
                        Kritis
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* CABANG Specific Overview Cards */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <h4 className="font-bold text-slate-800 dark:text-slate-100 text-sm mb-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-orange-600" />
              Status Toko, Absensi &amp; Shift Hari Ini
            </h4>
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-700 dark:text-slate-200 block">1. Operasional Toko</span>
                  <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                    {effectiveBranchStatus === 'Buka'
                      ? `Toko buka sejak ${currentBranchState?.jamBuka || '-'}`
                      : 'Toko belum dibuka atau sedang tutup'}
                  </span>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full font-bold text-[11px] shrink-0 ${
                    effectiveBranchStatus === 'Buka'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {effectiveBranchStatus}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-700 dark:text-slate-200 block">2. Absensi Masuk Kasir</span>
                  <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                    {isUserClockedOutToday
                      ? `Sudah Absen Pulang (${userTodayAbsen?.jamMasuk} - ${userTodayAbsen?.jamPulang})`
                      : userTodayAbsen
                      ? userTodayAbsen.status === 'Tepat Waktu' || userTodayAbsen.status === 'Terlambat'
                        ? `Tercatat Jam: ${userTodayAbsen.jamMasuk}`
                        : `Keterangan: ${userTodayAbsen.keterangan || userTodayAbsen.status}`
                      : 'Belum melakukan absensi masuk'}
                  </span>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full font-bold text-[11px] shrink-0 ${
                    isUserClockedOutToday
                      ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                      : userTodayAbsen
                      ? userTodayAbsen.status === 'Tepat Waktu'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                  }`}
                >
                  {isUserClockedOutToday ? 'Sudah Pulang' : userTodayAbsen ? userTodayAbsen.status : 'Belum Absen'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-700 dark:text-slate-200 block">3. Shift Kasir</span>
                  <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                    {activeBranchShift
                      ? `Shift #${activeBranchShift.shiftKe} • ${activeBranchShift.kasirNama} (Modal: ${formatRupiah(Number(activeBranchShift.modalAwal) || 0)})`
                      : effectiveBranchStatus === 'Buka'
                      ? 'Toko sudah buka, pastikan sudah Absen Masuk lalu Buka Shift Kasir'
                      : 'Shift & modal kas laci dibuka setelah toko buka & absen masuk'}
                  </span>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full font-bold text-[11px] shrink-0 ${
                    activeBranchShift
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}
                >
                  {activeBranchShift ? `Shift #${activeBranchShift.shiftKe}` : 'Belum Buka Shift'}
                </span>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                onClick={() => setActiveTab('bukaTutup')}
                className="flex-1 py-2 px-3 bg-orange-50 hover:bg-orange-100 dark:bg-orange-950/40 dark:hover:bg-orange-950/60 text-orange-700 dark:text-orange-300 font-bold rounded-xl text-xs transition text-center cursor-pointer"
              >
                Buka Toko &amp; Shift
              </button>
              <button
                onClick={() => setActiveTab('absensi')}
                className="flex-1 py-2 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs transition text-center cursor-pointer"
              >
                Menu Absensi
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <h4 className="font-bold text-slate-800 dark:text-slate-100 text-sm mb-3 flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-orange-600" />
              Transaksi Terakhir di {currentBranchName}
            </h4>

            {branchTransactions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-800/60 rounded-xl">
                Belum ada transaksi di cabang ini hari ini.
              </div>
            ) : (
              <div className="space-y-2">
                {branchTransactions.slice(-3).reverse().map((trx) => (
                  <div
                    key={trx.id}
                    className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                        <span>{trx.invoiceNo}</span>
                        {trx.nomorPesanan && (
                          <span className="px-1.5 py-0.5 rounded bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 font-mono font-black text-[10px]">
                            {trx.nomorPesanan}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {trx.jam} • {trx.metodeBayar} • {(trx.items || []).length} item
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="font-black text-orange-600 dark:text-orange-400">
                        {formatRupiah(Number(trx.total) || 0)}
                      </div>
                      <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                        Untung {formatRupiah(Number(trx.totalUntung) || 0)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              onClick={() => setActiveTab('pos')}
              className="mt-4 w-full py-2 brand-gradient hover:opacity-95 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
            >
              <span>Buka Menu Kasir POS</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
