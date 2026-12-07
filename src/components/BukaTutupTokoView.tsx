import React, { useState, useEffect } from 'react';
import {
  Store,
  CheckCircle,
  Lock,
  Unlock,
  FileText,
  AlertTriangle,
  MessageCircle,
  Copy,
  Check,
  ExternalLink,
  X,
  Printer,
  Users,
  Clock,
  ArrowRight,
  ShoppingBag,
} from 'lucide-react';
import {
  Karyawan,
  Transaksi,
  LaporanHarian,
  AllTokoState,
  Cabang,
  Absensi,
  AuditLog,
  PengeluaranToko,
  DataCabang,
  AppSettings,
  ShiftKasir,
  ActiveTab,
} from '../types';
import {
  formatRupiah,
  getTodayStr,
  getNowShortTime,
  formatWaPhone,
} from '../utils/storage';
import { DEFAULT_BUSINESS_NAME } from '../utils/theme';
import {
  getBranchName,
  getBranchById,
  getStoreBranchNames,
  isPusatBranch,
  isSameBranch,
  getTokoStateForBranch,
  getTokoStateOpenDate,
  isTokoClosedToday,
  isTokoOpenFromPastDay,
  getEffectiveTokoStatus,
  getActiveShiftForBranch,
  isShiftOpenForBranch,
  getShiftHistoryForDate,
} from '../utils/branchHelper';
import { compareHHmm, normalizeHHmm } from '../utils/operationalHelper';

interface BukaTutupTokoViewProps {
  currentUser: Karyawan;
  transaksiList: Transaksi[];
  laporanHarianList: LaporanHarian[];
  tokoState: AllTokoState;
  onUpdateTokoState: (cabang: Exclude<Cabang, 'DC PUSAT'>, newState: any) => void;
  onAddLaporanHarian: (laporan: LaporanHarian) => void;
  absensiList: Absensi[];
  karyawanList?: Karyawan[];
  pengeluaranList: PengeluaranToko[];
  onAddAuditLog?: (
    log: Omit<AuditLog, 'id' | 'tanggal' | 'jam'> & { tanggal?: string; jam?: string }
  ) => void;
  onOpenPrintModal?: (type: any, data?: any) => void;
  onNavigateToTab?: (tab: ActiveTab) => void;
  ownerPhone?: string;
  dataCabangList?: DataCabang[];
  appSettings?: AppSettings;
}

