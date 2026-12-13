import React, { useState, useMemo } from 'react';
import {
  RotateCcw,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  PackageX,
  Trash2,
  X,
  Check,
  Store,
  Warehouse,
} from 'lucide-react';
import {
  Karyawan,
  BahanBaku,
  StokCabangMap,
  ReturBahanBaku,
  ReturBahanItem,
  KondisiReturBahan,
  DataCabang,
  AllTokoState,
  Absensi,
  ActiveTab,
} from '../types';
import {
  formatRupiah,
  getTodayStr,
  getNowShortTime,
  generateReturNo,
} from '../utils/storage';
import { getBranchName, isPusatBranch, isBahanActiveForBranch } from '../utils/branchHelper';
import { evaluateBranchOperationalReadiness } from '../utils/operationalHelper';
import { BranchOperationalGate } from './BranchOperationalGate';
import { BottomSheetPicker, BottomSheetPickerTrigger } from './BottomSheetPicker';

interface ReturBahanViewProps {
  currentUser: Karyawan;
  bahanBakuList: BahanBaku[];
  stokCabang: StokCabangMap;
  returBahanList: ReturBahanBaku[];
  dataCabangList?: DataCabang[];
  tokoState?: AllTokoState;
  absensiList?: Absensi[];
  onNavigateToTab?: (tab: ActiveTab) => void;
  onAddReturBahan: (retur: ReturBahanBaku) => void;
  onVerifikasiReturBahan: (returId: string, catatanVerifikasi?: string) => void;
  onBatalkanReturBahan: (returId: string, alasanBatal?: string) => void;
}

const KONDISI_OPTIONS: { id: KondisiReturBahan; title: string; subtitle: string }[] = [
  {
    id: 'Tidak Layak Pakai',
    title: 'Tidak Layak Pakai',
    subtitle: 'Bahan atau kemasan tidak memenuhi standar pemakaian',
  },
  {
    id: 'Tidak Layak Jual',
    title: 'Tidak Layak Jual',
    subtitle: 'Kualitas turun sehingga tidak layak disajikan ke pelanggan',
  },
  {
    id: 'Kadaluarsa / Expired',
    title: 'Kadaluarsa / Expired',
    subtitle: 'Sudah melewati tanggal kadaluarsa / batas simpan',
  },
  {
    id: 'Rusak / Basi / Busuk',
    title: 'Rusak / Basi / Busuk',
    subtitle: 'Bahan berubah bau, berjamur, basi, atau membusuk',
  },
  {
    id: 'Kemasan Rusak / Bocor',
    title: 'Kemasan Rusak / Bocor',
    subtitle: 'Kemasan sobek, pecah, bocor, atau terkontaminasi',
  },
];

