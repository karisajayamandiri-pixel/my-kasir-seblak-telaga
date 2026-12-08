import React, { useMemo, useState, useEffect } from 'react';
import {
  BarChart2,
  TrendingUp,
  HelpCircle,
  RotateCcw,
  Sparkles,
  Calendar,
  Award,
  Layers,
} from 'lucide-react';
import { Transaksi, DataCabang } from '../types';
import { formatRupiah, getRelativeDateStr, getTodayStr } from '../utils/storage';
import { getBranchName } from '../utils/branchHelper';

export type ContohGrafikMode = 'auto' | 'sample' | 'reset';

interface DailyBarPoint {
  date: string;
  shortLabel: string;
  dayName: string;
  omzet: number;
  modal: number;
  untung: number;
  count: number;
  isSample?: boolean;
}

interface GrafikOmsetHarianCardProps {
  transaksiList: Transaksi[];
  dataCabangList?: DataCabang[];
  branchFilter?: string;
  selectedMonth?: string; // 'YYYY-MM' jika dipanggil dari LaporanView
  contohGrafikMode: ContohGrafikMode;
  onChangeContohGrafikMode?: (mode: ContohGrafikMode) => void;
  onNavigateToPengaturan?: () => void;
  title?: string;
}

const HARI_SINGKAT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const HARI_PANJANG = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function getDayMeta(dateStr: string): { shortDay: string; longDay: string; dayNum: string } {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) {
    return { shortDay: '-', longDay: '-', dayNum: dateStr.slice(-2) };
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const dow = d.getDay();
  return {
    shortDay: HARI_SINGKAT[dow] || '-',
    longDay: HARI_PANJANG[dow] || '-',
    dayNum: String(parts[2]).padStart(2, '0'),
  };
}

