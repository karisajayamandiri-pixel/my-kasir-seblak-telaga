import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  FileSpreadsheet,
  Filter,
  Image as ImageIcon,
  MapPin,
  Search,
  Truck,
  Upload,
  X,
  AlertTriangle,
} from 'lucide-react';
import { DataCabang, Karyawan, SetoranToko, StatusSetoranToko } from '../types';
import { compressImage, formatRupiah, getNowShortTime, getTodayStr } from '../utils/storage';
import { getBranchName, getStoreBranchNames } from '../utils/branchHelper';
import { BottomSheetPicker, BottomSheetPickerTrigger } from './BottomSheetPicker';

interface SetoranTokoViewProps {
  currentUser: Karyawan;
  setoranTokoList: SetoranToko[];
  dataCabangList: DataCabang[];
  onConfirmSetoranToko: (payload: {
    setoranId: string;
    nominalDiterima: number;
    selisih: number;
    fotoBuktiUrl: string;
    catatanKonfirmasi?: string;
    tanggalSetor: string;
    jamSetor: string;
  }) => void;
}

const NAMA_BULAN = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function formatBulanLabel(ym: string): string {
  const [y, m] = ym.split('-');
  const idx = Number(m) - 1;
  if (!y || isNaN(idx) || idx < 0 || idx > 11) return ym;
  return `${NAMA_BULAN[idx]} ${y}`;
}