export const ReturBahanView: React.FC<ReturBahanViewProps> = ({
  currentUser,
  bahanBakuList,
  stokCabang,
  returBahanList,
  dataCabangList = [],
  tokoState,
  absensiList = [],
  onNavigateToTab,
  onAddReturBahan,
  onVerifikasiReturBahan,
  onBatalkanReturBahan,
}) => {
  const operationalReadiness = evaluateBranchOperationalReadiness({
    currentUser,
    absensiList,
    tokoState,
    dataCabangList,
    requireOwnShift: false,
  });

  const jabatanUpper = (currentUser.jabatan || '').trim().toUpperCase();
  const isOwnerOrAdminDc = ['OWNER', 'ADMIN DC PUSAT', 'ADMIN'].includes(jabatanUpper);
  const isSupervisorArea = jabatanUpper === 'SUPERVISOR AREA';
  const isRoving =
    isOwnerOrAdminDc ||
    isSupervisorArea ||
    isPusatBranch(currentUser.cabang, dataCabangList);

  const storeBranches = useMemo(
    () =>
      (dataCabangList || []).filter(
        (c) => !c.isPusat && (c.nama || '').trim().toUpperCase() !== 'DC PUSAT'
      ),
    [dataCabangList]
  );

  const userBranchResolved =
    getBranchName(currentUser.cabang_id || currentUser.branchId || currentUser.cabang, dataCabangList) ||
    currentUser.cabang;

  // Filters
  const [filterLokasi, setFilterLokasi] = useState<string>(isRoving ? 'Semua' : userBranchResolved);
  const [filterStatus, setFilterStatus] = useState<string>('Semua');
  const [filterKondisi, setFilterKondisi] = useState<string>('Semua');
  const [search, setSearch] = useState<string>('');

  // Pickers for filter
  const [showPickerFilterLokasi, setShowPickerFilterLokasi] = useState(false);
  const [showPickerFilterStatus, setShowPickerFilterStatus] = useState(false);

  // Create Retur Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedLokasi, setSelectedLokasi] = useState<string>(
    isOwnerOrAdminDc ? 'DC PUSAT' : isSupervisorArea ? (storeBranches[0]?.nama || '') : userBranchResolved
  );
  const [itemsRetur, setItemsRetur] = useState<
    Array<{
      bahanId: string;
      qtyRetur: string;
      kondisi: KondisiReturBahan;
    }>
  >([]);
  const [catatan, setCatatan] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [showPickerFormLokasi, setShowPickerFormLokasi] = useState(false);
  const [pickerBahanRowIdx, setPickerBahanRowIdx] = useState<number | null>(null);
  const [pickerKondisiRowIdx, setPickerKondisiRowIdx] = useState<number | null>(null);

  // Action Modals (Verifikasi & Batalkan)
  const [verifikasiTarget, setVerifikasiTarget] = useState<ReturBahanBaku | null>(null);
  const [catatanVerifikasi, setCatatanVerifikasi] = useState<string>('');
  const [batalTarget, setBatalTarget] = useState<ReturBahanBaku | null>(null);
  const [alasanBatal, setAlasanBatal] = useState<string>('');

  const getAvailableStockAtLokasi = (lokasiName: string, bahanId: string): number => {
    if (!bahanId) return 0;
    if (lokasiName === 'DC PUSAT') {
      const found = bahanBakuList.find((b) => b.id === bahanId);
      return Number(found?.stokDC) || 0;
    }
    const branchObj = dataCabangList.find(
      (c) => c.nama === lokasiName || c.id === lokasiName || c.branchId === lokasiName
    );
    const branchStockMap =
      stokCabang[lokasiName] ||
      (branchObj?.nama ? stokCabang[branchObj.nama] : undefined) ||
      (branchObj?.branchId ? stokCabang[branchObj.branchId] : undefined) ||
      (branchObj?.id ? stokCabang[branchObj.id] : undefined) ||
      {};
    return Number(branchStockMap[bahanId]) || 0;
  };

  const openCreateModal = () => {
    const defaultLoc = isOwnerOrAdminDc
      ? filterLokasi !== 'Semua'
        ? filterLokasi
        : 'DC PUSAT'
      : isSupervisorArea
      ? storeBranches[0]?.nama || userBranchResolved
      : userBranchResolved;

    setSelectedLokasi(defaultLoc);
    const firstBahanWithStock =
      bahanBakuList.find((b) => getAvailableStockAtLokasi(defaultLoc, b.id) > 0) ||
      bahanBakuList[0];

    setItemsRetur(
      firstBahanWithStock
        ? [
            {
              bahanId: firstBahanWithStock.id,
              qtyRetur: '1',
              kondisi: 'Tidak Layak Pakai',
            },
          ]
        : []
    );
    setCatatan('');
    setFormError(null);
    setShowCreateModal(true);
  };

  const addItemRow = () => {
    if (bahanBakuList.length === 0) return;
    const candidate =
      bahanBakuList.find((b) => !itemsRetur.some((r) => r.bahanId === b.id)) || bahanBakuList[0];
    setItemsRetur((prev) => [
      ...prev,
      {
        bahanId: candidate.id,
        qtyRetur: '1',
        kondisi: 'Tidak Layak Pakai',
      },
    ]);
  };

  const removeItemRow = (index: number) => {
    setItemsRetur((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmitRetur = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedLokasi) {
      setFormError('Pilih lokasi stok (Cabang atau DC Pusat) terlebih dahulu.');
      return;
    }
    if (itemsRetur.length === 0) {
      setFormError('Tambahkan minimal 1 bahan baku yang akan diretur.');
      return;
    }
    if (!catatan.trim()) {
      setFormError('Harap isi catatan / alasan kondisi bahan baku tidak layak jual atau pakai.');
      return;
    }

    // Aggregate quantities per bahanId to prevent exceeding available stock across duplicate rows
    const qtyByBahan: Record<string, number> = {};
    const builtItems: ReturBahanItem[] = [];

    for (let i = 0; i < itemsRetur.length; i++) {
      const row = itemsRetur[i];
      const bahan = bahanBakuList.find((b) => b.id === row.bahanId);
      if (!bahan) {
        setFormError(`Baris #${i + 1}: Pilih bahan baku terlebih dahulu.`);
        return;
      }
      const qtyNum = Number(row.qtyRetur);
      if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
        setFormError(`Jumlah retur untuk "${bahan.nama}" harus lebih dari 0.`);
        return;
      }
      qtyByBahan[bahan.id] = (qtyByBahan[bahan.id] || 0) + qtyNum;
      const available = getAvailableStockAtLokasi(selectedLokasi, bahan.id);
      if (qtyByBahan[bahan.id] > available + 1e-9) {
        setFormError(
          `Jumlah retur "${bahan.nama}" (${qtyByBahan[bahan.id]} ${bahan.satuan}) melebihi stok tersedia di ${selectedLokasi} (${available} ${bahan.satuan}).`
        );
        return;
      }

      const hargaBeli = Number(bahan.hargaBeli) || 0;
      builtItems.push({
        bahanId: bahan.id,
        namaBahan: bahan.nama,
        satuan: bahan.satuan,
        kategori: bahan.kategori,
        qtyRetur: Number(qtyNum.toFixed(2)),
        hargaBeli,
        subtotalKerugian: Math.round(qtyNum * hargaBeli),
        kondisi: row.kondisi,
      });
    }

    const totalKerugian = builtItems.reduce((sum, item) => sum + item.subtotalKerugian, 0);
    const isDc = selectedLokasi === 'DC PUSAT';

    const newRetur: ReturBahanBaku = {
      id: 'rtr-' + Date.now(),
      noRetur: generateReturNo(selectedLokasi),
      tanggal: getTodayStr(),
      jam: getNowShortTime(),
      sumberLokasi: isDc ? 'DC PUSAT' : 'Cabang',
      cabang: selectedLokasi,
      petugasId: currentUser.id,
      petugasNama: currentUser.nama,
      petugasJabatan: currentUser.jabatan,
      items: builtItems,
      totalKerugian,
      catatan: catatan.trim(),
      status: isOwnerOrAdminDc ? 'Selesai' : 'Menunggu Verifikasi',
      ...(isOwnerOrAdminDc
        ? {
            verifikasiOleh: `${currentUser.nama} (${currentUser.jabatan})`,
            verifikasiWaktu: `${getTodayStr()} ${getNowShortTime()}`,
          }
        : {}),
      createdAt: new Date().toISOString(),
    };

    onAddReturBahan(newRetur);
    setShowCreateModal(false);
  };

  // Filter visible list
  const visibleReturList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return returBahanList
      .filter((r) => {
        const branchResolved =
          r.sumberLokasi === 'DC PUSAT'
            ? 'DC PUSAT'
            : getBranchName(r.cabang, dataCabangList) || r.cabang;

        if (!isRoving && branchResolved !== userBranchResolved) {
          return false;
        }
        if (isRoving && filterLokasi !== 'Semua' && branchResolved !== filterLokasi) {
          return false;
        }
        if (filterStatus !== 'Semua' && r.status !== filterStatus) {
          return false;
        }
        if (
          filterKondisi !== 'Semua' &&
          !(r.items || []).some((it) => it.kondisi === filterKondisi)
        ) {
          return false;
        }
        if (q) {
          const matchText =
            (r.noRetur || '').toLowerCase().includes(q) ||
            (r.petugasNama || '').toLowerCase().includes(q) ||
            (r.cabang || '').toLowerCase().includes(q) ||
            (r.catatan || '').toLowerCase().includes(q) ||
            (r.items || []).some((it) => (it.namaBahan || '').toLowerCase().includes(q));
          if (!matchText) return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) => {
        const da = `${a.tanggal || ''} ${a.jam || ''}`;
        const db = `${b.tanggal || ''} ${b.jam || ''}`;
        return db.localeCompare(da);
      });
  }, [
    returBahanList,
    dataCabangList,
    isRoving,
    userBranchResolved,
    filterLokasi,
    filterStatus,
    filterKondisi,
    search,
  ]);

  const activeRecords = visibleReturList.filter((r) => r.status !== 'Dibatalkan');
  const pendingCount = visibleReturList.filter((r) => r.status === 'Menunggu Verifikasi').length;
  const totalKerugian = activeRecords.reduce((sum, r) => sum + (Number(r.totalKerugian) || 0), 0);

  const lokasiPickerOptions = [
    ...(isOwnerOrAdminDc
      ? [
          {
            id: 'DC PUSAT',
            title: 'Gudang DC PUSAT',
            subtitle: 'Potong stok gudang pusat (stokDC)',
            badge: 'Pusat',
          },
        ]
      : []),
    ...storeBranches.map((c) => ({
      id: c.nama,
      title: c.nama,
      subtitle: c.alamat || 'Cabang Toko Operasional',
      badge: 'Cabang',
    })),
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <PackageX className="w-5 h-5 text-rose-600 dark:text-rose-400" />
            <h2 className="text-xl font-black text-slate-800 dark:text-slate-100">
              Retur Bahan Baku Tidak Layak Pakai / Jual
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Menu khusus pencatatan retur &amp; pemusnahan bahan baku yang kadaluarsa, rusak, basi, atau tidak layak jual/pakai.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          disabled={!operationalReadiness.isReady || bahanBakuList.length === 0}
          className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xl text-xs flex items-center gap-2 shadow-sm transition cursor-pointer self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Buat Retur Bahan Baku</span>
        </button>
      </div>

      {!operationalReadiness.isReady ? (
        <BranchOperationalGate
          menuLabel="Retur Bahan Baku"
          currentUser={currentUser}
          readiness={operationalReadiness}
          onNavigateToTab={onNavigateToTab}
        />
      ) : (
        <>
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Total Dokumen Retur
              </p>
              <p className="text-2xl font-black text-slate-800 dark:text-slate-100 mt-1 tabular-nums">
                {activeRecords.length}{' '}
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Dokumen
                </span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {activeRecords.reduce((acc, r) => acc + (r.items?.length || 0), 0)} item bahan baku diretur
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 dark:border-amber-800/60 p-4 shadow-xs">
              <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300 uppercase tracking-wider">
                Menunggu Verifikasi DC
              </p>
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                {pendingCount}{' '}
                <span className="text-xs font-semibold text-amber-700/80 dark:text-amber-300/80">
                  Pengajuan
                </span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Stok sudah terpotong otomatis saat diajukan
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-800/60 p-4 shadow-xs">
              <p className="text-[11px] font-bold text-rose-700 dark:text-rose-300 uppercase tracking-wider">
                Estimasi Nilai Bahan Retur
              </p>
              <p className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
                {formatRupiah(totalKerugian)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Berdasarkan harga beli modal bahan baku
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Cari No. Retur, nama bahan, petugas, catatan..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            {isRoving && (
              <div className="w-auto min-w-[160px]">
                <BottomSheetPickerTrigger
                  valueTitle={filterLokasi === 'Semua' ? 'Semua Lokasi' : filterLokasi}
                  onClick={() => setShowPickerFilterLokasi(true)}
                  size="sm"
                />
                <BottomSheetPicker
                  isOpen={showPickerFilterLokasi}
                  onClose={() => setShowPickerFilterLokasi(false)}
                  title="Filter Lokasi Retur"
                  selectedId={filterLokasi}
                  onSelect={(opt) => setFilterLokasi(String(opt.id))}
                  options={[
                    { id: 'Semua', title: 'Semua Lokasi', subtitle: 'Gabungan DC Pusat & seluruh cabang' },
                    { id: 'DC PUSAT', title: 'DC PUSAT', subtitle: 'Gudang distribusi pusat' },
                    ...storeBranches.map((c) => ({
                      id: c.nama,
                      title: c.nama,
                      subtitle: c.alamat || 'Cabang toko',
                    })),
                  ]}
                />
              </div>
            )}

            <div className="w-auto min-w-[155px]">
              <BottomSheetPickerTrigger
                valueTitle={filterStatus === 'Semua' ? 'Semua Status' : filterStatus}
                onClick={() => setShowPickerFilterStatus(true)}
                size="sm"
              />
              <BottomSheetPicker
                isOpen={showPickerFilterStatus}
                onClose={() => setShowPickerFilterStatus(false)}
                title="Filter Status Retur"
                selectedId={filterStatus}
                onSelect={(opt) => setFilterStatus(String(opt.id))}
                options={[
                  { id: 'Semua', title: 'Semua Status', subtitle: 'Tampilkan seluruh status' },
                  { id: 'Menunggu Verifikasi', title: 'Menunggu Verifikasi', subtitle: 'Belum diverifikasi Owner/Admin DC' },
                  { id: 'Selesai', title: 'Selesai', subtitle: 'Sudah diverifikasi' },
                  { id: 'Dibatalkan', title: 'Dibatalkan', subtitle: 'Retur dibatalkan & stok dikembalikan' },
                ]}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['Semua', ...KONDISI_OPTIONS.map((k) => k.id)].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilterKondisi(k)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    filterKondisi === k
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>

          {/* Retur History Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            {visibleReturList.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-2">
                <PackageX className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                  Belum ada catatan retur bahan baku
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500 max-w-md mx-auto">
                  Gunakan menu ini apabila ditemukan bahan baku yang kadaluarsa, rusak, basi, bocor, atau tidak layak pakai/jual agar stok tetap sinkron.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 uppercase font-bold text-[10px]">
                      <th className="py-3 px-4">No. Retur &amp; Waktu</th>
                      <th className="py-3 px-3">Lokasi Stok</th>
                      <th className="py-3 px-3">Bahan Baku Diretur &amp; Kondisi</th>
                      <th className="py-3 px-3 text-right">Nilai Modal</th>
                      <th className="py-3 px-3">Petugas &amp; Catatan</th>
                      <th className="py-3 px-3 text-center">Status</th>
                      {isOwnerOrAdminDc && <th className="py-3 px-4 text-center">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleReturList.map((r) => {
                      const isDc = r.sumberLokasi === 'DC PUSAT';
                      const branchDisplay = isDc
                        ? 'DC PUSAT'
                        : getBranchName(r.cabang, dataCabangList) || r.cabang;

                      return (
                        <tr
                          key={r.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition align-top"
                        >
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-black text-slate-800 dark:text-slate-100">
                              {r.noRetur}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {r.tanggal} • {r.jam} WIB
                            </div>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                isDc
                                  ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                                  : 'bg-orange-50 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300 border-orange-200 dark:border-orange-800'
                              }`}
                            >
                              {isDc ? (
                                <Warehouse className="w-3 h-3" />
                              ) : (
                                <Store className="w-3 h-3" />
                              )}
                              <span>{branchDisplay}</span>
                            </span>
                          </td>

                          <td className="py-3 px-3 min-w-[230px]">
                            <div className="space-y-1.5">
                              {(r.items || []).map((item, idx) => (
                                <div
                                  key={`${item.bahanId}-${idx}`}
                                  className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold text-slate-800 dark:text-slate-100">
                                      {item.namaBahan}
                                    </span>
                                    <span className="font-black text-rose-600 dark:text-rose-400 tabular-nums">
                                      -{item.qtyRetur} {item.satuan}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between gap-2 mt-1">
                                    <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 text-[10px] font-bold">
                                      {item.kondisi}
                                    </span>
                                    <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                                      {formatRupiah(item.subtotalKerugian)}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </td>

                          <td className="py-3 px-3 text-right font-black text-rose-600 dark:text-rose-400 whitespace-nowrap tabular-nums">
                            {formatRupiah(r.totalKerugian)}
                          </td>

                          <td className="py-3 px-3 max-w-xs">
                            <div className="font-bold text-slate-800 dark:text-slate-100">
                              {r.petugasNama}
                              {r.petugasJabatan && (
                                <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400 ml-1">
                                  ({r.petugasJabatan})
                                </span>
                              )}
                            </div>
                            {r.catatan && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                                &ldquo;{r.catatan}&rdquo;
                              </p>
                            )}
                            {r.verifikasiOleh && (
                              <p className="text-[10px] text-emerald-700 dark:text-emerald-400 mt-1">
                                {r.status === 'Dibatalkan' ? 'Dibatalkan' : 'Diverifikasi'}: {r.verifikasiOleh}
                                {r.verifikasiWaktu ? ` (${r.verifikasiWaktu})` : ''}
                              </p>
                            )}
                            {r.catatanVerifikasi && (
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 italic">
                                Catatan DC: {r.catatanVerifikasi}
                              </p>
                            )}
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <span
                              className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                                r.status === 'Selesai'
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                  : r.status === 'Menunggu Verifikasi'
                                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                  : 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                              }`}
                            >
                              {r.status}
                            </span>
                          </td>

                          {isOwnerOrAdminDc && (
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <div className="flex items-center justify-center gap-1.5">
                                {r.status === 'Menunggu Verifikasi' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setVerifikasiTarget(r);
                                      setCatatanVerifikasi('');
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                                    title="Verifikasi retur bahan baku"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Verifikasi</span>
                                  </button>
                                )}
                                {r.status !== 'Dibatalkan' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBatalTarget(r);
                                      setAlasanBatal('');
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                                    title="Batalkan retur dan kembalikan stok"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Batal</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* MODAL: Buat Retur Bahan Baku */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                <h3 className="font-black text-slate-800 dark:text-slate-100 text-base">
                  Form Retur Bahan Baku Tidak Layak Pakai / Jual
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="font-semibold">{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitRetur} className="space-y-4">
              {/* Lokasi Stok */}
              <div>
                {isRoving ? (
                  <>
                    <BottomSheetPickerTrigger
                      label="Lokasi Stok Bahan yang Diretur"
                      valueTitle={selectedLokasi === 'DC PUSAT' ? 'Gudang DC PUSAT' : selectedLokasi}
                      onClick={() => setShowPickerFormLokasi(true)}
                    />
                    <BottomSheetPicker
                      isOpen={showPickerFormLokasi}
                      onClose={() => setShowPickerFormLokasi(false)}
                      title="Pilih Lokasi Stok Bahan Baku"
                      selectedId={selectedLokasi}
                      onSelect={(opt) => setSelectedLokasi(String(opt.id))}
                      options={lokasiPickerOptions}
                    />
                  </>
                ) : (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                    <span className="font-bold text-slate-600 dark:text-slate-300">
                      Lokasi Stok Cabang
                    </span>
                    <span className="font-black text-slate-800 dark:text-slate-100">
                      {selectedLokasi}
                    </span>
                  </div>
                )}
              </div>

              {/* Item List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700 dark:text-slate-200">
                    Daftar Bahan Baku Tidak Layak <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={addItemRow}
                    className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold flex items-center gap-1 cursor-pointer transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Bahan</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {itemsRetur.map((row, idx) => {
                    const bahan = bahanBakuList.find((b) => b.id === row.bahanId);
                    const available = getAvailableStockAtLokasi(selectedLokasi, row.bahanId);
                    const qtyNum = Number(row.qtyRetur) || 0;
                    const subtotal = Math.round(qtyNum * (Number(bahan?.hargaBeli) || 0));

                    return (
                      <div
                        key={idx}
                        className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1">
                            <BottomSheetPickerTrigger
                              label={`Bahan #${idx + 1}`}
                              valueTitle={bahan ? `${bahan.nama} (Stok: ${available} ${bahan.satuan})` : ''}
                              placeholder="Pilih bahan baku..."
                              onClick={() => setPickerBahanRowIdx(idx)}
                              size="sm"
                            />
                          </div>
                          {itemsRetur.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeItemRow(idx)}
                              className="p-2 mt-5 rounded-lg bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 cursor-pointer"
                              title="Hapus baris"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              Jumlah Retur ({bahan?.satuan || 'unit'}) — Maks: {available}
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              max={available > 0 ? available : undefined}
                              required
                              value={row.qtyRetur}
                              onChange={(e) => {
                                const val = e.target.value;
                                setItemsRetur((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, qtyRetur: val } : it))
                                );
                              }}
                              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl font-black tabular-nums text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                            />
                          </div>

                          <div>
                            <BottomSheetPickerTrigger
                              label="Kondisi Tidak Layak"
                              valueTitle={row.kondisi}
                              onClick={() => setPickerKondisiRowIdx(idx)}
                              size="sm"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                          <span className="text-slate-500 dark:text-slate-400">
                            Harga Beli: {formatRupiah(bahan?.hargaBeli || 0)} / {bahan?.satuan || 'unit'}
                          </span>
                          <span className="font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                            Estimasi Nilai: {formatRupiah(subtotal)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Catatan */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Keterangan / Alasan Retur Bahan <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="Contoh: Kemasan bocor saat penyimpanan / bahan berjamur & lewat tanggal expired..."
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200">
                Stok bahan baku di <strong>{selectedLokasi}</strong> akan otomatis berkurang sesuai jumlah yang diretur agar tidak terpakai dalam produksi maupun penjualan.
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 transition"
                >
                  <Check className="w-4 h-4" />
                  <span>Simpan Retur &amp; Potong Stok</span>
                </button>
              </div>
            </form>

            {/* Row-level BottomSheetPickers */}
            <BottomSheetPicker
              isOpen={pickerBahanRowIdx !== null}
              onClose={() => setPickerBahanRowIdx(null)}
              title={`Pilih Bahan Baku (${selectedLokasi})`}
              selectedId={pickerBahanRowIdx !== null ? itemsRetur[pickerBahanRowIdx]?.bahanId || '' : ''}
              onSelect={(opt) => {
                if (pickerBahanRowIdx === null) return;
                const newBahanId = String(opt.id);
                setItemsRetur((prev) =>
                  prev.map((it, i) => (i === pickerBahanRowIdx ? { ...it, bahanId: newBahanId } : it))
                );
              }}
              options={bahanBakuList.map((b) => {
                const avail = getAvailableStockAtLokasi(selectedLokasi, b.id);
                const isAktifLokasi = isBahanActiveForBranch(b, selectedLokasi, dataCabangList);
                return {
                  id: b.id,
                  title: !isAktifLokasi
                    ? `${b.nama} (${b.status === 'Nonaktif' ? 'Nonaktif' : 'Nonaktif di cabang ini'})`
                    : b.nama,
                  subtitle: `${b.kategori} • Harga: ${formatRupiah(b.hargaBeli)}/${b.satuan}`,
                  badge: `Stok: ${avail} ${b.satuan}`,
                };
              })}
            />

            <BottomSheetPicker
              isOpen={pickerKondisiRowIdx !== null}
              onClose={() => setPickerKondisiRowIdx(null)}
              title="Pilih Kondisi Bahan Tidak Layak"
              selectedId={pickerKondisiRowIdx !== null ? itemsRetur[pickerKondisiRowIdx]?.kondisi || '' : ''}
              onSelect={(opt) => {
                if (pickerKondisiRowIdx === null) return;
                const newKondisi = opt.id as KondisiReturBahan;
                setItemsRetur((prev) =>
                  prev.map((it, i) => (i === pickerKondisiRowIdx ? { ...it, kondisi: newKondisi } : it))
                );
              }}
              options={KONDISI_OPTIONS}
            />
          </div>
        </div>
      )}

      {/* MODAL: Verifikasi Retur (Owner / Admin DC Pusat) */}
      {verifikasiTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-5 h-5" />
              <h3 className="font-black text-slate-800 dark:text-slate-100 text-sm">
                Verifikasi Retur {verifikasiTarget.noRetur}
              </h3>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Konfirmasi bahwa laporan retur bahan baku tidak layak pakai/jual dari <strong>{verifikasiTarget.cabang}</strong> telah diterima dan diverifikasi.
            </p>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                Catatan Verifikasi (Opsional)
              </label>
              <input
                type="text"
                placeholder="Contoh: Barang rusak sudah dimusnahkan / ditarik kurir DC"
                value={catatanVerifikasi}
                onChange={(e) => setCatatanVerifikasi(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setVerifikasiTarget(null)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  onVerifikasiReturBahan(verifikasiTarget.id, catatanVerifikasi.trim() || undefined);
                  setVerifikasiTarget(null);
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl cursor-pointer"
              >
                Ya, Verifikasi Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Batalkan Retur & Kembalikan Stok */}
      {batalTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-black text-slate-800 dark:text-slate-100 text-sm">
                Batalkan Retur {batalTarget.noRetur}?
              </h3>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Pembatalan akan mengubah status menjadi <strong>Dibatalkan</strong> dan <strong>mengembalikan seluruh jumlah stok bahan baku</strong> ke {batalTarget.cabang}.
            </p>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                Alasan Pembatalan <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                placeholder="Contoh: Salah input jumlah atau salah pilih bahan"
                value={alasanBatal}
                onChange={(e) => setAlasanBatal(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setBatalTarget(null)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl cursor-pointer"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={!alasanBatal.trim()}
                onClick={() => {
                  onBatalkanReturBahan(batalTarget.id, alasanBatal.trim());
                  setBatalTarget(null);
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-xl cursor-pointer"
              >
                Batalkan &amp; Kembalikan Stok
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