function formatCompactRp(value: number): string {
  if (value <= 0) return '0';
  if (value >= 1_000_000) {
    const jt = value / 1_000_000;
    return `${jt % 1 === 0 ? jt.toFixed(0) : jt.toFixed(1).replace('.', ',')} jt`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)} rb`;
  }
  return String(Math.round(value));
}

function buildSampleDays(selectedMonth?: string): DailyBarPoint[] {
  const presets = [
    { omzet: 840000, modal: 420000, count: 28 },
    { omzet: 1150000, modal: 560000, count: 39 },
    { omzet: 960000, modal: 470000, count: 32 },
    { omzet: 1420000, modal: 685000, count: 48 },
    { omzet: 1890000, modal: 890000, count: 64 },
    { omzet: 2540000, modal: 1180000, count: 86 },
    { omzet: 2120000, modal: 995000, count: 71 },
  ];

  const today = getTodayStr();
  const useMonthDates = selectedMonth && selectedMonth !== today.slice(0, 7);

  return presets.map((p, idx) => {
    const date = useMonthDates
      ? `${selectedMonth}-${String(idx + 1).padStart(2, '0')}`
      : getRelativeDateStr(idx - 6);
    const meta = getDayMeta(date);
    return {
      date,
      shortLabel: meta.dayNum,
      dayName: meta.shortDay,
      omzet: p.omzet,
      modal: p.modal,
      untung: p.omzet - p.modal,
      count: p.count,
      isSample: true,
    };
  });
}

export const GrafikOmsetHarianCard: React.FC<GrafikOmsetHarianCardProps> = ({
  transaksiList,
  dataCabangList = [],
  branchFilter = 'Semua',
  selectedMonth,
  contohGrafikMode,
  onChangeContohGrafikMode,
  onNavigateToPengaturan,
  title,
}) => {
  const [rangeDays, setRangeDays] = useState<7 | 14>(7);
  const [showGuide, setShowGuide] = useState<boolean>(true);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const realDays = useMemo<DailyBarPoint[]>(() => {
    const validTrx = transaksiList.filter((t) => {
      if (t.status !== 'Sukses') return false;
      if (branchFilter && branchFilter !== 'Semua') {
        const b1 = getBranchName(t.cabang, dataCabangList).trim().toUpperCase();
        const b2 = getBranchName(branchFilter, dataCabangList).trim().toUpperCase();
        if (b1 !== b2) return false;
      }
      if (selectedMonth) {
        return (t.tanggal || '').startsWith(selectedMonth);
      }
      return true;
    });

    const grouped: Record<string, { omzet: number; modal: number; untung: number; count: number }> = {};
    validTrx.forEach((t) => {
      const dt = t.tanggal || '';
      if (!dt) return;
      if (!grouped[dt]) {
        grouped[dt] = { omzet: 0, modal: 0, untung: 0, count: 0 };
      }
      grouped[dt].omzet += Number(t.total) || 0;
      grouped[dt].modal += Number(t.totalModal) || 0;
      grouped[dt].untung += Number(t.totalUntung) || 0;
      grouped[dt].count += 1;
    });

    if (selectedMonth) {
      const dates = Object.keys(grouped).sort();
      return dates.map((date) => {
        const meta = getDayMeta(date);
        const row = grouped[date];
        return {
          date,
          shortLabel: meta.dayNum,
          dayName: meta.shortDay,
          omzet: row.omzet,
          modal: row.modal,
          untung: row.untung,
          count: row.count,
        };
      });
    }

    // Dashboard timeline: consecutive N days ending today
    const list: DailyBarPoint[] = [];
    for (let offset = -(rangeDays - 1); offset <= 0; offset++) {
      const date = getRelativeDateStr(offset);
      const meta = getDayMeta(date);
      const row = grouped[date] || { omzet: 0, modal: 0, untung: 0, count: 0 };
      list.push({
        date,
        shortLabel: meta.dayNum,
        dayName: meta.shortDay,
        omzet: row.omzet,
        modal: row.modal,
        untung: row.untung,
        count: row.count,
      });
    }
    return list;
  }, [transaksiList, dataCabangList, branchFilter, selectedMonth, rangeDays]);

  const hasRealRevenue = useMemo(
    () => realDays.some((d) => d.omzet > 0 || d.count > 0),
    [realDays]
  );

  const isShowingSample =
    contohGrafikMode === 'sample' || (contohGrafikMode === 'auto' && !hasRealRevenue);

  const activeBars = useMemo<DailyBarPoint[]>(() => {
    if (isShowingSample) {
      return buildSampleDays(selectedMonth);
    }
    if (contohGrafikMode === 'reset' && !hasRealRevenue) {
      return [];
    }
    return realDays;
  }, [isShowingSample, selectedMonth, contohGrafikMode, hasRealRevenue, realDays]);

  const stats = useMemo(() => {
    if (activeBars.length === 0) {
      return {
        totalOmzet: 0,
        totalUntung: 0,
        totalCount: 0,
        avgOmzet: 0,
        maxOmzet: 0,
        peakDay: null as DailyBarPoint | null,
      };
    }
    const totalOmzet = activeBars.reduce((sum, b) => sum + b.omzet, 0);
    const totalUntung = activeBars.reduce((sum, b) => sum + b.untung, 0);
    const totalCount = activeBars.reduce((sum, b) => sum + b.count, 0);
    const avgOmzet = Math.round(totalOmzet / activeBars.length);
    let peakDay = activeBars[0];
    activeBars.forEach((b) => {
      if (b.omzet > peakDay.omzet) peakDay = b;
    });
    return {
      totalOmzet,
      totalUntung,
      totalCount,
      avgOmzet,
      maxOmzet: peakDay.omzet,
      peakDay: peakDay.omzet > 0 ? peakDay : null,
    };
  }, [activeBars]);

  // Keep selected bar valid
  useEffect(() => {
    if (activeBars.length === 0) {
      setSelectedDate(null);
      return;
    }
    if (!selectedDate || !activeBars.some((b) => b.date === selectedDate)) {
      setSelectedDate(stats.peakDay?.date || activeBars[activeBars.length - 1].date);
    }
  }, [activeBars, selectedDate, stats.peakDay]);

  const selectedBar = activeBars.find((b) => b.date === selectedDate) || null;
  const maxScale = Math.max(stats.maxOmzet, 1);
  const BAR_AREA_PX = 148;
  const avgBottomPx = stats.maxOmzet > 0 ? Math.round((stats.avgOmzet / maxScale) * BAR_AREA_PX) : 0;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm sm:text-base flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
              <span>
                {title ||
                  (selectedMonth
                    ? `Grafik Batangan Omset Harian (${selectedMonth})`
                    : `Grafik Batangan Omset Harian (${rangeDays} Hari Terakhir)`)}
              </span>
            </h3>
            {isShowingSample ? (
              <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-[10px] font-black uppercase tracking-wide flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                <span>Contoh Simulasi</span>
              </span>
            ) : hasRealRevenue ? (
              <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 text-[10px] font-black uppercase tracking-wide">
                Data Penjualan Live
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 text-[10px] font-bold uppercase">
                Sudah Direset (0)
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {isShowingSample
              ? 'Tampilan contoh grafik batangan agar Owner mudah memahami naik-turun omset harian. Ketuk batang untuk cek detail atau reset melalui Pengaturan.'
              : 'Visualisasi perbandingan omset penjualan harian. Ketuk salah satu batang untuk melihat detail omset, modal, dan keuntungan.'}
          </p>
        </div>

        {/* Mode & Range Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!selectedMonth && !isShowingSample && (
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setRangeDays(7)}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  rangeDays === 7
                    ? 'bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                }`}
              >
                7 Hari
              </button>
              <button
                type="button"
                onClick={() => setRangeDays(14)}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  rangeDays === 14
                    ? 'bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                }`}
              >
                14 Hari
              </button>
            </div>
          )}

          {onChangeContohGrafikMode && (
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => onChangeContohGrafikMode('auto')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  !isShowingSample
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                }`}
              >
                Data Asli
              </button>
              <button
                type="button"
                onClick={() => onChangeContohGrafikMode('sample')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                  isShowingSample
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>Contoh Grafik</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowGuide((prev) => !prev)}
            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
              showGuide
                ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
            title="Tampilkan atau sembunyikan panduan cara membaca grafik"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Panduan</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs tabular-nums">
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Total Omset Grafik
          </span>
          <span className="text-sm sm:text-base font-black text-orange-600 dark:text-orange-400 mt-0.5 block">
            {formatRupiah(stats.totalOmzet)}
          </span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            {stats.totalCount} transaksi tercatat
          </span>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Rata-rata / Hari
          </span>
          <span className="text-sm sm:text-base font-black text-slate-800 dark:text-slate-100 mt-0.5 block">
            {formatRupiah(stats.avgOmzet)}
          </span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            Acuan garis putus-putus
          </span>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Omset Puncak (Tertinggi)
          </span>
          <span className="text-sm sm:text-base font-black text-rose-600 dark:text-rose-400 mt-0.5 block">
            {formatRupiah(stats.maxOmzet)}
          </span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            {stats.peakDay ? `${getDayMeta(stats.peakDay.date).longDay}, ${stats.peakDay.date}` : 'Belum ada data'}
          </span>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Total Keuntungan
          </span>
          <span className="text-sm sm:text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5 block">
            {formatRupiah(stats.totalUntung)}
          </span>
          <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">
            Margin {stats.totalOmzet > 0 ? ((stats.totalUntung / stats.totalOmzet) * 100).toFixed(1) : 0}%
          </span>
        </div>
      </div>

      {/* Bar Chart Body */}
      {activeBars.length === 0 ? (
        <div className="py-10 px-4 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400 mx-auto flex items-center justify-center">
            <BarChart2 className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <div className="font-extrabold text-sm text-slate-800 dark:text-slate-100">
              Grafik Omset Harian Masih Kosong (Rp 0)
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {contohGrafikMode === 'reset'
                ? 'Data grafik contoh telah direset melalui Pengaturan Reset. Grafik akan otomatis terisi saat kasir mencatat transaksi baru, atau Anda dapat memuat ulang contoh grafik.'
                : 'Belum ada transaksi pada periode ini.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {onChangeContohGrafikMode && (
              <button
                type="button"
                onClick={() => onChangeContohGrafikMode('sample')}
                className="px-3.5 py-2 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-xs cursor-pointer transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Tampilkan Contoh Grafik 7 Hari</span>
              </button>
            )}
            {onNavigateToPengaturan && (
              <button
                type="button"
                onClick={onNavigateToPengaturan}
                className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer transition hover:bg-slate-100"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Pengaturan Reset</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Chart Container with Y-Axis and Explicit Pixel Height Bars */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-3 sm:p-4 overflow-x-auto">
            <div className="min-w-[420px] flex gap-3">
              {/* Y-Axis Scale */}
              <div
                className="flex flex-col justify-between text-right text-[10px] font-bold text-slate-400 dark:text-slate-500 tabular-nums shrink-0 pr-1 select-none"
                style={{ height: `${BAR_AREA_PX + 28}px`, paddingTop: '24px' }}
              >
                <span>{formatCompactRp(stats.maxOmzet)}</span>
                <span>{formatCompactRp(Math.round(stats.maxOmzet * 0.5))}</span>
                <span>0</span>
              </div>

              {/* Plot Area */}
              <div className="flex-1 relative">
                {/* Horizontal grid lines */}
                <div
                  className="absolute inset-x-0 top-6 pointer-events-none flex flex-col justify-between"
                  style={{ height: `${BAR_AREA_PX}px` }}
                >
                  <div className="border-t border-dashed border-slate-200 dark:border-slate-800 w-full" />
                  <div className="border-t border-dashed border-slate-200 dark:border-slate-800 w-full" />
                  <div className="border-t border-slate-300 dark:border-slate-700 w-full" />
                </div>

                {/* Average Dashed Line */}
                {stats.avgOmzet > 0 && (
                  <div
                    className="absolute inset-x-0 pointer-events-none border-t-2 border-dashed border-emerald-500/75 z-10 flex justify-end"
                    style={{ top: `${24 + (BAR_AREA_PX - avgBottomPx)}px` }}
                  >
                    <span className="-mt-4 mr-1 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black shadow-xs">
                      Rata-rata {formatCompactRp(stats.avgOmzet)}
                    </span>
                  </div>
                )}

                {/* Bars */}
                <div className="relative z-20 flex items-end gap-2 sm:gap-3">
                  {activeBars.map((bar) => {
                    const barHeightPx =
                      bar.omzet > 0
                        ? Math.max(10, Math.round((bar.omzet / maxScale) * BAR_AREA_PX))
                        : 4;
                    const isPeak = stats.peakDay?.date === bar.date && bar.omzet > 0;
                    const isSelected = selectedBar?.date === bar.date;

                    return (
                      <button
                        key={bar.date}
                        type="button"
                        onClick={() => setSelectedDate(bar.date)}
                        className="flex-1 min-w-[44px] flex flex-col items-center group cursor-pointer focus:outline-none"
                        title={`${getDayMeta(bar.date).longDay}, ${bar.date}: ${formatRupiah(bar.omzet)} (${bar.count} transaksi)`}
                      >
                        {/* Fixed-height bar + top label column */}
                        <div
                          className="w-full flex flex-col items-center justify-end"
                          style={{ height: `${BAR_AREA_PX + 24}px` }}
                        >
                          <span
                            className={`text-[10px] font-extrabold tabular-nums mb-1 transition ${
                              isSelected
                                ? 'text-orange-700 dark:text-orange-300 scale-105'
                                : isPeak
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {bar.omzet > 0 ? formatCompactRp(bar.omzet) : '0'}
                          </span>

                          <div
                            style={{ height: `${barHeightPx}px` }}
                            className={`w-full max-w-[40px] rounded-t-lg transition-all duration-300 ${
                              bar.omzet <= 0
                                ? 'bg-slate-200 dark:bg-slate-800'
                                : isPeak
                                ? 'bg-gradient-to-t from-rose-600 via-orange-500 to-amber-400 shadow-sm'
                                : 'bg-gradient-to-t from-orange-600 to-amber-400 group-hover:from-orange-700 group-hover:to-amber-500'
                            } ${
                              isSelected
                                ? 'ring-2 ring-offset-2 ring-orange-500 dark:ring-offset-slate-900'
                                : ''
                            }`}
                          />
                        </div>

                        {/* X-Axis Labels */}
                        <div className="pt-2 text-center leading-tight">
                          <div
                            className={`text-[10px] font-black tabular-nums ${
                              isSelected
                                ? 'text-orange-600 dark:text-orange-400'
                                : 'text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {bar.shortLabel}
                          </div>
                          <div className="text-[9px] font-semibold text-slate-400 dark:text-slate-500">
                            {bar.dayName}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Selected Day Inspector */}
          {selectedBar && (
            <div className="p-3.5 rounded-2xl bg-orange-50/70 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-900/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs tabular-nums">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-black text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <span>
                      {getDayMeta(selectedBar.date).longDay}, {selectedBar.date}
                    </span>
                    {stats.peakDay?.date === selectedBar.date && selectedBar.omzet > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-[9px] font-black inline-flex items-center gap-0.5">
                        <Award className="w-2.5 h-2.5" /> Tertinggi
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    {selectedBar.count} nota transaksi • Rata-rata per nota{' '}
                    <strong>
                      {selectedBar.count > 0
                        ? formatRupiah(Math.round(selectedBar.omzet / selectedBar.count))
                        : 'Rp 0'}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 sm:text-right">
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Omset</span>
                  <span className="font-black text-orange-700 dark:text-orange-300">
                    {formatRupiah(selectedBar.omzet)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Modal HPP</span>
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    {formatRupiah(selectedBar.modal)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Untung Bersih</span>
                  <span className="font-black text-emerald-700 dark:text-emerald-400">
                    {formatRupiah(selectedBar.untung)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Owner Guide: Cara Membaca Grafik */}
      {showGuide && (
        <div className="p-3.5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/25 border border-blue-200 dark:border-blue-900/60 text-[11px] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-extrabold text-blue-950 dark:text-blue-200 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Panduan Membaca Grafik Batangan Omset Harian (Untuk Owner)</span>
            </span>
            {onNavigateToPengaturan && (
              <button
                type="button"
                onClick={onNavigateToPengaturan}
                className="text-[10px] font-extrabold text-orange-700 dark:text-orange-300 hover:underline flex items-center gap-1 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset di Pengaturan</span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-slate-700 dark:text-slate-300">
            <div className="flex items-start gap-2 bg-white/80 dark:bg-slate-900/60 p-2.5 rounded-xl border border-blue-100 dark:border-blue-900/50">
              <span className="w-3 h-3 rounded-xs bg-gradient-to-t from-rose-600 to-amber-400 shrink-0 mt-0.5" />
              <span>
                <strong>Tinggi Batang = Besar Omset:</strong> Semakin tinggi batang, semakin besar total penjualan pada tanggal tersebut. Warna merah-oranye menandakan omset puncak.
              </span>
            </div>
            <div className="flex items-start gap-2 bg-white/80 dark:bg-slate-900/60 p-2.5 rounded-xl border border-blue-100 dark:border-blue-900/50">
              <span className="w-3 border-t-2 border-dashed border-emerald-500 shrink-0 mt-2" />
              <span>
                <strong>Garis Rata-Rata Hijau:</strong> Batang yang melewati garis putus-putus berarti penjualan hari itu berada di atas rata-rata harian.
              </span>
            </div>
            <div className="flex items-start gap-2 bg-white/80 dark:bg-slate-900/60 p-2.5 rounded-xl border border-blue-100 dark:border-blue-900/50">
              <Layers className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
              <span>
                <strong>Ketuk Batang &amp; Pengaturan Reset:</strong> Ketuk batang manapun untuk lihat rincian untung/modal. Contoh grafik bisa direset ulang kapan saja lewat menu <strong>Pengaturan → Pengaturan Reset</strong>.
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