export const SetoranTokoView: React.FC<SetoranTokoViewProps> = ({
  currentUser,
  setoranTokoList,
  dataCabangList,
  onConfirmSetoranToko,
}) => {
  const [subTab, setSubTab] = useState<'daftar' | 'rekapan'>('daftar');
  const [statusFilter, setStatusFilter] = useState<'SEMUA' | StatusSetoranToko>('SEMUA');
  const [cabangFilter, setCabangFilter] = useState<string>('SEMUA');
  const [bulanFilter, setBulanFilter] = useState<string>(''); // '' = semua bulan
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showCabangPicker, setShowCabangPicker] = useState(false);

  // Selected month for monthly branch breakdown
  const [selectedRecapMonth, setSelectedRecapMonth] = useState<string>(() =>
    getTodayStr().slice(0, 7)
  );

  // Confirm Receive Modal State
  const [confirmTarget, setConfirmTarget] = useState<SetoranToko | null>(null);
  const [nominalDiterimaInput, setNominalDiterimaInput] = useState<string>('');
  const [fotoBuktiUrl, setFotoBuktiUrl] = useState<string>('');
  const [fotoBuktiSizeKb, setFotoBuktiSizeKb] = useState<number>(0);
  const [catatanInput, setCatatanInput] = useState<string>('');
  const [isCompressingPhoto, setIsCompressingPhoto] = useState<boolean>(false);
  const [photoError, setPhotoError] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);

  // Detail / Photo Preview Modal
  const [previewTarget, setPreviewTarget] = useState<SetoranToko | null>(null);

  const resolveBranch = (raw?: string) => getBranchName(raw, dataCabangList) || raw || '-';

  const branchOptions = useMemo(() => {
    const names = new Set<string>(getStoreBranchNames(dataCabangList));
    setoranTokoList.forEach((s) => {
      const b = resolveBranch(s.cabang);
      if (b && b !== '-') names.add(b);
    });
    return Array.from(names);
  }, [dataCabangList, setoranTokoList]);

  // Normalized & sorted newest-first list
  const sortedList = useMemo(() => {
    return [...setoranTokoList].sort((a, b) => {
      const dateCmp = (b.tanggal || '').localeCompare(a.tanggal || '');
      if (dateCmp !== 0) return dateCmp;
      return (b.jam || '').localeCompare(a.jam || '');
    });
  }, [setoranTokoList]);

  // Filtered list for Daftar Setoran Toko
  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedList.filter((item) => {
      if (statusFilter !== 'SEMUA' && item.status !== statusFilter) return false;
      const itemBranch = resolveBranch(item.cabang);
      if (cabangFilter !== 'SEMUA' && itemBranch !== cabangFilter) return false;
      if (bulanFilter && !(item.tanggal || '').startsWith(bulanFilter)) return false;
      if (q) {
        const hay = `${item.noSuratJalan} ${item.driverNama} ${itemBranch} ${item.tanggal}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sortedList, statusFilter, cabangFilter, bulanFilter, searchQuery, dataCabangList]);

  // Summary KPIs across active branch/month/search (ignoring statusFilter so pending total always stays visible)
  const summaryStats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let totalBelumSetorNominal = 0;
    let totalBelumSetorCount = 0;
    let totalSudahSetorNominal = 0;
    let totalSudahSetorCount = 0;
    let totalSelisih = 0;

    sortedList.forEach((item) => {
      const itemBranch = resolveBranch(item.cabang);
      if (cabangFilter !== 'SEMUA' && itemBranch !== cabangFilter) return;
      if (bulanFilter && !(item.tanggal || '').startsWith(bulanFilter)) return;
      if (q) {
        const hay = `${item.noSuratJalan} ${item.driverNama} ${itemBranch} ${item.tanggal}`.toLowerCase();
        if (!hay.includes(q)) return;
      }

      const nominal = Number(item.nominalSetoran) || 0;
      if (item.status === 'BELUM SETOR') {
        totalBelumSetorNominal += nominal;
        totalBelumSetorCount += 1;
      } else {
        const diterima = Number(item.nominalDiterima ?? nominal) || 0;
        const selisih =
          item.selisih !== undefined ? Number(item.selisih) || 0 : diterima - nominal;
        totalSudahSetorNominal += diterima;
        totalSudahSetorCount += 1;
        totalSelisih += selisih;
      }
    });

    return {
      totalBelumSetorNominal,
      totalBelumSetorCount,
      totalSudahSetorNominal,
      totalSudahSetorCount,
      totalSelisih,
    };
  }, [sortedList, cabangFilter, bulanFilter, searchQuery, dataCabangList]);

  // Monthly Recap grouped by YYYY-MM
  const monthlyRecapList = useMemo(() => {
    const map = new Map<
      string,
      {
        bulan: string;
        totalTransaksi: number;
        belumSetorCount: number;
        belumSetorNominal: number;
        sudahSetorCount: number;
        sudahSetorDiterima: number;
        totalNominalSetoran: number;
        totalSelisih: number;
      }
    >();

    sortedList.forEach((item) => {
      const ym = (item.tanggal || '').slice(0, 7);
      if (!ym || ym.length !== 7) return;
      const itemBranch = resolveBranch(item.cabang);
      if (cabangFilter !== 'SEMUA' && itemBranch !== cabangFilter) return;

      const cur = map.get(ym) || {
        bulan: ym,
        totalTransaksi: 0,
        belumSetorCount: 0,
        belumSetorNominal: 0,
        sudahSetorCount: 0,
        sudahSetorDiterima: 0,
        totalNominalSetoran: 0,
        totalSelisih: 0,
      };

      const nominal = Number(item.nominalSetoran) || 0;
      cur.totalTransaksi += 1;
      cur.totalNominalSetoran += nominal;

      if (item.status === 'BELUM SETOR') {
        cur.belumSetorCount += 1;
        cur.belumSetorNominal += nominal;
      } else {
        const diterima = Number(item.nominalDiterima ?? nominal) || 0;
        const selisih =
          item.selisih !== undefined ? Number(item.selisih) || 0 : diterima - nominal;
        cur.sudahSetorCount += 1;
        cur.sudahSetorDiterima += diterima;
        cur.totalSelisih += selisih;
      }

      map.set(ym, cur);
    });

    return Array.from(map.values()).sort((a, b) => b.bulan.localeCompare(a.bulan));
  }, [sortedList, cabangFilter, dataCabangList]);

  // Active month for branch breakdown
  const activeBreakdownMonth = useMemo(() => {
    if (selectedRecapMonth && monthlyRecapList.some((m) => m.bulan === selectedRecapMonth)) {
      return selectedRecapMonth;
    }
    return monthlyRecapList[0]?.bulan || selectedRecapMonth || getTodayStr().slice(0, 7);
  }, [selectedRecapMonth, monthlyRecapList]);

  const branchBreakdownForMonth = useMemo(() => {
    const map = new Map<
      string,
      {
        cabang: string;
        jumlah: number;
        belumSetorCount: number;
        belumSetorNominal: number;
        sudahSetorCount: number;
        sudahSetorDiterima: number;
        totalNominalSetoran: number;
        totalSelisih: number;
      }
    >();

    sortedList.forEach((item) => {
      if (!(item.tanggal || '').startsWith(activeBreakdownMonth)) return;
      const cabangName = resolveBranch(item.cabang);
      if (cabangFilter !== 'SEMUA' && cabangName !== cabangFilter) return;

      const cur = map.get(cabangName) || {
        cabang: cabangName,
        jumlah: 0,
        belumSetorCount: 0,
        belumSetorNominal: 0,
        sudahSetorCount: 0,
        sudahSetorDiterima: 0,
        totalNominalSetoran: 0,
        totalSelisih: 0,
      };

      const nominal = Number(item.nominalSetoran) || 0;
      cur.jumlah += 1;
      cur.totalNominalSetoran += nominal;

      if (item.status === 'BELUM SETOR') {
        cur.belumSetorCount += 1;
        cur.belumSetorNominal += nominal;
      } else {
        const diterima = Number(item.nominalDiterima ?? nominal) || 0;
        const selisih =
          item.selisih !== undefined ? Number(item.selisih) || 0 : diterima - nominal;
        cur.sudahSetorCount += 1;
        cur.sudahSetorDiterima += diterima;
        cur.totalSelisih += selisih;
      }

      map.set(cabangName, cur);
    });

    return Array.from(map.values()).sort((a, b) => a.cabang.localeCompare(b.cabang));
  }, [sortedList, activeBreakdownMonth, cabangFilter, dataCabangList]);

  const openConfirmModal = (item: SetoranToko) => {
    setConfirmTarget(item);
    setNominalDiterimaInput(String(Number(item.nominalSetoran) || 0));
    setFotoBuktiUrl('');
    setFotoBuktiSizeKb(0);
    setCatatanInput('');
    setPhotoError('');
    setFormError('');
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    setFormError('');
    setIsCompressingPhoto(true);
    try {
      const compressed = await compressImage(file, 800, 0.6);
      setFotoBuktiUrl(compressed.dataUrl);
      setFotoBuktiSizeKb(compressed.sizeKb);
    } catch (err: any) {
      setPhotoError(err?.message || 'Gagal memproses foto bukti');
      setFotoBuktiUrl('');
      setFotoBuktiSizeKb(0);
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const parsedNominalDiterima = Number(nominalDiterimaInput.replace(/[^\d]/g, '')) || 0;
  const targetNominalSetoran = Number(confirmTarget?.nominalSetoran) || 0;
  const liveSelisih = parsedNominalDiterima - targetNominalSetoran;

  const handleSubmitConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTarget) return;

    if (nominalDiterimaInput.trim() === '' || parsedNominalDiterima < 0) {
      setFormError('Masukkan nominal uang yang diterima.');
      return;
    }
    if (!fotoBuktiUrl) {
      setFormError('Foto bukti serah terima uang wajib diunggah.');
      return;
    }

    const tanggalSetor = getTodayStr();
    const jamSetor = getNowShortTime();

    onConfirmSetoranToko({
      setoranId: confirmTarget.id,
      nominalDiterima: parsedNominalDiterima,
      selisih: liveSelisih,
      fotoBuktiUrl,
      catatanKonfirmasi: catatanInput.trim() || undefined,
      tanggalSetor,
      jamSetor,
    });

    setNoticeBanner(
      `Setoran ${confirmTarget.noSuratJalan} (${resolveBranch(confirmTarget.cabang)}) dikonfirmasi SUDAH SETOR sebesar ${formatRupiah(parsedNominalDiterima)}${
        liveSelisih !== 0
          ? ` (Selisih ${liveSelisih > 0 ? '+' : ''}${formatRupiah(liveSelisih)})`
          : ''
      }.`
    );
    setConfirmTarget(null);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Banknote className="w-5 h-5 text-orange-600 dark:text-orange-400 shrink-0" />
            <h2 className="text-xl font-black text-slate-800 dark:text-slate-100">
              Setoran Toko (DC Pusat)
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Pantau setoran uang toko dari cabang yang dibawa Driver hingga serah terima ke Admin DC Pusat.
          </p>
        </div>

        {/* Sub-tab Switcher */}
        <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('daftar')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              subTab === 'daftar'
                ? 'bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Banknote className="w-3.5 h-3.5" />
            <span>Daftar Setoran</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rekapan')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              subTab === 'rekapan'
                ? 'bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Rekapan Bulanan</span>
          </button>
        </div>
      </div>

      {/* Notice Banner */}
      {noticeBanner && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl flex items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-200 font-bold">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{noticeBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setNoticeBanner(null)}
            className="text-emerald-700 dark:text-emerald-300 hover:opacity-75 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {/* KPI 1: Total Uang Masih BELUM SETOR */}
        <div className="bg-gradient-to-br from-red-600 to-orange-600 text-white rounded-2xl p-4 shadow-md shadow-red-600/15">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-red-100">
              Total Uang Belum Setor
            </span>
            <Clock className="w-4 h-4 text-amber-200 shrink-0" />
          </div>
          <div className="text-2xl font-black mt-1.5 tabular-nums tracking-tight">
            {formatRupiah(summaryStats.totalBelumSetorNominal)}
          </div>
          <p className="text-[11px] text-red-100 mt-1 font-medium tabular-nums">
            {summaryStats.totalBelumSetorCount} setoran masih dipegang Driver
          </p>
        </div>

        {/* KPI 2: Total Sudah Setor */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Sudah Setor (Diterima)
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="text-2xl font-black mt-1.5 text-emerald-700 dark:text-emerald-400 tabular-nums tracking-tight">
            {formatRupiah(summaryStats.totalSudahSetorNominal)}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {summaryStats.totalSudahSetorCount} setoran telah diterima DC Pusat
          </p>
        </div>

        {/* KPI 3: Total Selisih */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Akumulasi Selisih Setoran
            </span>
            <AlertTriangle
              className={`w-4 h-4 shrink-0 ${
                summaryStats.totalSelisih < 0
                  ? 'text-red-500'
                  : summaryStats.totalSelisih > 0
                  ? 'text-blue-500'
                  : 'text-emerald-500'
              }`}
            />
          </div>
          <div
            className={`text-2xl font-black mt-1.5 tabular-nums tracking-tight ${
              summaryStats.totalSelisih < 0
                ? 'text-red-600 dark:text-red-400'
                : summaryStats.totalSelisih > 0
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-800 dark:text-slate-100'
            }`}
          >
            {summaryStats.totalSelisih > 0 ? '+' : ''}
            {formatRupiah(summaryStats.totalSelisih)}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {summaryStats.totalSelisih < 0
              ? 'Terdapat kurang setor dari driver'
              : summaryStats.totalSelisih > 0
              ? 'Terdapat lebih setor dari driver'
              : 'Semua nominal diterima sesuai (pas)'}
          </p>
        </div>
      </div>

      {subTab === 'daftar' ? (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3 shadow-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Segmented Filter: BELUM SETOR / SUDAH SETOR */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'SEMUA', label: 'Semua Status' },
                    { id: 'BELUM SETOR', label: 'BELUM SETOR' },
                    { id: 'SUDAH SETOR', label: 'SUDAH SETOR' },
                  ] as const
                ).map((opt) => {
                  const active = statusFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStatusFilter(opt.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer min-h-[40px] ${
                        active
                          ? opt.id === 'BELUM SETOR'
                            ? 'bg-red-600 text-white shadow-xs'
                            : opt.id === 'SUDAH SETOR'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-800 dark:bg-orange-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Search, Branch & Month Filters */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="relative flex-1 min-w-[180px] sm:flex-initial sm:w-52">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari No. SJ / Driver / Cabang..."
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 min-h-[40px]"
                  />
                </div>

                <div>
                  <BottomSheetPickerTrigger
                    valueTitle={cabangFilter === 'SEMUA' ? 'Semua Cabang' : cabangFilter}
                    onClick={() => setShowCabangPicker(true)}
                    size="sm"
                    icon={<MapPin size={14} />}
                    className="min-w-[140px] min-h-[40px]"
                  />
                  <BottomSheetPicker
                    isOpen={showCabangPicker}
                    onClose={() => setShowCabangPicker(false)}
                    title="Filter Cabang Setoran"
                    selectedId={cabangFilter}
                    onSelect={(opt) => setCabangFilter(String(opt.id))}
                    options={[
                      { id: 'SEMUA', title: 'Semua Cabang', subtitle: 'Tampilkan setoran dari seluruh cabang' },
                      ...branchOptions.map((b) => ({
                        id: b,
                        title: b,
                        subtitle: 'Cabang Operasional',
                      })),
                    ]}
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="month"
                    value={bulanFilter}
                    onChange={(e) => setBulanFilter(e.target.value)}
                    aria-label="Filter Bulan"
                    className="px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[40px]"
                  />
                  {bulanFilter && (
                    <button
                      type="button"
                      onClick={() => setBulanFilter('')}
                      title="Reset filter bulan"
                      className="px-2.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer min-h-[40px]"
                    >
                      Semua Bulan
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Empty State */}
          {filteredList.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center">
              <Truck className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                Belum ada data setoran toko untuk filter ini
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Data setoran akan masuk otomatis dengan status <strong>BELUM SETOR</strong> saat Driver menekan tombol konfirmasi diterima pada pengiriman Surat Jalan.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile-Friendly Card List (< md) */}
              <div className="md:hidden space-y-3">
                {filteredList.map((item) => {
                  const isBelum = item.status === 'BELUM SETOR';
                  const cabangName = resolveBranch(item.cabang);
                  const nominal = Number(item.nominalSetoran) || 0;
                  const diterima = Number(item.nominalDiterima ?? nominal) || 0;
                  const selisih =
                    item.selisih !== undefined ? Number(item.selisih) || 0 : diterima - nominal;

                  return (
                    <div
                      key={item.id}
                      className={`bg-white dark:bg-slate-900 rounded-2xl border p-4 space-y-3 shadow-xs ${
                        isBelum
                          ? 'border-red-200 dark:border-red-900/60'
                          : 'border-emerald-200 dark:border-emerald-900/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-black text-slate-800 dark:text-slate-100 block">
                            {item.noSuratJalan}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {item.tanggal} {item.jam ? `• ${item.jam}` : ''}
                          </span>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black tracking-wide uppercase shrink-0 ${
                            isBelum
                              ? 'bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800'
                              : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                            Cabang
                          </span>
                          <span className="font-bold text-slate-800 dark:text-slate-100">
                            {cabangName}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                            Nama Driver
                          </span>
                          <span className="font-bold text-slate-800 dark:text-slate-100">
                            {item.driverNama}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                            Nominal Setoran
                          </span>
                          <span className="font-black text-slate-900 dark:text-white tabular-nums">
                            {formatRupiah(nominal)}
                          </span>
                        </div>
                        {!isBelum && (
                          <div>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                              Diterima DC Pusat
                            </span>
                            <span className="font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {formatRupiah(diterima)}
                            </span>
                          </div>
                        )}
                      </div>

                      {!isBelum && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1">
                          <div>
                            {selisih !== 0 ? (
                              <span
                                className={`font-extrabold tabular-nums ${
                                  selisih < 0
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-blue-600 dark:text-blue-400'
                                }`}
                              >
                                Selisih: {selisih > 0 ? '+' : ''}
                                {formatRupiah(selisih)} ({selisih < 0 ? 'Kurang' : 'Lebih'})
                              </span>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                Nominal Sesuai (Pas)
                              </span>
                            )}
                            {item.tanggalSetor && (
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                Disetor {item.tanggalSetor} {item.jamSetor || ''}
                              </div>
                            )}
                            {!item.fotoBuktiUrl && (
                              <div className="text-[10px] text-slate-400 dark:text-slate-500">
                                Foto dihapus otomatis (&gt;24 jam)
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => setPreviewTarget(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs cursor-pointer min-h-[40px]"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{item.fotoBuktiUrl ? 'Lihat Bukti' : 'Detail Laporan'}</span>
                          </button>
                        </div>
                      )}

                      {isBelum && (
                        <button
                          type="button"
                          onClick={() => openConfirmModal(item)}
                          className="w-full min-h-[44px] py-2.5 px-4 bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-700 hover:to-orange-700 text-white font-black rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition cursor-pointer active:scale-98"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Konfirmasi Terima Uang</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        <th className="py-3 px-4">Tanggal</th>
                        <th className="py-3 px-4">Cabang</th>
                        <th className="py-3 px-4">Nama Driver</th>
                        <th className="py-3 px-4">No. Surat Jalan</th>
                        <th className="py-3 px-4 text-right">Nominal Setoran</th>
                        <th className="py-3 px-4 text-center">Status Uang</th>
                        <th className="py-3 px-4 text-right">Diterima & Selisih</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredList.map((item) => {
                        const isBelum = item.status === 'BELUM SETOR';
                        const cabangName = resolveBranch(item.cabang);
                        const nominal = Number(item.nominalSetoran) || 0;
                        const diterima = Number(item.nominalDiterima ?? nominal) || 0;
                        const selisih =
                          item.selisih !== undefined
                            ? Number(item.selisih) || 0
                            : diterima - nominal;

                        return (
                          <tr
                            key={item.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="py-3 px-4 whitespace-nowrap tabular-nums text-slate-700 dark:text-slate-200">
                              <div className="font-bold">{item.tanggal}</div>
                              {item.jam && (
                                <div className="text-[10px] text-slate-400">{item.jam}</div>
                              )}
                            </td>
                            <td className="py-3 px-4 font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                              {cabangName}
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                              {item.driverNama}
                            </td>
                            <td className="py-3 px-4 font-mono font-bold text-orange-700 dark:text-orange-400 whitespace-nowrap">
                              {item.noSuratJalan}
                            </td>
                            <td className="py-3 px-4 text-right font-black text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                              {formatRupiah(nominal)}
                            </td>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black tracking-wide uppercase ${
                                  isBelum
                                    ? 'bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800'
                                    : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                }`}
                              >
                                {item.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap tabular-nums">
                              {isBelum ? (
                                <span className="text-[11px] text-slate-400">Menunggu setor</span>
                              ) : (
                                <div>
                                  <div className="font-bold text-emerald-700 dark:text-emerald-400">
                                    {formatRupiah(diterima)}
                                  </div>
                                  {selisih !== 0 ? (
                                    <div
                                      className={`text-[10px] font-extrabold ${
                                        selisih < 0
                                          ? 'text-red-600 dark:text-red-400'
                                          : 'text-blue-600 dark:text-blue-400'
                                      }`}
                                    >
                                      Selisih: {selisih > 0 ? '+' : ''}
                                      {formatRupiah(selisih)}
                                    </div>
                                  ) : (
                                    <div className="text-[10px] text-slate-400">Pas</div>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {isBelum ? (
                                <button
                                  type="button"
                                  onClick={() => openConfirmModal(item)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-700 hover:to-orange-700 text-white font-bold rounded-lg text-[11px] shadow-xs transition cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Konfirmasi Terima Uang</span>
                                </button>
                              ) : (
                                <div className="inline-flex flex-col items-end gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewTarget(item)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-lg text-[11px] transition cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>{item.fotoBuktiUrl ? 'Lihat Bukti' : 'Detail Laporan'}</span>
                                  </button>
                                  {!item.fotoBuktiUrl && (
                                    <span className="text-[10px] text-slate-400 dark:text-slate-500">
                                      Foto dihapus (&gt;24 jam)
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        /* REKAPAN BULANAN */
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                  <span>Rekapan Setoran Toko Per Bulan</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Klik salah satu bulan untuk melihat rincian setoran per cabang pada bulan tersebut.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <BottomSheetPickerTrigger
                  valueTitle={cabangFilter === 'SEMUA' ? 'Semua Cabang' : cabangFilter}
                  onClick={() => setShowCabangPicker(true)}
                  size="sm"
                  icon={<Filter size={14} />}
                  className="min-w-[140px]"
                />
                <BottomSheetPicker
                  isOpen={showCabangPicker}
                  onClose={() => setShowCabangPicker(false)}
                  title="Filter Cabang Rekapan"
                  selectedId={cabangFilter}
                  onSelect={(opt) => setCabangFilter(String(opt.id))}
                  options={[
                    { id: 'SEMUA', title: 'Semua Cabang', subtitle: 'Akumulasi seluruh cabang' },
                    ...branchOptions.map((b) => ({
                      id: b,
                      title: b,
                      subtitle: 'Cabang Operasional',
                    })),
                  ]}
                />
              </div>
            </div>

            {monthlyRecapList.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Belum ada riwayat setoran toko untuk direkap per bulan.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <th className="py-2.5 px-3">Bulan</th>
                      <th className="py-2.5 px-3 text-center">Jml SJ</th>
                      <th className="py-2.5 px-3 text-right">Belum Setor</th>
                      <th className="py-2.5 px-3 text-right">Sudah Setor (Diterima)</th>
                      <th className="py-2.5 px-3 text-right">Total Nominal Setoran</th>
                      <th className="py-2.5 px-3 text-right">Selisih</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {monthlyRecapList.map((row) => {
                      const isSelected = row.bulan === activeBreakdownMonth;
                      return (
                        <tr
                          key={row.bulan}
                          onClick={() => setSelectedRecapMonth(row.bulan)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-orange-50/80 dark:bg-orange-950/30'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-3 px-3 font-extrabold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                            <span>{formatBulanLabel(row.bulan)}</span>
                            <span className="ml-2 text-[10px] font-mono text-slate-400">
                              {row.bulan}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center font-bold tabular-nums">
                            {row.totalTransaksi}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                            <div className="font-black text-red-600 dark:text-red-400">
                              {formatRupiah(row.belumSetorNominal)}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {row.belumSetorCount} SJ
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                            <div className="font-black text-emerald-700 dark:text-emerald-400">
                              {formatRupiah(row.sudahSetorDiterima)}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {row.sudahSetorCount} SJ
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                            {formatRupiah(row.totalNominalSetoran)}
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-extrabold tabular-nums whitespace-nowrap ${
                              row.totalSelisih < 0
                                ? 'text-red-600 dark:text-red-400'
                                : row.totalSelisih > 0
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {row.totalSelisih > 0 ? '+' : ''}
                            {formatRupiah(row.totalSelisih)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Per-Cabang Breakdown for Selected Month */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Rincian Per Cabang — {formatBulanLabel(activeBreakdownMonth)}
              </h4>
              <input
                type="month"
                value={activeBreakdownMonth}
                onChange={(e) => {
                  if (e.target.value) setSelectedRecapMonth(e.target.value);
                }}
                className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200"
              />
            </div>

            {branchBreakdownForMonth.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Tidak ada setoran toko pada bulan {formatBulanLabel(activeBreakdownMonth)}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <th className="py-2.5 px-3">Cabang</th>
                      <th className="py-2.5 px-3 text-center">Total SJ</th>
                      <th className="py-2.5 px-3 text-right">Belum Setor</th>
                      <th className="py-2.5 px-3 text-right">Sudah Setor (Diterima)</th>
                      <th className="py-2.5 px-3 text-right">Selisih</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {branchBreakdownForMonth.map((b) => (
                      <tr key={b.cabang}>
                        <td className="py-2.5 px-3 font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                          {b.cabang}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold tabular-nums">
                          {b.jumlah}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                          <span className="font-bold text-red-600 dark:text-red-400">
                            {formatRupiah(b.belumSetorNominal)}
                          </span>
                          <span className="text-[10px] text-slate-400 ml-1">
                            ({b.belumSetorCount})
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                          <span className="font-bold text-emerald-700 dark:text-emerald-400">
                            {formatRupiah(b.sudahSetorDiterima)}
                          </span>
                          <span className="text-[10px] text-slate-400 ml-1">
                            ({b.sudahSetorCount})
                          </span>
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-extrabold tabular-nums whitespace-nowrap ${
                            b.totalSelisih < 0
                              ? 'text-red-600 dark:text-red-400'
                              : b.totalSelisih > 0
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {b.totalSelisih > 0 ? '+' : ''}
                          {formatRupiah(b.totalSelisih)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI TERIMA UANG */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-5 h-5" />
                <h3 className="font-black text-slate-800 dark:text-slate-100 text-sm">
                  Konfirmasi Terima Uang Setoran
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Info Setoran */}
            <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3.5 text-xs space-y-1.5 border border-slate-200 dark:border-slate-700">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">No. Surat Jalan</span>
                <span className="font-mono font-black text-slate-800 dark:text-slate-100">
                  {confirmTarget.noSuratJalan}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Cabang</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {resolveBranch(confirmTarget.cabang)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Nama Driver</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {confirmTarget.driverNama}
                </span>
              </div>
              <div className="flex justify-between gap-2 pt-1 border-t border-slate-200 dark:border-slate-700">
                <span className="font-bold text-slate-600 dark:text-slate-300">
                  Nominal Setoran Awal
                </span>
                <span className="font-black text-orange-600 dark:text-orange-400 tabular-nums">
                  {formatRupiah(targetNominalSetoran)}
                </span>
              </div>
            </div>

            <form onSubmit={handleSubmitConfirm} className="space-y-3.5 text-xs">
              {/* Input Nominal Diterima */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nominal Uang yang Diterima (Rp) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step={100}
                  required
                  value={nominalDiterimaInput}
                  onChange={(e) => {
                    setNominalDiterimaInput(e.target.value);
                    setFormError('');
                  }}
                  placeholder="Masukkan nominal yang diterima"
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 focus:border-emerald-500 rounded-xl font-black text-base text-slate-900 dark:text-white tabular-nums outline-none"
                />

                {/* Selisih Otomatis */}
                <div
                  className={`mt-2 px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between tabular-nums ${
                    liveSelisih === 0
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                      : liveSelisih < 0
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                      : 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                  }`}
                >
                  <span>
                    {liveSelisih === 0
                      ? 'Selisih Otomatis (Sesuai)'
                      : liveSelisih < 0
                      ? 'Selisih Otomatis (Kurang Setor)'
                      : 'Selisih Otomatis (Lebih Setor)'}
                  </span>
                  <span className="font-black">
                    {liveSelisih > 0 ? '+' : ''}
                    {formatRupiah(liveSelisih)}
                  </span>
                </div>
              </div>

              {/* Upload Foto Bukti */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Foto Bukti Terima Uang <span className="text-red-500">*</span>
                </label>
                <label className="flex flex-col items-center justify-center gap-1.5 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-orange-500 rounded-xl p-4 bg-slate-50 dark:bg-slate-800/60 cursor-pointer transition text-center">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  {isCompressingPhoto ? (
                    <span className="text-orange-600 font-bold">Mengompres foto bukti...</span>
                  ) : fotoBuktiUrl ? (
                    <div className="w-full space-y-2">
                      <img
                        src={fotoBuktiUrl}
                        alt="Preview Bukti Setoran"
                        className="max-h-44 mx-auto rounded-lg object-contain border border-slate-200 dark:border-slate-700"
                      />
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        <Upload className="w-3.5 h-3.5" />
                        Foto siap ({fotoBuktiSizeKb} KB) • Ketuk untuk ganti
                      </span>
                    </div>
                  ) : (
                    <>
                      <Camera className="w-6 h-6 text-slate-400" />
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        Ambil Foto / Pilih Bukti Terima Uang
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Foto otomatis dikompres &amp; akan terhapus otomatis setelah 1×24 jam laporan selesai (data laporan tetap tersimpan)
                      </span>
                    </>
                  )}
                </label>
                {photoError && (
                  <p className="text-[11px] text-red-600 font-bold mt-1">{photoError}</p>
                )}
              </div>

              {/* Catatan opsional */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Admin DC Pusat (Opsional)
                </label>
                <input
                  type="text"
                  value={catatanInput}
                  onChange={(e) => setCatatanInput(e.target.value)}
                  placeholder="Misal: Diterima tunai di kasir DC / keterangan selisih"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Penerima tercatat: <strong className="text-slate-700 dark:text-slate-200">{currentUser.nama} ({currentUser.jabatan})</strong>
              </div>

              {formError && (
                <div className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl text-red-700 dark:text-red-300 font-bold">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setConfirmTarget(null)}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold rounded-xl cursor-pointer min-h-[44px]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isCompressingPhoto}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black rounded-xl cursor-pointer min-h-[44px]"
                >
                  Simpan & Status SUDAH SETOR
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PREVIEW BUKTI SETORAN */}
      {previewTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
                <ImageIcon className="w-5 h-5 text-orange-600" />
                <h3 className="font-black text-sm">
                  Bukti Setoran {previewTarget.noSuratJalan}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTarget(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {previewTarget.fotoBuktiUrl ? (
              <div className="space-y-2">
                <img
                  src={previewTarget.fotoBuktiUrl}
                  alt={`Bukti Setoran ${previewTarget.noSuratJalan}`}
                  className="w-full max-h-80 object-contain rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                  Foto bukti otomatis dihapus dari Firebase 1×24 jam setelah selesai; data laporan tetap tersimpan.
                </p>
              </div>
            ) : (
              <div className="p-6 text-center text-xs bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5">
                <Clock className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="font-bold text-slate-700 dark:text-slate-200">
                  {previewTarget.fotoDihapusOtomatis
                    ? 'Foto bukti telah terhapus otomatis (1×24 jam)'
                    : 'Foto bukti tidak tersedia'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {previewTarget.fotoDihapusOtomatis
                    ? 'Hanya file foto yang dihapus untuk menjaga penyimpanan Firebase tetap stabil. Seluruh data laporan setoran tetap tersimpan lengkap di bawah ini.'
                    : 'Foto bukti sudah tidak tersimpan, namun data laporan setoran tetap tersedia di bawah ini.'}
                </p>
              </div>
            )}

            <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Cabang / Driver</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {resolveBranch(previewTarget.cabang)} • {previewTarget.driverNama}
                </span>
              </div>
              <div className="flex justify-between tabular-nums">
                <span className="text-slate-500">Nominal Setoran</span>
                <span className="font-bold">{formatRupiah(previewTarget.nominalSetoran)}</span>
              </div>
              <div className="flex justify-between tabular-nums">
                <span className="text-slate-500">Nominal Diterima</span>
                <span className="font-black text-emerald-700 dark:text-emerald-400">
                  {formatRupiah(previewTarget.nominalDiterima ?? previewTarget.nominalSetoran)}
                </span>
              </div>
              <div className="flex justify-between tabular-nums">
                <span className="text-slate-500">Selisih</span>
                <span
                  className={`font-extrabold ${
                    (previewTarget.selisih || 0) < 0
                      ? 'text-red-600'
                      : (previewTarget.selisih || 0) > 0
                      ? 'text-blue-600'
                      : 'text-emerald-600'
                  }`}
                >
                  {(previewTarget.selisih || 0) > 0 ? '+' : ''}
                  {formatRupiah(previewTarget.selisih || 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Diterima Oleh</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {previewTarget.diterimaOleh || '-'}
                </span>
              </div>
              <div className="flex justify-between tabular-nums">
                <span className="text-slate-500">Waktu Terima</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {previewTarget.tanggalSetor || '-'} {previewTarget.jamSetor || ''}
                </span>
              </div>
              {previewTarget.catatanKonfirmasi && (
                <div className="pt-1 border-t border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  Catatan: {previewTarget.catatanKonfirmasi}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