export const BukaTutupTokoView: React.FC<BukaTutupTokoViewProps> = ({
  currentUser,
  transaksiList,
  laporanHarianList,
  tokoState,
  onUpdateTokoState,
  onAddLaporanHarian,
  absensiList,
  karyawanList = [],
  pengeluaranList,
  onAddAuditLog,
  onOpenPrintModal,
  onNavigateToTab,
  ownerPhone: ownerPhoneProp,
  dataCabangList = [],
  appSettings,
}) => {
  const brandName = (appSettings?.namaUsaha || DEFAULT_BUSINESS_NAME).trim() || DEFAULT_BUSINESS_NAME;
  const roleNorm = (currentUser.jabatan || '').trim().toLowerCase();
  const isOwnerOrAdminDc =
    roleNorm === 'owner' || roleNorm === 'admin dc pusat' || roleNorm === 'admin';
  const isActingAtPusat = isPusatBranch(currentUser.cabang, dataCabangList);
  const currentBranchName =
    getBranchName(currentUser.cabang_id || currentUser.branchId || currentUser.cabang, dataCabangList) || currentUser.cabang;
  const currentCabang = currentBranchName as Exclude<Cabang, 'DC PUSAT'>;
  const [today, setToday] = useState<string>(() => getTodayStr());
  const [nowClock, setNowClock] = useState<string>(() => getNowShortTime());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setToday(getTodayStr());
      setNowClock(getNowShortTime());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const currentBranchObj =
    getBranchById(currentUser.cabang_id || currentUser.branchId || currentBranchName, dataCabangList) ||
    getBranchById(currentBranchName, dataCabangList);
  const branchJamBuka = normalizeHHmm(currentBranchObj?.jamBuka, '08:00');
  const branchJamTutup = normalizeHHmm(currentBranchObj?.jamTutup, '20:00');

  const resolvedOwnerPhone =
    ownerPhoneProp ||
    karyawanList.find((k) => (k.jabatan || '').trim().toLowerCase() === 'owner' && k.status === 'Aktif')?.hp ||
    karyawanList.find((k) => (k.jabatan || '').trim().toLowerCase() === 'owner')?.hp ||
    '081234567890';

  const matchesBranch = (raw?: string, target: string = currentBranchName) =>
    isSameBranch(raw, target, dataCabangList);

  // Check if user actually clocked in today and has NOT clocked out yet
  const todayAbsenRecords = absensiList.filter(
    (a) =>
      (a.karyawanId === currentUser.id || a.karyawan_id === currentUser.id) &&
      a.tanggal === today &&
      (a.status === 'Tepat Waktu' || a.status === 'Terlambat')
  );
  const isAbsenToday = todayAbsenRecords.some(
    (a) => !a.jamPulang || a.jamPulang === '-'
  );
  const isAlreadyClockedOutToday =
    todayAbsenRecords.length > 0 && !isAbsenToday;

  const myBranchState = !isActingAtPusat
    ? getTokoStateForBranch(tokoState, currentBranchName, dataCabangList)
    : undefined;

  // Date-aware status resolution so yesterday's 'Tutup' resets cleanly on a new day
  const effectiveMyStatus = getEffectiveTokoStatus(myBranchState, today);
  const isSudahTutupHariIni = isTokoClosedToday(myBranchState, today);
  const isStaleOpenFromPastDay = isTokoOpenFromPastDay(myBranchState, today);
  const staleOpenDate = getTokoStateOpenDate(myBranchState);
  const activeShiftDate = isStaleOpenFromPastDay && staleOpenDate ? staleOpenDate : today;
  const [resetTargetBranch, setResetTargetBranch] = useState<string | null>(null);

  // Cashier Shift state for active branch
  const activeShift = getActiveShiftForBranch(myBranchState, today);
  const hasActiveShift = isShiftOpenForBranch(myBranchState, today);
  const shiftHistoryToday = getShiftHistoryForDate(myBranchState, activeShiftDate);
  const nextShiftNumber = shiftHistoryToday.length + 1;

  // Branch operational hours enforcement
  const isOvernightSchedule = compareHHmm(branchJamTutup, branchJamBuka) <= 0;
  const isBeforeJamBuka = isOvernightSchedule
    ? compareHHmm(nowClock, branchJamBuka) < 0 && compareHHmm(nowClock, branchJamTutup) >= 0
    : compareHHmm(nowClock, branchJamBuka) < 0;
  const isBeforeJamTutupToday = isOvernightSchedule
    ? isStaleOpenFromPastDay
      ? compareHHmm(nowClock, branchJamTutup) < 0
      : compareHHmm(nowClock, branchJamBuka) >= 0
    : !isStaleOpenFromPastDay && compareHHmm(nowClock, branchJamTutup) < 0;

  // Open store modal
  const [showBukaModal, setShowBukaModal] = useState(false);
  const [bukaError, setBukaError] = useState<string | null>(null);

  // Open / Close Shift Kasir modals
  const [showBukaShiftModal, setShowBukaShiftModal] = useState(false);
  const [modalAwalShift, setModalAwalShift] = useState<number>(150000);
  const [bukaShiftError, setBukaShiftError] = useState<string | null>(null);

  const [showTutupShiftModal, setShowTutupShiftModal] = useState(false);
  const [cashFisikShift, setCashFisikShift] = useState<number>(0);
  const [catatanTutupShift, setCatatanTutupShift] = useState<string>('Serah terima shift kasir lancar');
  const [tutupShiftError, setTutupShiftError] = useState<string | null>(null);
  const [submittedShift, setSubmittedShift] = useState<ShiftKasir | null>(null);
  const [isShiftCopied, setIsShiftCopied] = useState(false);

  // Close store modal & form (Tanpa input kas laci lagi, otomatis dari tutup shift kasir)
  const [showTutupModal, setShowTutupModal] = useState(false);
  const [catatanTutup, setCatatanTutup] = useState<string>('Operasional hari ini lancar');
  const [validationError, setValidationError] = useState<string | null>(null);

  // Post-closing WhatsApp & PDF Modal
  const [showWaModal, setShowWaModal] = useState(false);
  const [submittedLaporan, setSubmittedLaporan] = useState<LaporanHarian | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  // Active operational branch transactions (today, or past open date if closing yesterday's forgotten operational day)
  const todayBranchTrx = transaksiList.filter(
    (t) => matchesBranch(t.cabang) && t.tanggal === activeShiftDate && t.status === 'Sukses'
  );

  const totalOmzetToday = todayBranchTrx.reduce((acc, t) => acc + (Number(t.total) || 0), 0);
  const totalModalToday = todayBranchTrx.reduce((acc, t) => acc + (Number(t.totalModal) || 0), 0);
  const totalUntungToday = todayBranchTrx.reduce((acc, t) => acc + (Number(t.totalUntung) || 0), 0);
  const totalTrxCount = todayBranchTrx.length;

  const totalCashTrx = todayBranchTrx
    .filter((t) => t.metodeBayar === 'Cash')
    .reduce((acc, t) => acc + (Number(t.total) || 0), 0);

  // OTOMATIS: Ambil semua pengeluaran pada tanggal operasional aktif yang statusnya Disetujui
  const branchApprovedExpenses = pengeluaranList.filter(
    (p) => matchesBranch(p.cabang) && p.tanggal === activeShiftDate && p.status === 'Disetujui'
  );
  const totalPengeluaranAcc = branchApprovedExpenses.reduce((sum, p) => sum + (Number(p.nominal) || 0), 0);

  // Setoran = Omzet - Total Pengeluaran Disetujui
  const setoranAkhirOtomatis = Math.max(0, totalOmzetToday - totalPengeluaranAcc);

  // Expected Cash calculation (Store Level)
  const modalAwal = Number(myBranchState?.modalAwal) || 0;
  const expectedCashLaci = modalAwal + totalCashTrx - totalPengeluaranAcc;

  // Per-Shift Live Financial Metrics (when a shift is active)
  const activeShiftTrx = activeShift
    ? todayBranchTrx.filter(
        (t) =>
          (t.shiftId && t.shiftId === activeShift.id) ||
          (!t.shiftId && t.kasirId === activeShift.kasirId)
      )
    : [];
  const shiftOmzet = activeShiftTrx.reduce((acc, t) => acc + (Number(t.total) || 0), 0);
  const shiftCashTrx = activeShiftTrx
    .filter((t) => t.metodeBayar === 'Cash')
    .reduce((acc, t) => acc + (Number(t.total) || 0), 0);
  const shiftQrisTrx = activeShiftTrx
    .filter((t) => t.metodeBayar === 'QRIS')
    .reduce((acc, t) => acc + (Number(t.total) || 0), 0);
  const shiftApprovedExpenses = activeShift
    ? branchApprovedExpenses.filter((p) => p.kasirId === activeShift.kasirId)
    : [];
  const shiftPengeluaranAcc = shiftApprovedExpenses.reduce(
    (sum, p) => sum + (Number(p.nominal) || 0),
    0
  );
  const modalAwalShiftAktif = Number(activeShift?.modalAwal) || 0;
  const expectedCashShift = modalAwalShiftAktif + shiftCashTrx - shiftPengeluaranAcc;

  // Crew hadir bekerja pada tanggal operasional aktif (Hanya Tepat Waktu & Terlambat)
  const branchCrewToday = absensiList.filter(
    (a) =>
      matchesBranch(a.cabang) &&
      a.tanggal === activeShiftDate &&
      (a.status === 'Tepat Waktu' || a.status === 'Terlambat')
  );
  const crewPulangCount = branchCrewToday.length > 0 ? branchCrewToday.length : 1;
  const crewPulangNames =
    branchCrewToday.length > 0
      ? branchCrewToday.map((c) => `${c.nama} (${c.jabatan || 'CREW'})`)
      : [`${currentUser.nama} (${currentUser.jabatan})`];

  // Buka Toko (Hanya jika belum tutup hari ini & tidak sedang buka)
  const handleBukaToko = (e: React.FormEvent) => {
    e.preventDefault();
    setBukaError(null);
    if (isSudahTutupHariIni) {
      setBukaError('Toko sudah ditutup untuk hari ini dan tidak dapat dibuka kembali. Harap tunggu hari esok.');
      return;
    }

    if (effectiveMyStatus === 'Buka') {
      setBukaError('Toko saat ini masih berstatus BUKA. Silakan lakukan Tutup Toko terlebih dahulu jika ingin menutup operasional.');
      return;
    }

    if (isBeforeJamBuka) {
      setBukaError(
        `Belum masuk jam buka cabang ${currentBranchName}! Jadwal buka toko adalah pukul ${branchJamBuka} WIB (waktu saat ini ${nowClock} WIB).`
      );
      return;
    }

    onUpdateTokoState(currentCabang, {
      status: 'Buka',
      jamBuka: getNowShortTime(),
      jamTutup: undefined,
      kasirNama: currentUser.nama,
      modalAwal: 0,
      terakhirUpdate: `${today} ${getNowShortTime()}`,
      terakhirTutupTanggal: undefined,
      sudahTutupHariIni: false,
      shiftStatus: 'Tutup',
      activeShift: null,
      shiftHistory: [],
    });

    onAddAuditLog?.({
      siapa: `${currentUser.nama} (${currentUser.jabatan})`,
      cabang: currentBranchName,
      aksi: 'Buka Toko',
      nominal: 0,
      keterangan: `Membuka operasional cabang ${currentBranchName}. Menunggu Buka Shift Kasir untuk input modal kas laci.`,
    });

    setShowBukaModal(false);
  };

  // Buka Shift Kasir (Tanpa harus buka ulang toko, mendukung ganti kasir Shift 1 -> Shift 2 dst.)
  const handleBukaShift = (e: React.FormEvent) => {
    e.preventDefault();
    setBukaShiftError(null);

    if (effectiveMyStatus !== 'Buka') {
      setBukaShiftError('Toko belum berstatus BUKA. Harap lakukan Buka Toko terlebih dahulu.');
      return;
    }

    if (hasActiveShift) {
      setBukaShiftError(
        `Shift #${activeShift?.shiftKe || ''} (${activeShift?.kasirNama || 'Kasir'}) masih BUKA. Harap lakukan Tutup Shift terlebih dahulu sebelum membuka shift baru.`
      );
      return;
    }

    if (!isAbsenToday) {
      setBukaShiftError(
        isAlreadyClockedOutToday
          ? 'Anda sudah tercatat Absen Pulang hari ini sehingga tidak dapat membuka shift kasir baru.'
          : 'Anda wajib melakukan Absen Masuk terlebih dahulu di menu Absensi sebelum membuka shift kasir.'
      );
      return;
    }

    const nominalShiftAwal = Number(modalAwalShift) || 0;
    const nowTime = getNowShortTime();
    const newShift: ShiftKasir = {
      id: 'shift-' + Date.now(),
      shiftKe: nextShiftNumber,
      tanggal: activeShiftDate,
      cabang: currentBranchName,
      kasirId: currentUser.id,
      kasirNama: currentUser.nama,
      kasirJabatan: currentUser.jabatan,
      jamBuka: nowTime,
      modalAwal: nominalShiftAwal,
      status: 'Buka',
    };

    onUpdateTokoState(currentCabang, {
      shiftStatus: 'Buka',
      activeShift: newShift,
      modalAwal: nominalShiftAwal,
      kasirNama: currentUser.nama,
      terakhirUpdate: `${activeShiftDate} ${nowTime}`,
    });

    onAddAuditLog?.({
      siapa: `${currentUser.nama} (${currentUser.jabatan})`,
      cabang: currentBranchName,
      aksi: 'Buka Shift Kasir',
      nominal: nominalShiftAwal,
      keterangan: `Membuka Shift #${newShift.shiftKe} oleh ${currentUser.nama} di ${currentBranchName} dengan modal awal laci shift ${formatRupiah(nominalShiftAwal)}`,
    });

    setShowBukaShiftModal(false);
  };

  // Tutup Shift Kasir (Hanya menutup shift kasir saat ganti kasir / akhir shift, TIDAK menutup toko)
  const handleTutupShift = (e: React.FormEvent) => {
    e.preventDefault();
    setTutupShiftError(null);

    if (!activeShift) {
      setTutupShiftError('Tidak ada shift kasir yang sedang aktif.');
      return;
    }

    const nowTime = getNowShortTime();
    const cashInput = Number(cashFisikShift) || 0;
    const closedShift: ShiftKasir = {
      ...activeShift,
      jamTutup: nowTime,
      cashFisikAkhir: cashInput,
      expectedCash: expectedCashShift,
      selisihCash: cashInput - expectedCashShift,
      totalOmzet: shiftOmzet,
      totalCash: shiftCashTrx,
      totalQris: shiftQrisTrx,
      totalTransaksi: activeShiftTrx.length,
      totalPengeluaranAcc: shiftPengeluaranAcc,
      catatan: catatanTutupShift.trim() || 'Serah terima shift kasir selesai',
      status: 'Tutup',
    };

    const existingHistory = Array.isArray(myBranchState?.shiftHistory)
      ? myBranchState.shiftHistory.filter((s) => s.id !== closedShift.id)
      : [];
    const nextHistory = [...existingHistory, closedShift];

    onUpdateTokoState(currentCabang, {
      status: 'Buka', // Toko tetap BUKA saat ganti kasir!
      shiftStatus: 'Tutup',
      activeShift: null,
      shiftHistory: nextHistory,
      terakhirUpdate: `${activeShiftDate} ${nowTime}`,
    });

    onAddAuditLog?.({
      siapa: `${currentUser.nama} (${currentUser.jabatan})`,
      cabang: currentBranchName,
      aksi: 'Tutup Shift Kasir',
      nominal: shiftOmzet,
      keterangan: `Menutup Shift #${closedShift.shiftKe} (${closedShift.kasirNama}) di ${currentBranchName}: Omzet ${formatRupiah(shiftOmzet)} (${activeShiftTrx.length} transaksi), Fisik Kas ${formatRupiah(cashInput)}, Selisih ${formatRupiah(cashInput - expectedCashShift)}. Operasional toko tetap BUKA.`,
    });

    setShowTutupShiftModal(false);
    setSubmittedShift(closedShift);
  };

  // Tutup Toko Handler (Tanpa Foto, WAJIB Shift sudah ditutup terlebih dahulu)
  const handleTutupToko = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (hasActiveShift) {
      setValidationError(
        `Tidak dapat menutup toko! Shift #${activeShift?.shiftKe || 1} (${activeShift?.kasirNama || 'Kasir'}) masih berstatus BUKA. Harap lakukan Tutup Shift Kasir terlebih dahulu.`
      );
      return;
    }

    if (isBeforeJamTutupToday) {
      setValidationError(
        `Belum waktunya tutup toko! Jadwal tutup operasional cabang ${currentBranchName} adalah pukul ${branchJamTutup} WIB (waktu saat ini ${nowClock} WIB).`
      );
      return;
    }

    const shiftLogsToday = shiftHistoryToday;
    const totalCashLaciShifts = shiftLogsToday.reduce(
      (sum, s) => sum + (Number(s.cashFisikAkhir) || 0),
      0
    );
    const totalModalShifts =
      shiftLogsToday.length > 0 ? Number(shiftLogsToday[0].modalAwal) || modalAwal : modalAwal;
    const selisihCashVal =
      shiftLogsToday.length > 0
        ? shiftLogsToday.reduce((sum, s) => sum + (Number(s.selisihCash) || 0), 0)
        : 0 - expectedCashLaci;
    const shiftKasirNames = Array.from(
      new Set(shiftLogsToday.map((s) => s.kasirNama).filter(Boolean))
    );
    const kasirBertugasLabel =
      shiftKasirNames.length > 0 ? shiftKasirNames.join(', ') : currentUser.nama;

    const isClosingPreviousDayShift = isStaleOpenFromPastDay && Boolean(staleOpenDate) && staleOpenDate !== today;
    const closeDate = isClosingPreviousDayShift ? staleOpenDate : today;

    const newLaporan: LaporanHarian = {
      id: 'lap-' + Date.now(),
      tanggal: closeDate,
      cabang: currentBranchName,
      kasirId: currentUser.id,
      kasirNama: currentUser.nama,
      nama: currentUser.nama,
      jabatan: currentUser.jabatan,
      kasirBertugas: kasirBertugasLabel,
      jamBuka: myBranchState?.jamBuka || '08:00',
      jamTutup: getNowShortTime(),
      modalAwal: totalModalShifts,
      totalOmzet: totalOmzetToday,
      totalTransaksi: totalTrxCount,
      totalModal: totalModalToday,
      totalUntung: totalUntungToday,
      pengeluaran: totalPengeluaranAcc,
      pengeluaranAcc: totalPengeluaranAcc,
      cashLaci: totalCashLaciShifts,
      setoran: setoranAkhirOtomatis,
      selisihCash: selisihCashVal,
      statusToko: 'Tutup',
      catatan: catatanTutup.trim(),
      crewPulangCount: crewPulangCount,
      crewPulangNames: crewPulangNames,
      shiftLogs: shiftLogsToday,
    };

    onAddLaporanHarian(newLaporan);

    onAddAuditLog?.({
      siapa: `${currentUser.nama} (${currentUser.jabatan})`,
      cabang: currentBranchName,
      aksi: 'Tutup Toko',
      nominal: setoranAkhirOtomatis,
      keterangan: `Tutup Toko ${currentBranchName} (${closeDate}): Omzet ${formatRupiah(totalOmzetToday)}, Pengeluaran ACC ${formatRupiah(totalPengeluaranAcc)}, Setoran Akhir ${formatRupiah(setoranAkhirOtomatis)}, Kasir Shift (${kasirBertugasLabel}) Kas Laci ${formatRupiah(totalCashLaciShifts)}, Crew Pulang ${crewPulangCount} orang`,
    });

    onUpdateTokoState(currentCabang, {
      status: 'Tutup',
      jamTutup: getNowShortTime(),
      kasirNama: currentUser.nama,
      modalAwal: 0,
      terakhirUpdate: `${closeDate} ${getNowShortTime()}`,
      terakhirTutupTanggal: closeDate,
      // Only lock out today's reopening if this closing is for today's operational day
      sudahTutupHariIni: !isClosingPreviousDayShift,
      shiftStatus: 'Tutup',
      activeShift: null,
    });

    setShowTutupModal(false);
    setSubmittedLaporan(newLaporan);
    setShowWaModal(true);
  };

  // Build WA Report format requested by User:
  // "LAPORAN TUTUP TOKO [CABANG] [TANGGAL] Omzet: Rp, Pengeluaran ACC: Rp, Setoran Akhir: Rp, Crew Pulang: orang."
  const buildLaporanTutupWa = (lap: LaporanHarian): string => {
    if (!lap) return '';
    const cabangName = (lap.cabang || '').toUpperCase();
    const omzetVal = formatRupiah(lap.totalOmzet || 0);
    const pengeluaranVal = formatRupiah(lap.pengeluaranAcc ?? lap.pengeluaran ?? 0);
    const setoranVal = formatRupiah(
      lap.setoran ?? ((lap.totalOmzet || 0) - (lap.pengeluaranAcc ?? lap.pengeluaran ?? 0))
    );
    const crewCount =
      lap.crewPulangCount ??
      (Array.isArray(lap.crewPulangNames) ? lap.crewPulangNames.length : (lap.crewHadir?.length || 1));
    const crewNamesStr =
      Array.isArray(lap.crewPulangNames) && lap.crewPulangNames.length > 0
        ? ` (${lap.crewPulangNames.join(', ')})`
        : Array.isArray(lap.crewHadir) && lap.crewHadir.length > 0
        ? ` (${lap.crewHadir.join(', ')})`
        : '';

    const shiftLogsList = Array.isArray(lap.shiftLogs) ? lap.shiftLogs : [];
    const kasLaciSection =
      shiftLogsList.length > 0
        ? `Kas Laci (Input Shift Kasir):\n${shiftLogsList
            .map(
              (sh) =>
                `- Shift #${sh.shiftKe} ${sh.kasirNama}: ${formatRupiah(Number(sh.cashFisikAkhir) || 0)}`
            )
            .join('\n')}`
        : `Fisik Kas Laci (${lap.kasirNama || 'Kasir'}): ${formatRupiah(lap.cashLaci || 0)}`;

    return `LAPORAN TUTUP TOKO ${brandName.toUpperCase()} - ${cabangName} (${lap.tanggal})
