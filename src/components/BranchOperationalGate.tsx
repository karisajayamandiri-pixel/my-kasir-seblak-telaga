import React from 'react';
import { AlertTriangle, Clock, Lock, Store, Users } from 'lucide-react';
import { ActiveTab, Karyawan } from '../types';
import { BranchOperationalReadiness } from '../utils/operationalHelper';

interface BranchOperationalGateProps {
  menuLabel: string;
  currentUser: Karyawan;
  readiness: BranchOperationalReadiness;
  onNavigateToTab?: (tab: ActiveTab) => void;
}

export const BranchOperationalGate: React.FC<BranchOperationalGateProps> = ({
  menuLabel,
  currentUser,
  readiness,
  onNavigateToTab,
}) => {
  const {
    branchName,
    isAbsenToday,
    isAlreadyClockedOut,
    isTokoBuka,
    isSudahTutupHariIni,
    branchState,
    activeShift,
    isShiftOpen,
    canManageBukaTutup,
    blockTitle,
    blockMessage,
  } = readiness;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-amber-300 dark:border-amber-800 p-6 sm:p-8 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
        <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-1 flex-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>
              {menuLabel} Terkunci — {branchName}
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-black text-slate-800 dark:text-slate-100">
            {blockTitle}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {blockMessage}
          </p>
        </div>
      </div>

      {/* 3 Mandatory Conditions Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        {/* Step 1: Buka Toko */}
        <div
          className={`p-4 rounded-2xl border space-y-2.5 flex flex-col justify-between ${
            isTokoBuka
              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-black text-slate-800 dark:text-slate-100">
                1. Buka Toko
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                  isTokoBuka ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                }`}
              >
                {isTokoBuka ? 'Buka' : isSudahTutupHariIni ? 'Sudah Tutup' : 'Belum Buka'}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {isTokoBuka
                ? `Toko ${branchName} sudah buka sejak ${branchState?.jamBuka || '-'}.`
                : isSudahTutupHariIni
                ? `Toko ${branchName} sudah closing hari ini.`
                : canManageBukaTutup
                ? 'Toko cabang harus dibuka terlebih dahulu di menu Buka / Tutup Toko.'
                : 'Menunggu Cashier / Kepala Toko membuka operasional toko cabang.'}
            </p>
          </div>
          {!isTokoBuka && canManageBukaTutup && onNavigateToTab && (
            <button
              type="button"
              onClick={() => onNavigateToTab('bukaTutup')}
              className="w-full py-2 px-3 brand-gradient hover:opacity-95 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              <Store className="w-3.5 h-3.5" />
              <span>Buka Toko</span>
            </button>
          )}
        </div>

        {/* Step 2: Absen Masuk */}
        <div
          className={`p-4 rounded-2xl border space-y-2.5 flex flex-col justify-between ${
            isAbsenToday
              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-black text-slate-800 dark:text-slate-100">
                2. Absen Masuk
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                  isAbsenToday ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                }`}
              >
                {isAbsenToday ? 'Aktif' : isAlreadyClockedOut ? 'Sudah Pulang' : 'Belum Absen'}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {isAbsenToday
                ? `Absen masuk tercatat atas nama ${currentUser.nama}.`
                : isAlreadyClockedOut
                ? 'Anda sudah mencatat Absen Pulang hari ini.'
                : 'Setelah toko BUKA, karyawan wajib melakukan Absen Masuk.'}
            </p>
          </div>
          {!isAbsenToday && onNavigateToTab && (
            <button
              type="button"
              onClick={() => onNavigateToTab('absensi')}
              className="w-full py-2 px-3 bg-slate-900 dark:bg-orange-600 hover:opacity-90 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Ke Menu Absensi</span>
            </button>
          )}
        </div>

        {/* Step 3: Shift Kasir */}
        <div
          className={`p-4 rounded-2xl border space-y-2.5 flex flex-col justify-between ${
            isShiftOpen
              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
              : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-black text-slate-800 dark:text-slate-100">
                3. Shift Kasir
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                  isShiftOpen ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                }`}
              >
                {isShiftOpen && activeShift ? `Shift #${activeShift.shiftKe}` : 'Belum Buka'}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {isShiftOpen && activeShift
                ? `Shift #${activeShift.shiftKe} aktif atas nama ${activeShift.kasirNama}.`
                : canManageBukaTutup
                ? 'Kasir wajib klik Buka Shift Kasir (input modal kas laci) sebelum operasional dimulai.'
                : 'Menunggu Cashier / Kepala Toko membuka Shift Kasir cabang.'}
            </p>
          </div>
          {!isShiftOpen && canManageBukaTutup && onNavigateToTab && (
            <button
              type="button"
              onClick={() => onNavigateToTab('bukaTutup')}
              className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Buka Shift Kasir</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