Omzet: ${omzetVal}
Pengeluaran ACC: ${pengeluaranVal}
Setoran Akhir: ${setoranVal}
Crew Pulang: ${crewCount} orang${crewNamesStr}
${kasLaciSection}
Jam: ${lap.jamBuka || '-'} - ${lap.jamTutup || '-'}`;
  };

  const currentWaText = submittedLaporan ? buildLaporanTutupWa(submittedLaporan) : '';
  const currentWaUrl = `https://wa.me/${formatWaPhone(resolvedOwnerPhone)}?text=${encodeURIComponent(currentWaText)}`;

  const handleCopyWaText = () => {
    if (!currentWaText) return;
    navigator.clipboard.writeText(currentWaText);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2500);
  };

  const branches: string[] = getStoreBranchNames(dataCabangList);
  const visibleBranches = isOwnerOrAdminDc
    ? branches
    : branches.filter((b) => matchesBranch(b));
  const visibleLaporanHarian = isOwnerOrAdminDc
    ? laporanHarianList
    : laporanHarianList.filter((lap) => matchesBranch(lap.cabang));

  const buildShiftSummaryWa = (shift: ShiftKasir): string => {
    const selisihVal = Number(shift.selisihCash) || 0;
    const selisihText =
      selisihVal === 0
        ? 'Pas (Rp 0)'
        : selisihVal > 0
        ? `+${formatRupiah(selisihVal)} (Lebih)`
        : `${formatRupiah(selisihVal)} (Kurang)`;
    return `LAPORAN TUTUP SHIFT KASIR #${shift.shiftKe} - ${(shift.cabang || currentBranchName).toUpperCase()} (${shift.tanggal})
Kasir: ${shift.kasirNama}
Jam Shift: ${shift.jamBuka} - ${shift.jamTutup || '-'}
Modal Awal Shift: ${formatRupiah(shift.modalAwal || 0)}
Omzet Shift: ${formatRupiah(shift.totalOmzet || 0)} (${shift.totalTransaksi || 0} transaksi)
- Tunai (Cash): ${formatRupiah(shift.totalCash || 0)}
- Non-Tunai (QRIS): ${formatRupiah(shift.totalQris || 0)}
Pengeluaran Shift ACC: ${formatRupiah(shift.totalPengeluaranAcc || 0)}
Fisik Kas Laci: ${formatRupiah(shift.cashFisikAkhir || 0)}
Selisih Kas: ${selisihText}
Catatan: ${shift.catatan || '-'}
Status Toko: TETAP BUKA (Siap lanjut shift berikutnya / tutup toko)`;
  };

  const handleCopyShiftText = () => {
    if (!submittedShift) return;
    navigator.clipboard.writeText(buildShiftSummaryWa(submittedShift));
    setIsShiftCopied(true);
    setTimeout(() => setIsShiftCopied(false), 2500);
  };

  const handleResetBranchStatus = (branchName: string) => {
    const targetCabang = branchName as Exclude<Cabang, 'DC PUSAT'>;
    onUpdateTokoState(targetCabang, {
      status: 'Belum Buka',
      jamBuka: undefined,
      jamTutup: undefined,
      kasirNama: undefined,
      modalAwal: 0,
      terakhirUpdate: `${today} ${getNowShortTime()}`,
      terakhirTutupTanggal: undefined,
      sudahTutupHariIni: false,
      shiftStatus: 'Tutup',
      activeShift: null,
      shiftHistory: [],
    });
    onAddAuditLog?.({
      siapa: `${currentUser.nama} (${currentUser.jabatan})`,
      cabang: branchName,
      aksi: 'Reset Status Toko',
      nominal: 0,
      keterangan: `Mereset status operasional cabang ${branchName} kembali ke Belum Buka`,
    });
    setResetTargetBranch(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Store className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            <h2 className="text-xl font-black text-slate-800 dark:text-slate-100">
              Buka / Tutup Toko & Closing Kasir
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Pengelolaan jam operasional, verifikasi kas fisik laci & absen pulang crew, serta perhitungan setoran otomatis dari pengeluaran yang telah di-ACC.
          </p>
        </div>
      </div>

      {/* CABANG VIEW */}
      {!isActingAtPusat && (
        <div className="space-y-4">
          {isSudahTutupHariIni && (
            <div className="p-4 bg-slate-900 dark:bg-slate-950 border-2 border-slate-700 rounded-2xl text-white shadow-md flex items-center gap-3 text-xs">
              <Lock className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <strong className="text-amber-400">Toko Sudah Ditutup Hari Ini ({today}):</strong>
                <p className="text-slate-300 mt-0.5">
                  Sesuai aturan keamanan sistem, toko hanya dapat dibuka 1 kali per hari. Pembukaan toko baru dapat dilakukan besok hari.
                </p>
              </div>
            </div>
          )}

          {isStaleOpenFromPastDay && (
            <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-300 dark:border-amber-700 rounded-2xl flex items-center gap-3 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <div>
                <strong className="block">Shift Tanggal Sebelumnya ({staleOpenDate}) Belum Ditutup</strong>
                <span>
                  Klik <strong>TUTUP TOKO &amp; CLOSING</strong> untuk menutup shift {staleOpenDate}, setelah itu toko dapat dibuka kembali untuk operasional hari ini ({today}).
                </span>
              </div>
            </div>
          )}

          {effectiveMyStatus === 'Buka' && !hasActiveShift && !isAbsenToday && (
            <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-800 dark:text-red-200">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
                <span>
                  <strong>Langkah Berikutnya (Absen Masuk):</strong>{' '}
                  {isAlreadyClockedOutToday
                    ? 'Anda sudah tercatat Absen Pulang hari ini.'
                    : 'Toko sudah BUKA. Silakan lakukan Absen Masuk terlebih dahulu di menu Absensi sebelum membuka Shift Kasir.'}
                </span>
              </div>
              {onNavigateToTab && !isAlreadyClockedOutToday && (
                <button
                  type="button"
                  onClick={() => onNavigateToTab('absensi')}
                  className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs shrink-0 cursor-pointer transition"
                >
                  Ke Menu Absensi
                </button>
              )}
            </div>
          )}

          {/* Current Branch Status Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-orange-200 dark:border-orange-800/70 p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b dark:border-slate-800 pb-4">
              <div>
                <span className="text-[10px] font-extrabold bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 px-2.5 py-0.5 rounded-full uppercase">
                  {currentBranchName}
                </span>
                <h3 className="text-base font-black text-slate-800 dark:text-slate-100 mt-1 flex items-center gap-2 flex-wrap">
                  <span>Status Operasional Toko:</span>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-black ${
                      effectiveMyStatus === 'Buka'
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                        : effectiveMyStatus === 'Tutup'
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                        : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {effectiveMyStatus}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  Penanggung Jawab: <strong>{currentUser.nama}</strong> ({currentUser.jabatan}) • Jam Buka Aktual: <strong>{effectiveMyStatus === 'Buka' ? (myBranchState?.jamBuka || '-') : '-'}</strong> • Jadwal Operasional: <strong>{branchJamBuka} - {branchJamTutup} WIB</strong>
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {effectiveMyStatus !== 'Buka' ? (
                  <button
                    type="button"
                    disabled={isSudahTutupHariIni || isBeforeJamBuka}
                    onClick={() => {
                      if (isSudahTutupHariIni || isBeforeJamBuka) return;
                      setBukaError(null);
                      setValidationError(null);
                      setShowBukaModal(true);
                    }}
                    title={
                      isSudahTutupHariIni
                        ? 'Toko sudah ditutup hari ini'
                        : isBeforeJamBuka
                        ? `Toko baru dapat dibuka mulai pukul ${branchJamBuka} WIB`
                        : 'Buka operasional toko hari ini'
                    }
                    className={`px-4 py-2.5 font-extrabold rounded-xl text-xs flex items-center gap-2 shadow-sm transition tabular-nums ${
                      isSudahTutupHariIni || isBeforeJamBuka
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300 dark:border-slate-700 cursor-not-allowed'
                        : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white cursor-pointer'
                    }`}
                  >
                    <Unlock className="w-4 h-4" />
                    <span>
                      {isSudahTutupHariIni
                        ? 'TUTUP S/D BESOK'
                        : isBeforeJamBuka
                        ? `BUKA MULAI ${branchJamBuka}`
                        : 'BUKA TOKO SEKARANG'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={hasActiveShift || isBeforeJamTutupToday}
                    onClick={() => {
                      if (hasActiveShift || isBeforeJamTutupToday) return;
                      setValidationError(null);
                      setShowTutupModal(true);
                    }}
                    title={
                      hasActiveShift
                        ? 'Tutup Shift Kasir terlebih dahulu sebelum Tutup Toko'
                        : isBeforeJamTutupToday
                        ? `Tombol Tutup Toko aktif mulai pukul ${branchJamTutup} WIB`
                        : 'Tutup operasional toko & buat laporan closing harian'
                    }
                    className={`px-4 py-2.5 font-extrabold rounded-xl text-xs flex items-center gap-2 shadow-sm transition tabular-nums ${
                      hasActiveShift || isBeforeJamTutupToday
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300 dark:border-slate-700 cursor-not-allowed'
                        : 'bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-700 hover:to-orange-700 text-white cursor-pointer'
                    }`}
                  >
                    <Lock className="w-4 h-4" />
                    <span>
                      {hasActiveShift
                        ? 'TUTUP TOKO (TUTUP SHIFT DULU)'
                        : isBeforeJamTutupToday
                        ? `TUTUP TOKO (MULAI ${branchJamTutup})`
                        : 'TUTUP TOKO & CLOSING'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Info Banner if before scheduled jamBuka */}
            {effectiveMyStatus !== 'Buka' && !isSudahTutupHariIni && isBeforeJamBuka && (
              <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 rounded-xl flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200 tabular-nums">
                <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="block">Belum Masuk Jam Buka Operasional ({branchJamBuka} WIB)</strong>
                  <span>
                    Jam operasional cabang <strong>{currentBranchName}</strong> diatur pukul <strong>{branchJamBuka} - {branchJamTutup} WIB</strong> (saat ini {nowClock} WIB). Tombol <strong>BUKA TOKO SEKARANG</strong> aktif otomatis pada pukul {branchJamBuka} WIB.
                  </span>
                </div>
              </div>
            )}

            {/* Warning Block if Active Shift Still Open OR before scheduled jamTutup */}
            {effectiveMyStatus === 'Buka' && (hasActiveShift || isBeforeJamTutupToday) && (
              <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 rounded-xl flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200 tabular-nums">
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <strong className="block">Tombol Tutup Toko Belum Dapat Diklik</strong>
                  {hasActiveShift && activeShift && (
                    <span className="block">
                      • Shift Kasir <strong>#{activeShift.shiftKe}</strong> atas nama <strong>{activeShift.kasirNama}</strong> masih berstatus <strong>BUKA</strong>. Tutup shift kasir terlebih dahulu sebelum menjalankan Tutup Toko.
                    </span>
                  )}
                  {isBeforeJamTutupToday && (
                    <span className="block">
                      • Belum memasuki jam tutup operasional cabang <strong>{currentBranchName}</strong> ({branchJamTutup} WIB, saat ini {nowClock} WIB).
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* STEP 2: PANEL SHIFT KASIR (BUKA SHIFT / GANTI KASIR / TUTUP SHIFT) */}
            {effectiveMyStatus === 'Buka' && (
              <div className={`p-4 rounded-2xl border-2 space-y-4 ${
                activeShift
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800'
                  : 'bg-blue-50/70 dark:bg-blue-950/25 border-blue-300 dark:border-blue-800'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        activeShift
                          ? 'bg-emerald-600 text-white'
                          : 'bg-blue-600 text-white'
                      }`}>
                        {activeShift ? `SHIFT #${activeShift.shiftKe} AKTIF` : 'SHIFT KASIR BELUM BUKA'}
                      </span>
                      <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                        {activeShift
                          ? `Kasir Bertugas: ${activeShift.kasirNama} (Buka ${activeShift.jamBuka})`
                          : `Siap Buka Shift #${nextShiftNumber} — POS Kasir Terkunci`}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {activeShift
                        ? 'Saat pergantian kasir, klik Tutup Shift Kasir. Operasional toko tetap BUKA agar kasir berikutnya dapat Buka Shift.'
                        : 'Toko sudah BUKA. Setelah melakukan Absen Masuk, kasir wajib klik Buka Shift Kasir agar terminal POS dapat digunakan.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 shrink-0">
                    {!activeShift ? (
                      <button
                        type="button"
                        onClick={() => {
                          setModalAwalShift(150000);
                          setBukaShiftError(null);
                          setShowBukaShiftModal(true);
                        }}
                        className="px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black rounded-xl text-xs flex items-center gap-2 shadow-sm cursor-pointer transition"
                      >
                        <Users className="w-4 h-4" />
                        <span>BUKA SHIFT KASIR (#{nextShiftNumber})</span>
                      </button>
                    ) : (
                      <>
                        {onNavigateToTab && activeShift.kasirId === currentUser.id && isAbsenToday && (
                          <button
                            type="button"
                            onClick={() => onNavigateToTab('pos')}
                            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-xs flex items-center gap-1.5 shadow-xs cursor-pointer transition"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>Buka POS Kasir</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setCashFisikShift(expectedCashShift);
                            setCatatanTutupShift('Serah terima shift kasir lancar');
                            setTutupShiftError(null);
                            setShowTutupShiftModal(true);
                          }}
                          className="px-4 py-2 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white font-black rounded-xl text-xs flex items-center gap-1.5 shadow-xs cursor-pointer transition"
                        >
                          <Clock className="w-4 h-4" />
                          <span>TUTUP SHIFT #{activeShift.shiftKe} (GANTI KASIR)</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Live Shift Metrics */}
                {activeShift && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs pt-2 border-t border-emerald-200/80 dark:border-emerald-800/60">
                    <div className="p-2.5 bg-white/80 dark:bg-slate-900/80 rounded-xl border border-emerald-200/70 dark:border-emerald-800/60">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Modal Awal Shift</span>
                      <span className="font-black text-slate-800 dark:text-slate-100 tabular-nums">
                        {formatRupiah(modalAwalShiftAktif)}
                      </span>
                    </div>
                    <div className="p-2.5 bg-white/80 dark:bg-slate-900/80 rounded-xl border border-emerald-200/70 dark:border-emerald-800/60">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Omzet Shift #{activeShift.shiftKe}</span>
                      <span className="font-black text-orange-600 dark:text-orange-400 tabular-nums">
                        {formatRupiah(shiftOmzet)} ({activeShiftTrx.length} nota)
                      </span>
                    </div>
                    <div className="p-2.5 bg-white/80 dark:bg-slate-900/80 rounded-xl border border-emerald-200/70 dark:border-emerald-800/60">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Cash / QRIS Shift</span>
                      <span className="font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                        {formatRupiah(shiftCashTrx)} / {formatRupiah(shiftQrisTrx)}
                      </span>
                    </div>
                    <div className="p-2.5 bg-white/80 dark:bg-slate-900/80 rounded-xl border border-emerald-200/70 dark:border-emerald-800/60">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Estimasi Kas Laci Shift</span>
                      <span className="font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatRupiah(expectedCashShift)}
                      </span>
                    </div>
                  </div>
                )}

                {/* Shift History Today */}
                {shiftHistoryToday.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-2">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Riwayat Shift Hari Ini ({shiftHistoryToday.length} Shift Selesai):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {shiftHistoryToday.map((sh) => (
                        <div
                          key={sh.id}
                          className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-extrabold text-slate-800 dark:text-slate-100">
                              Shift #{sh.shiftKe} • {sh.kasirNama}
                            </div>
                            <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                              {sh.jamBuka} - {sh.jamTutup || '-'} • {sh.totalTransaksi || 0} transaksi
                            </div>
                          </div>
                          <div className="text-right tabular-nums">
                            <div className="font-black text-orange-600 dark:text-orange-400">
                              {formatRupiah(sh.totalOmzet || 0)}
                            </div>
                            <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                              Kas Fisik: {formatRupiah(sh.cashFisikAkhir || 0)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Live Financial Metrics Today */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-slate-400 block text-[10px]">
                  {isStaleOpenFromPastDay ? `Omzet (${activeShiftDate})` : 'Omzet Hari Ini'}
                </span>
                <span className="font-extrabold tabular-nums text-orange-600 dark:text-orange-400 text-sm">
                  {formatRupiah(totalOmzetToday)}
                </span>
                <span className="text-[10px] text-slate-400 block tabular-nums">
                  {totalTrxCount} Transaksi
                </span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-slate-400 block text-[10px]">Pengeluaran Disetujui (ACC)</span>
                <span className="font-extrabold tabular-nums text-red-600 dark:text-red-400 text-sm">
                  {formatRupiah(totalPengeluaranAcc)}
                </span>
                <span className="text-[10px] text-slate-400 block tabular-nums">
                  {branchApprovedExpenses.length} Nota di-ACC
                </span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-slate-400 block text-[10px]">Setoran Otomatis</span>
                <span className="font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 text-sm">
                  {formatRupiah(setoranAkhirOtomatis)}
                </span>
                <span className="text-[10px] text-slate-400 block">
                  Omzet - Pengeluaran ACC
                </span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-slate-400 block text-[10px]">Modal Kas Laci (Shift)</span>
                <span className="font-extrabold tabular-nums text-slate-800 dark:text-slate-100 text-sm">
                  {formatRupiah(activeShift ? modalAwalShiftAktif : modalAwal)}
                </span>
                <span className="text-[10px] text-slate-400 block">
                  {activeShift
                    ? `Shift #${activeShift.shiftKe} • ${activeShift.kasirNama}`
                    : 'Diinput saat Buka Shift'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MONITORING STATUS CABANG */}
      <div className="space-y-3">
        <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm flex items-center gap-2">
          <Store className="w-4 h-4 text-orange-600 dark:text-orange-400" />
          <span className="tabular-nums">
            {isOwnerOrAdminDc
              ? `Status Operasional Seluruh Cabang (${visibleBranches.length} Cabang)`
              : `Status Operasional Cabang ${currentBranchName}`}
          </span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleBranches.map((b) => {
            const rawState = getTokoStateForBranch(tokoState, b, dataCabangList);
            const effStatus = getEffectiveTokoStatus(rawState, today);
            const pastOpen = isTokoOpenFromPastDay(rawState, today);
            const pastOpenDate = getTokoStateOpenDate(rawState);
            const branchActiveShift = getActiveShiftForBranch(rawState, today);
            const branchCfg = getBranchById(b, dataCabangList);
            const bJamBuka = normalizeHHmm(branchCfg?.jamBuka, '08:00');
            const bJamTutup = normalizeHHmm(branchCfg?.jamTutup, '20:00');
            const bTrx = transaksiList.filter(
              (t) => matchesBranch(t.cabang, b) && t.tanggal === today && t.status === 'Sukses'
            );
            const bOmzet = bTrx.reduce((acc, t) => acc + (Number(t.total) || 0), 0);
            const isOpened = effStatus === 'Buka';

            return (
              <div
                key={b}
                className={`bg-white dark:bg-slate-900 rounded-2xl border p-5 shadow-xs relative ${
                  isOpened
                    ? 'border-emerald-300 dark:border-emerald-700 ring-2 ring-emerald-400/20'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-extrabold text-slate-800 dark:text-slate-100 text-base">{b}</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Kasir: <strong className="text-slate-700 dark:text-slate-200">{effStatus === 'Belum Buka' ? 'Belum Masuk' : (branchActiveShift?.kasirNama || rawState?.kasirNama || 'Belum Masuk')}</strong>
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                      Jadwal: {bJamBuka} - {bJamTutup} WIB
                    </p>
                  </div>

                  <span
                    className={`px-3 py-1 rounded-full text-xs font-black shrink-0 ${
                      effStatus === 'Buka'
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                        : effStatus === 'Tutup'
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                        : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {pastOpen ? `Buka (${pastOpenDate})` : effStatus}
                  </span>
                </div>

                {isOpened && (
                  <div className="mt-2.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                        branchActiveShift
                          ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                          : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      <Users className="w-3 h-3" />
                      <span>
                        {branchActiveShift
                          ? `Shift #${branchActiveShift.shiftKe}: ${branchActiveShift.kasirNama}`
                          : 'Belum Buka Shift'}
                      </span>
                    </span>
                  </div>
                )}

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Jam Buka</span>
                    <span className="font-bold tabular-nums text-slate-700 dark:text-slate-200">
                      {effStatus === 'Belum Buka' ? '-' : (rawState?.jamBuka || '-')}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Omzet Berjalan</span>
                    <span className="font-black tabular-nums text-orange-600 dark:text-orange-400">{formatRupiah(bOmzet)}</span>
                  </div>
                </div>

                {isOwnerOrAdminDc && (effStatus === 'Buka' || effStatus === 'Tutup') && (
                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setResetTargetBranch(b)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[11px] cursor-pointer transition"
                    >
                      Reset Status ke Belum Buka
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ARSIP CLOSING TOKO */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm flex items-center gap-2">
            <FileText className="w-4 h-4 text-orange-600 dark:text-orange-400" />
            <span>
              {isOwnerOrAdminDc ? 'Riwayat Laporan Closing Toko' : `Riwayat Laporan Closing ${currentBranchName}`}
            </span>
          </h3>
          <span className="text-xs text-slate-400 tabular-nums">
            Total {visibleLaporanHarian.length} Arsip Closing
          </span>
        </div>

        {visibleLaporanHarian.length === 0 ? (
          <div className="py-8 text-center text-slate-400 dark:text-slate-500 text-xs">
            Belum ada arsip closing laporan harian yang disimpan.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold uppercase text-[10px]">
                  <th className="py-3 px-3">Tanggal / Cabang</th>
                  <th className="py-3 px-3">Kasir Bertugas</th>
                  <th className="py-3 px-3 text-right">Omzet</th>
                  <th className="py-3 px-3 text-right">Pengeluaran ACC</th>
                  <th className="py-3 px-3 text-right">Setoran Akhir</th>
                  <th className="py-3 px-3 text-right">Kas Laci (Per Kasir)</th>
                  <th className="py-3 px-3 text-center">Crew Pulang</th>
                  <th className="py-3 px-3 text-center">Aksi Laporan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleLaporanHarian
                  .slice()
                  .reverse()
                  .map((lap) => {
                    const lapBranchName = getBranchName(lap.cabang, dataCabangList) || lap.cabang;
                    const shiftLogs = Array.isArray(lap.shiftLogs) ? lap.shiftLogs : [];
                    return (
                    <tr key={lap.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition align-top">
                      <td className="py-3 px-3 font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap tabular-nums">
                        <div>{lap.tanggal}</div>
                        <div className="text-orange-700 dark:text-orange-400 font-extrabold text-[11px]">
                          {lapBranchName}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300 font-medium tabular-nums">
                        {shiftLogs.length > 0 ? (
                          <div className="space-y-1">
                            {shiftLogs.map((sh) => (
                              <div key={sh.id} className="flex items-center gap-1.5 whitespace-nowrap">
                                <span className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[9px] font-black">
                                  Shift #{sh.shiftKe}
                                </span>
                                <span className="font-bold text-slate-800 dark:text-slate-100 text-[11px]">
                                  {sh.kasirNama}
                                </span>
                              </div>
                            ))}
                            <div className="text-[10px] text-slate-400">
                              {lap.jamBuka || '-'} - {lap.jamTutup || '-'}
                            </div>
                          </div>
                        ) : (
                          <div className="whitespace-nowrap">
                            <div>{lap.kasirBertugas || lap.kasirNama || '-'}</div>
                            <div className="text-[10px] text-slate-400">{lap.jamBuka || '-'} - {lap.jamTutup || '-'}</div>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-black tabular-nums text-orange-600 dark:text-orange-400 whitespace-nowrap">
                        {formatRupiah(Number(lap.totalOmzet) || 0)}
                      </td>
                      <td className="py-3 px-3 text-right text-red-600 dark:text-red-400 font-bold tabular-nums whitespace-nowrap">
                        {formatRupiah(Number(lap.pengeluaranAcc ?? lap.pengeluaran) || 0)}
                      </td>
                      <td className="py-3 px-3 text-right font-black tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        {formatRupiah(Number(lap.setoran) || 0)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                        {shiftLogs.length > 0 ? (
                          <div className="space-y-1">
                            {shiftLogs.map((sh) => (
                              <div key={sh.id} className="flex items-center justify-end gap-1.5 text-[11px]">
                                <span className="text-slate-500 dark:text-slate-400 font-semibold">
                                  {sh.kasirNama}:
                                </span>
                                <span className="font-extrabold text-emerald-700 dark:text-emerald-400">
                                  {formatRupiah(Number(sh.cashFisikAkhir) || 0)}
                                </span>
                              </div>
                            ))}
                            {shiftLogs.length > 1 && (
                              <div className="pt-0.5 border-t border-slate-200 dark:border-slate-700 text-[10px] font-black text-slate-700 dark:text-slate-200">
                                Total: {formatRupiah(Number(lap.cashLaci) || 0)}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="font-bold text-slate-700 dark:text-slate-200 block">
                              {formatRupiah(Number(lap.cashLaci) || 0)}
                            </span>
                            <span className="text-[10px] text-slate-400 block">
                              {lap.kasirNama || '-'}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap font-bold tabular-nums text-slate-700 dark:text-slate-300">
                        {lap.crewPulangCount || lap.crewHadir?.length || 1} org
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          <a
                            href={`https://wa.me/${formatWaPhone(resolvedOwnerPhone)}?text=${encodeURIComponent(
                              buildLaporanTutupWa({ ...lap, cabang: lapBranchName })
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[10px] inline-flex items-center gap-1 shadow-xs"
                            title="Kirim WA ke Owner"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>WA</span>
                          </a>

                          <button
                            type="button"
                            onClick={() =>
                              onOpenPrintModal?.('closingReceipt', {
                                laporan: { ...lap, cabang: lapBranchName },
                              })
                            }
                            className="px-2 py-1 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-lg font-bold text-[10px] inline-flex items-center gap-1 shadow-xs cursor-pointer"
                            title="Cetak PDF Laporan"
                          >
                            <Printer className="w-3 h-3" />
                            <span>PDF</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );})}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL: KONFIRMASI RESET STATUS CABANG (OWNER / ADMIN DC PUSAT) */}
      {resetTargetBranch && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4 border border-slate-200 dark:border-slate-800 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-black text-slate-800 dark:text-slate-100 text-base">
                Reset Status {resetTargetBranch}?
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Status operasional cabang <strong>{resetTargetBranch}</strong> akan dikembalikan ke <strong>Belum Buka</strong> sehingga kasir dapat membuka toko kembali hari ini.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t dark:border-slate-800">
              <button
                type="button"
                onClick={() => setResetTargetBranch(null)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleResetBranchStatus(resetTargetBranch)}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                Ya, Reset Status
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: BUKA TOKO */}
      {showBukaModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4 border border-slate-200 dark:border-slate-800 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
              <Unlock className="w-5 h-5" />
              <h3 className="font-black text-slate-800 dark:text-slate-100 text-base">
                Buka Toko {currentBranchName}
              </h3>
            </div>

            {bukaError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{bukaError}</span>
              </div>
            )}

            <form onSubmit={handleBukaToko} className="space-y-4 text-xs">
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Penanggung jawab <strong>{currentUser.nama}</strong> ({currentUser.jabatan}) akan membuka operasional cabang <strong>{currentBranchName}</strong> hari ini.
              </p>

              <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl text-[11px] text-blue-900 dark:text-blue-200 leading-relaxed">
                <strong>Info Modal Kas Laci:</strong> Pengisian <strong>Modal Kas Awal Laci</strong> dilakukan saat kasir klik tombol <strong>Buka Shift Kasir</strong> setelah toko dibuka.
              </div>

              <div className="flex gap-2 justify-end pt-2 border-t dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowBukaModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs cursor-pointer transition flex items-center gap-1.5"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>Buka Toko Sekarang</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: TUTUP TOKO */}
      {showTutupModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto border-2 border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between border-b dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
                <Lock className="w-5 h-5" />
                <h3 className="font-black text-slate-800 dark:text-slate-100 text-base">
                  Tutup Toko & Closing {currentBranchName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTutupModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {validationError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl text-red-800 dark:text-red-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                <span>{validationError}</span>
              </div>
            )}

            <form onSubmit={handleTutupToko} className="space-y-4 text-xs">
              <div className="bg-slate-50 dark:bg-slate-800/70 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="font-bold text-slate-700 dark:text-slate-200 text-[11px] pb-1 border-b dark:border-slate-700 flex justify-between">
                  <span>Perhitungan Otomatis Closing:</span>
                  <span className="text-slate-500 dark:text-slate-400 font-semibold tabular-nums">{activeShiftDate}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Total Omzet Penjualan:</span>
                  <span className="font-black tabular-nums text-orange-600 dark:text-orange-400">
                    {formatRupiah(totalOmzetToday)} ({totalTrxCount} transaksi)
                  </span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Pengeluaran Disetujui (ACC):</span>
                  <span className="font-black tabular-nums text-red-600 dark:text-red-400">
                    - {formatRupiah(totalPengeluaranAcc)} ({branchApprovedExpenses.length} nota)
                  </span>
                </div>
                <div className="flex justify-between text-slate-700 dark:text-slate-200 border-t dark:border-slate-700 pt-2 font-bold">
                  <span>Setoran Akhir Otomatis:</span>
                  <span className="font-black tabular-nums text-emerald-600 dark:text-emerald-400 text-sm">
                    {formatRupiah(setoranAkhirOtomatis)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500 dark:text-slate-400 text-[11px] gap-2">
                  <span>Crew Pulang ({crewPulangCount} orang):</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200 text-right">
                    {crewPulangNames.join(', ')}
                  </span>
                </div>
              </div>

              {/* Pemberitahuan Kas Laci Otomatis dari Input Tutup Shift Kasir */}
              <div className="p-3.5 bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Kas Laci Sudah Diinput Saat Tutup Shift</span>
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200">
                    Otomatis
                  </span>
                </div>

                {shiftHistoryToday.length > 0 ? (
                  <div className="space-y-1.5">
                    {shiftHistoryToday.map((sh) => (
                      <div
                        key={sh.id}
                        className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-emerald-200/80 dark:border-emerald-800/70 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-slate-800 dark:text-slate-100">
                            Shift #{sh.shiftKe} &bull; {sh.kasirNama}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {sh.jamBuka} - {sh.jamTutup || '-'} &bull; Omzet {formatRupiah(Number(sh.totalOmzet) || 0)}
                          </div>
                        </div>
                        <div className="text-right tabular-nums">
                          <span className="text-[10px] text-slate-400 block">Kas Laci</span>
                          <span className="font-black text-emerald-700 dark:text-emerald-400 text-xs">
                            {formatRupiah(Number(sh.cashFisikAkhir) || 0)}
                          </span>
                        </div>
                      </div>
                    ))}
                    {shiftHistoryToday.length > 1 && (
                      <div className="pt-1.5 border-t border-emerald-200/70 dark:border-emerald-800/60 flex items-center justify-between text-[11px] font-black text-emerald-950 dark:text-emerald-200 tabular-nums">
                        <span>Total Kas Laci ({shiftHistoryToday.length} Kasir):</span>
                        <span>
                          {formatRupiah(
                            shiftHistoryToday.reduce((sum, sh) => sum + (Number(sh.cashFisikAkhir) || 0), 0)
                          )}
                        </span>
                      </div>
                    )}
                    <p className="text-[10px] text-emerald-800/90 dark:text-emerald-300/90">
                      Tidak perlu input kas laci ulang saat Tutup Toko — data langsung diambil dari input masing-masing kasir di atas.
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                    Belum ada data input kas laci dari Tutup Shift kasir pada tanggal {activeShiftDate} (tercatat Rp 0).
                  </p>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Tambahan Kasir
                </label>
                <input
                  type="text"
                  placeholder="Catatan penutupan operasional..."
                  value={catatanTutup}
                  onChange={(e) => setCatatanTutup(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowTutupModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-700 hover:to-orange-700 text-white font-extrabold rounded-xl shadow-xs cursor-pointer transition flex items-center gap-1.5"
                >
                  <Lock className="w-4 h-4" />
                  <span>Simpan Closing & Tutup Toko</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: BUKA SHIFT KASIR */}
      {showBukaShiftModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4 border border-slate-200 dark:border-slate-800 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b dark:border-slate-800 pb-2.5">
              <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                <Users className="w-5 h-5" />
                <h3 className="font-black text-slate-800 dark:text-slate-100 text-base">
                  Buka Shift Kasir #{nextShiftNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBukaShiftModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {bukaShiftError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl text-red-700 dark:text-red-300 text-xs font-bold flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{bukaShiftError}</span>
              </div>
            )}

            <form onSubmit={handleBukaShift} className="space-y-4 text-xs">
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Kasir <strong>{currentUser.nama}</strong> ({currentUser.jabatan}) akan membuka <strong>Shift #{nextShiftNumber}</strong> di cabang <strong>{currentBranchName}</strong>. Masukkan modal kas laci untuk shift ini.
              </p>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Modal Kas Awal Laci Shift (Rp) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={modalAwalShift}
                  onChange={(e) => setModalAwalShift(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:bg-white dark:focus:bg-slate-800 text-sm font-bold tabular-nums text-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="flex gap-2 justify-end pt-2 border-t dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowBukaShiftModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs cursor-pointer transition flex items-center gap-1.5"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>Mulai Shift #{nextShiftNumber}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: TUTUP SHIFT KASIR (GANTI KASIR TANPA TUTUP TOKO) */}
      {showTutupShiftModal && activeShift && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto border-2 border-amber-200 dark:border-amber-800">
            <div className="flex items-center justify-between border-b dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                <Clock className="w-5 h-5" />
                <h3 className="font-black text-slate-800 dark:text-slate-100 text-base">
                  Tutup Shift Kasir #{activeShift.shiftKe} — {activeShift.kasirNama}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTutupShiftModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {tutupShiftError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl text-red-800 dark:text-red-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{tutupShiftError}</span>
              </div>
            )}

            <form onSubmit={handleTutupShift} className="space-y-4 text-xs">
              <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl text-blue-900 dark:text-blue-200 text-[11px]">
                <strong>Catatan Pergantian Kasir:</strong> Menutup shift ini TIDAK menutup toko. Toko tetap berstatus <strong>BUKA</strong> agar kasir berikutnya dapat langsung membuka shift baru.
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/70 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Modal Awal Shift:</span>
                  <span className="font-bold tabular-nums">{formatRupiah(modalAwalShiftAktif)}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Omzet Shift #{activeShift.shiftKe} ({activeShiftTrx.length} transaksi):</span>
                  <span className="font-black tabular-nums text-orange-600 dark:text-orange-400">
                    {formatRupiah(shiftOmzet)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Penjualan Tunai (Cash) / QRIS:</span>
                  <span className="font-bold tabular-nums">
                    {formatRupiah(shiftCashTrx)} / {formatRupiah(shiftQrisTrx)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Pengeluaran Shift ACC:</span>
                  <span className="font-bold tabular-nums text-red-600 dark:text-red-400">
                    - {formatRupiah(shiftPengeluaranAcc)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-800 dark:text-slate-100 border-t dark:border-slate-700 pt-2 font-black">
                  <span>Estimasi Kas Tunai Laci Shift:</span>
                  <span className="text-emerald-600 dark:text-emerald-400 text-sm tabular-nums">
                    {formatRupiah(expectedCashShift)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Uang Tunai Fisik Laci Saat Serah Terima (Rp) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={cashFisikShift}
                  onChange={(e) => setCashFisikShift(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl font-black tabular-nums text-sm text-slate-800 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Serah Terima Shift
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Uang laci diserahkan ke kasir shift 2..."
                  value={catatanTutupShift}
                  onChange={(e) => setCatatanTutupShift(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowTutupShiftModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white font-extrabold rounded-xl shadow-xs cursor-pointer transition flex items-center gap-1.5"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>Tutup Shift #{activeShift.shiftKe} Sekarang</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POST-SHIFT MODAL: REKAP SERAH TERIMA SHIFT KASIR */}
      {submittedShift && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 border-2 border-amber-400 max-h-[92dvh] overflow-y-auto">
            <div className="text-center space-y-1">
              <div className="w-12 h-12 bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle className="w-7 h-7" />
              </div>
              <h3 className="font-black text-lg text-slate-800 dark:text-slate-100">
                Shift #{submittedShift.shiftKe} Berhasil Ditutup!
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Toko <strong>{submittedShift.cabang}</strong> tetap berstatus <strong>BUKA</strong>. Silakan ganti kasir (Buka Shift baru) atau klik Tutup Toko di akhir jam operasional.
              </p>
            </div>

            <div className="font-mono text-[11px] bg-slate-900 dark:bg-slate-950 text-emerald-400 p-3.5 rounded-xl whitespace-pre-wrap leading-relaxed tabular-nums">
              {buildShiftSummaryWa(submittedShift)}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyShiftText}
                className="py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isShiftCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                <span>{isShiftCopied ? 'Tersalin!' : 'Salin Rekap Shift'}</span>
              </button>
              <a
                href={`https://wa.me/${formatWaPhone(resolvedOwnerPhone)}?text=${encodeURIComponent(buildShiftSummaryWa(submittedShift))}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Kirim WA Owner</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <button
              type="button"
              onClick={() => setSubmittedShift(null)}
              className="w-full py-2.5 bg-slate-900 dark:bg-orange-600 hover:bg-black dark:hover:bg-orange-700 text-white font-black rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Selesai</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* POST-CLOSING MODAL: KIRIM WA & BAGIKAN FORMAT PDF */}
      {showWaModal && submittedLaporan && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5 border-4 border-emerald-500 animate-in fade-in zoom-in duration-200 max-h-[92dvh] overflow-y-auto">
            <div className="text-center space-y-1">
              <div className="w-14 h-14 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-2">
                <CheckCircle className="w-8 h-8" />
              </div>
              <h3 className="font-black text-xl text-slate-800 dark:text-slate-100">
                Toko Berhasil Ditutup!
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Laporan closing cabang <strong>{submittedLaporan.cabang}</strong> telah berhasil disimpan ke sistem.
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
              <div className="font-mono text-[11px] bg-slate-900 dark:bg-slate-950 text-emerald-400 p-3 rounded-xl whitespace-pre-wrap leading-relaxed tabular-nums">
                {currentWaText}
              </div>
            </div>

            <div className="space-y-2.5">
              <a
                href={currentWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 text-white font-black rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 transition cursor-pointer"
              >
                <MessageCircle className="w-5 h-5" />
                <span>Kirim Laporan Tutup Toko WA ke Owner</span>
                <ExternalLink className="w-4 h-4 ml-0.5" />
              </a>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onOpenPrintModal?.('closingReceipt', {
                      laporan: submittedLaporan,
                    })
                  }
                  className="py-2.5 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Bagikan Format PDF</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyWaText}
                  className="py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  {isCopied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600" />
                      <span className="text-emerald-700 dark:text-emerald-400 font-bold">Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Salin Format WA</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => {
                  setShowWaModal(false);
                  setSubmittedLaporan(null);
                }}
                className="text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
              >
                Selesai & Tutup Jendela
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
