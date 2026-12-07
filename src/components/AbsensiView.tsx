import React, { useState, useEffect } from 'react';
import {
  Clock,
  CheckCircle,
  Calendar,
  UserCheck,
  Printer,
  Search,
  Check,
  UserMinus,
  HeartPulse,
  X,
  Shield,
  User,
  Coffee,
  Plus,
  Trash2,
  Edit3,
  AlertCircle,
  AlertTriangle,
  Settings,
  FileSpreadsheet,
  Building2,
  DollarSign,
  Share2,
  Copy,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Save,
  Eye,
  Store,
} from 'lucide-react';
import { Karyawan, Absensi, DataCabang, PengaturanOff, GajiKaryawanSetting, SlipGajiData, AppSettings, AllTokoState, ActiveTab } from '../types';
import { getTodayStr, getNowTimeStr, getNowShortTime, formatRupiah, STORAGE_KEYS, loadFromStorage, saveToStorage } from '../utils/storage';
import { getBranchName, getBranchId, getStoreBranchNames, isSameBranch, getTokoStateForBranch, getEffectiveTokoStatus, getActiveShiftForBranch, isPusatBranch } from '../utils/branchHelper';
import { compareHHmm, getEffectiveAbsensiStatus, isClockInLate, normalizeHHmm, shouldEnforceBranchOperationalGate } from '../utils/operationalHelper';
import { BottomSheetPicker, BottomSheetPickerTrigger } from './BottomSheetPicker';
import { firestoreSavePengaturanGaji, firestoreSavePengaturanGajiBatch } from '../services/firestoreSync';

interface AbsensiViewProps {
  currentUser: Karyawan;
  absensiList: Absensi[];
  karyawanList?: Karyawan[];
  onAddAbsensi: (absen: Absensi) => void;
  onDeleteAbsensi?: (absenId: string) => void;
  onAbsenPulang: (absenId: string, jamPulang: string, durasi: string) => void;
  onOpenPrintModal: (type: any, data?: any) => void;
  dataCabangList?: DataCabang[];
  pengaturanOffList?: PengaturanOff[];
  onSavePengaturanOff?: (poff: PengaturanOff) => void;
  gajiSettings?: Record<string, GajiKaryawanSetting>;
  onSaveGajiSettings?: (settingsList: GajiKaryawanSetting[]) => void | Promise<void>;
  tokoState?: AllTokoState;
  onNavigateToTab?: (tab: ActiveTab) => void;
  appSettings?: AppSettings;
}

export const AbsensiView: React.FC<AbsensiViewProps> = ({
  currentUser,
  absensiList,
  karyawanList = [],
  onAddAbsensi,
  onDeleteAbsensi,
  onAbsenPulang,
  onOpenPrintModal,
  dataCabangList = [],
  pengaturanOffList = [],
  onSavePengaturanOff,
  gajiSettings: propGajiSettings,
  onSaveGajiSettings,
  tokoState,
  onNavigateToTab,
  appSettings,
}) => {
  const roleNorm = (currentUser.jabatan || '').trim().toLowerCase();
  const isOwner = roleNorm === 'owner';
  const isAdminDcPusat = roleNorm === 'admin dc pusat' || roleNorm === 'admin';
  const currentBranchName =
    getBranchName(
      currentUser.cabang_id || currentUser.branchId || currentUser.cabang,
      dataCabangList
    ) || currentUser.cabang || '';
  const isDcPusatOrOwner = isOwner || isAdminDcPusat;

  const userBranchObj = dataCabangList.find(
    (b) =>
      b.nama === currentBranchName ||
      b.id === currentUser.cabang_id ||
      b.branchId === currentUser.branchId ||
      b.id === currentUser.cabang ||
      b.branchId === currentUser.cabang
  );
  const myBranchKeys = new Set(
    [
      currentUser.cabang,
      currentUser.cabang_id,
      currentUser.branchId,
      currentBranchName,
      userBranchObj?.id,
      userBranchObj?.branchId,
      userBranchObj?.nama,
    ]
      .filter(Boolean)
      .map((v) => String(v).trim().toUpperCase())
  );
  const isMyOwnBranch = (rawCabang?: string, rawCabangId?: string) => {
    const resolved = getBranchName(rawCabangId || rawCabang, dataCabangList) || rawCabang || '';
    const candidates = [rawCabang, rawCabangId, resolved]
      .filter(Boolean)
      .map((v) => String(v).trim().toUpperCase());
    return candidates.some((c) => myBranchKeys.has(c));
  };

  const brandName = (appSettings?.namaUsaha || 'TELAGA WARNA').trim() || 'TELAGA WARNA';
  const [today, setToday] = useState<string>(() => getTodayStr());
  const [nowClock, setNowClock] = useState<string>(() => getNowShortTime());

  const liveCurrentUser = karyawanList.find((k) => k.id === currentUser.id) || currentUser;
  const targetJamMasuk = normalizeHHmm(liveCurrentUser.jamMasukJadwal, '08:00');
  const targetJamPulang = normalizeHHmm(liveCurrentUser.jamPulangJadwal, '17:00');
  const isOwnerEmployee = (k: Karyawan) => (k.jabatan || '').trim().toUpperCase() === 'OWNER';
  const nonOwnerKaryawanList = karyawanList.filter((k) => !isOwnerEmployee(k));

  const activeBranches = getStoreBranchNames(dataCabangList);

  // In-app notice & WhatsApp preview modals (replace alert() & window.open())
  const [absensiNotice, setAbsensiNotice] = useState<{ title: string; message: string } | null>(null);
  const [waShareModal, setWaShareModal] = useState<{
    nama: string;
    phone: string;
    message: string;
    url: string;
    copied: boolean;
  } | null>(null);

  // DC / Store Filter States
  const [filterCabang, setFilterCabang] = useState<string>(
    isDcPusatOrOwner ? 'Semua' : (currentBranchName || currentUser.cabang)
  );
  const [filterTanggal, setFilterTanggal] = useState<string>(today);
  const [filterStatus, setFilterStatus] = useState<string>('Semua');
  const [searchNama, setSearchNama] = useState<string>('');

  // Sub-tabs navigation: 'presensi' (harian), 'jadwalOff' (dinamis per cabang), 'laporanBulanan' (1 bulan full + gaji)
  const [activeSubTab, setActiveSubTab] = useState<'presensi' | 'jadwalOff' | 'laporanBulanan'>('presensi');

  // Modal Setting "Maks. OFF/Hari" per Cabang (disimpan ke pengaturan_off)
  const [settingOffBranch, setSettingOffBranch] = useState<DataCabang | null>(null);
  const [inputSenin, setInputSenin] = useState<number>(1);
  const [inputSelasa, setInputSelasa] = useState<number>(1);
  const [inputRabu, setInputRabu] = useState<number>(1);
  const [inputKamis, setInputKamis] = useState<number>(1);
  const [inputJumat, setInputJumat] = useState<number>(1);
  const [inputSabtu, setInputSabtu] = useState<number>(0);
  const [inputMinggu, setInputMinggu] = useState<number>(0);
  const [settingOffSuccess, setSettingOffSuccess] = useState<string | null>(null);

  // States untuk Laporan Absensi Bulanan (1 Bulan Full)
  const [laporanBulan, setLaporanBulan] = useState<string>(today.substring(0, 7)); // 'YYYY-MM'
  const [laporanCabangFilter, setLaporanCabangFilter] = useState<string>(
    isDcPusatOrOwner ? 'Semua' : (currentBranchName || currentUser.cabang)
  );
  const [laporanSearchNama, setLaporanSearchNama] = useState<string>('');

  // Search bar input for searching branch name (pengganti tombol atas)
  const [searchCabangInput, setSearchCabangInput] = useState<string>('');

  // Compact Jadwal OFF States
  const [jadwalOffCabang, setJadwalOffCabang] = useState<string>(() => {
    if (!isDcPusatOrOwner) return currentBranchName || currentUser.cabang;
    const firstStore = dataCabangList.find((b) => !b.isPusat && (b.nama || '').trim().toUpperCase() !== 'DC PUSAT');
    return firstStore?.nama || dataCabangList[0]?.nama || '';
  });
  const [showPickerJadwalOffCabang, setShowPickerJadwalOffCabang] = useState<boolean>(false);
  const [jadwalOffWeekOffset, setJadwalOffWeekOffset] = useState<number>(0);

  // Inline 1-row quota draft for selected branch
  const [inlineQuotaDraft, setInlineQuotaDraft] = useState<{
    senin: number;
    selasa: number;
    rabu: number;
    kamis: number;
    jumat: number;
    sabtu: number;
    minggu: number;
  }>({ senin: 1, selasa: 1, rabu: 1, kamis: 1, jumat: 1, sabtu: 0, minggu: 0 });
  const [inlineQuotaSavedMsg, setInlineQuotaSavedMsg] = useState<string | null>(null);

  // Calendar Popup Modal for "Atur Tanggal OFF" (triggered when clicking employee name)
  const [calendarOffEmp, setCalendarOffEmp] = useState<Karyawan | null>(null);
  const [calendarMonthStr, setCalendarMonthStr] = useState<string>(today.substring(0, 7));
  const [calendarSelectedDates, setCalendarSelectedDates] = useState<string[]>([]);
  const [calendarInitialDates, setCalendarInitialDates] = useState<string[]>([]);
  const [calendarNote, setCalendarNote] = useState<string>('');
  const [calendarError, setCalendarError] = useState<string | null>(null);

  // BottomSheetPicker Open States (Menggantikan semua dropdown select bawaan)
  const [showPickerTab1Cabang, setShowPickerTab1Cabang] = useState<boolean>(false);
  const [showPickerTab1Status, setShowPickerTab1Status] = useState<boolean>(false);
  const [showPickerTab3Cabang, setShowPickerTab3Cabang] = useState<boolean>(false);
  const [showPickerScheduleCabang, setShowPickerScheduleCabang] = useState<boolean>(false);
  const [showPickerScheduleKaryawan, setShowPickerScheduleKaryawan] = useState<boolean>(false);
  const [showPickerGajiCabang, setShowPickerGajiCabang] = useState<boolean>(false);

  // Pengaturan Gaji Karyawan oleh Owner
  const [gajiSettings, setGajiSettings] = useState<Record<string, GajiKaryawanSetting>>(() =>
    propGajiSettings || loadFromStorage<Record<string, GajiKaryawanSetting>>(STORAGE_KEYS.PENGATURAN_GAJI, {})
  );

  useEffect(() => {
    if (propGajiSettings && Object.keys(propGajiSettings).length > 0) {
      setGajiSettings(propGajiSettings);
    }
  }, [propGajiSettings]);
  const [editingGajiEmp, setEditingGajiEmp] = useState<Karyawan | null>(null);
  const [editGajiPokok, setEditGajiPokok] = useState<number>(100000);
  const [editUangMakan, setEditUangMakan] = useState<number>(20000);
  const [editDendaTelat, setEditDendaTelat] = useState<number>(10000);
  const [editBonus, setEditBonus] = useState<number>(0);
  const [gajiSaveSuccess, setGajiSaveSuccess] = useState<string | null>(null);

  const getEmpGajiSetting = (empId: string): GajiKaryawanSetting => {
    return (
      gajiSettings[empId] || {
        karyawanId: empId,
        gajiPokokHarian: 100000,
        uangMakanHarian: 20000,
        dendaTelat: 10000,
        bonus: 0,
        keterangan: '',
      }
    );
  };

  const handleOpenEditGaji = (emp: Karyawan) => {
    const cur = getEmpGajiSetting(emp.id);
    setEditGajiPokok(cur.gajiPokokHarian);
    setEditUangMakan(cur.uangMakanHarian);
    setEditDendaTelat(cur.dendaTelat);
    setEditBonus(cur.bonus || 0);
    setGajiSaveSuccess(null);
    setEditingGajiEmp(emp);
  };

  const handleSaveGajiSetting = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGajiEmp) return;

    const updatedSetting: GajiKaryawanSetting = {
      karyawanId: editingGajiEmp.id,
      gajiPokokHarian: Number(editGajiPokok) || 0,
      uangMakanHarian: Number(editUangMakan) || 0,
      dendaTelat: Number(editDendaTelat) || 0,
      bonus: Number(editBonus) || 0,
      updatedAt: new Date().toISOString(),
    };

    const nextSettings = {
      ...gajiSettings,
      [editingGajiEmp.id]: updatedSetting,
    };

    setGajiSettings(nextSettings);
    saveToStorage(STORAGE_KEYS.PENGATURAN_GAJI, nextSettings);
    if (onSaveGajiSettings) {
      void Promise.resolve(onSaveGajiSettings([updatedSetting])).catch(() => {});
    } else {
      void firestoreSavePengaturanGaji(updatedSetting).catch(() => {});
    }

    setGajiSaveSuccess(`Pengaturan gaji untuk ${editingGajiEmp.nama} berhasil disimpan!`);
    setTimeout(() => {
      setEditingGajiEmp(null);
      setGajiSaveSuccess(null);
    }, 1000);
  };

  // Modal Edit Gaji Semua Karyawan Per Cabang (Filter dari data_cabang)
  const [showGajiCabangModal, setShowGajiCabangModal] = useState<boolean>(false);
  const [selectedCabangForGaji, setSelectedCabangForGaji] = useState<string>('');
  const [cabangGajiPokok, setCabangGajiPokok] = useState<number>(100000);
  const [cabangUangMakan, setCabangUangMakan] = useState<number>(20000);
  const [cabangDendaTelat, setCabangDendaTelat] = useState<number>(10000);
  const [cabangBonus, setCabangBonus] = useState<number>(0);
  const [cabangGajiSuccess, setCabangGajiSuccess] = useState<string | null>(null);

  const handleOpenEditGajiCabang = () => {
    const initialBranch =
      (laporanCabangFilter !== 'Semua' ? laporanCabangFilter : dataCabangList[0]?.nama) ||
      'DC PUSAT';
    setSelectedCabangForGaji(initialBranch);

    const branchEmployees = nonOwnerKaryawanList.filter((k) =>
      isSameBranch(k.cabang_id || k.branchId || k.cabang, initialBranch, dataCabangList)
    );

    const firstSetting = branchEmployees[0] ? getEmpGajiSetting(branchEmployees[0].id) : null;
    if (firstSetting) {
      setCabangGajiPokok(firstSetting.gajiPokokHarian);
      setCabangUangMakan(firstSetting.uangMakanHarian);
      setCabangDendaTelat(firstSetting.dendaTelat);
      setCabangBonus(firstSetting.bonus || 0);
    } else {
      setCabangGajiPokok(100000);
      setCabangUangMakan(20000);
      setCabangDendaTelat(10000);
      setCabangBonus(0);
    }

    setCabangGajiSuccess(null);
    setShowGajiCabangModal(true);
  };

  const handleSelectCabangChange = (cabangNama: string) => {
    setSelectedCabangForGaji(cabangNama);
    const branchEmployees = nonOwnerKaryawanList.filter((k) =>
      isSameBranch(k.cabang_id || k.branchId || k.cabang, cabangNama, dataCabangList)
    );

    const firstSetting = branchEmployees[0] ? getEmpGajiSetting(branchEmployees[0].id) : null;
    if (firstSetting) {
      setCabangGajiPokok(firstSetting.gajiPokokHarian);
      setCabangUangMakan(firstSetting.uangMakanHarian);
      setCabangDendaTelat(firstSetting.dendaTelat);
      setCabangBonus(firstSetting.bonus || 0);
    }
  };

  const handleSaveGajiCabang = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCabangForGaji) return;

    const branchEmployees = nonOwnerKaryawanList.filter((k) =>
      isSameBranch(k.cabang_id || k.branchId || k.cabang, selectedCabangForGaji, dataCabangList)
    );

    if (branchEmployees.length === 0) {
      setAbsensiNotice({
        title: 'Tidak Ada Karyawan',
        message: `Tidak ada karyawan yang terdaftar di Cabang ${selectedCabangForGaji}. Silakan daftarkan karyawan terlebih dahulu di menu Data Karyawan.`,
      });
      return;
    }

    const nextSettings = { ...gajiSettings };
    const nowIso = new Date().toISOString();

    branchEmployees.forEach((emp) => {
      nextSettings[emp.id] = {
        karyawanId: emp.id,
        gajiPokokHarian: Number(cabangGajiPokok) || 0,
        uangMakanHarian: Number(cabangUangMakan) || 0,
        dendaTelat: Number(cabangDendaTelat) || 0,
        bonus: Number(cabangBonus) || 0,
        updatedAt: nowIso,
      };
    });

    setGajiSettings(nextSettings);
    saveToStorage(STORAGE_KEYS.PENGATURAN_GAJI, nextSettings);
    const branchSettingsList = branchEmployees.map((emp) => nextSettings[emp.id]);
    if (onSaveGajiSettings) {
      void Promise.resolve(onSaveGajiSettings(branchSettingsList)).catch(() => {});
    } else {
      void firestoreSavePengaturanGajiBatch(branchSettingsList).catch(() => {});
    }

    setCabangGajiSuccess(`Berhasil menerapkan tarif gaji baru untuk seluruh ${branchEmployees.length} karyawan di Cabang ${selectedCabangForGaji}!`);
    setTimeout(() => {
      setShowGajiCabangModal(false);
      setCabangGajiSuccess(null);
    }, 1200);
  };

  const handleShareSlipWhatsApp = (emp: Karyawan, slipData: SlipGajiData) => {
    const rawHp = emp.hp || '';
    if (!rawHp.trim()) {
      setAbsensiNotice({
        title: 'Nomor HP Belum Terdaftar',
        message: `Nomor WhatsApp/HP untuk ${emp.nama} belum terdaftar di Data Karyawan. Silakan lengkapi nomor HP terlebih dahulu di menu Data Karyawan.`,
      });
      return;
    }

    let phone = rawHp.replace(/\D/g, '');
    if (phone.startsWith('0')) {
      phone = '62' + phone.slice(1);
    } else if (!phone.startsWith('62')) {
      phone = '62' + phone;
    }

    const text = `*SLIP GAJI & REKAPITULASI KEHADIRAN*
*${brandName.toUpperCase()}*
----------------------------------------
*Nama Karyawan:* ${slipData.nama}
*NIK:* ${slipData.nik || '-'}
*Jabatan:* ${slipData.jabatan}
*Penempatan Cabang:* ${slipData.cabang}
*Periode:* ${slipData.bulanNama}
----------------------------------------
*1. REKAP KEHADIRAN:*
• Total Hadir Kerja: ${slipData.hadirCount} Hari
• Hadir Tepat Waktu: ${slipData.tepatWaktuCount} Hari
• Keterlambatan: ${slipData.telatCount} Kali
${slipData.tidakPulangCount ? `• Tidak Absen Pulang: ${slipData.tidakPulangCount} Hari\n` : ''}• Jadwal OFF Shift: ${slipData.offCount} Hari
• Izin: ${slipData.izinCount} Hari
• Sakit: ${slipData.sakitCount} Hari

*2. RINCIAN PENGHASILAN:*
+ Gaji Pokok Harian: ${formatRupiah(slipData.totalGajiPokok)} (${slipData.hadirCount} hari x ${formatRupiah(slipData.gajiPokokHarian)})
+ Uang Makan & Transport: ${formatRupiah(slipData.totalUangMakan)} (${slipData.hadirCount} hari x ${formatRupiah(slipData.uangMakanHarian)})
${slipData.bonus > 0 ? `+ Bonus / Insentif: ${formatRupiah(slipData.bonus)}\n` : ''}- Denda Keterlambatan: ${formatRupiah(slipData.potonganTelat)} (${slipData.telatCount}x telat x ${formatRupiah(slipData.dendaTelat)})
${slipData.potonganLain > 0 ? `- Potongan Lainnya: ${formatRupiah(slipData.potonganLain)}\n` : ''}----------------------------------------
*TOTAL GAJI BERSIH (TAKE HOME PAY):*
*${formatRupiah(slipData.totalGajiBersih)}*
----------------------------------------
_Catatan: Dokumen rincian slip gaji resmi diterbitkan oleh Manajemen Pusat ${brandName}._`;

    const waUrl = `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`;
    setWaShareModal({
      nama: emp.nama,
      phone,
      message: text,
      url: waUrl,
      copied: false,
    });
  };

  const handlePrintSlipGaji = (slipData: SlipGajiData) => {
    onOpenPrintModal('slipGaji', slipData);
  };

  // Simulation time toggle for Owner monitoring & schedule preview
  const [useSimulationTime, setUseSimulationTime] = useState<boolean>(true);
  const [simulatedTime, setSimulatedTime] = useState<string>('07:55:00');
  const [ownerSimCabangFilter, setOwnerSimCabangFilter] = useState<string>('Semua');

  // Modal State for Self Izin / Sakit / Off / Libur
  const [showIzinModal, setShowIzinModal] = useState<boolean>(false);
  const [selectedJenis, setSelectedJenis] = useState<'Izin' | 'Sakit' | 'Off' | 'Libur'>('Izin');
  const [selectedTanggal, setSelectedTanggal] = useState<string>(today);
  const [alasanIzinSakit, setAlasanIzinSakit] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  // Modal State for Replacing Today's Attendance (replaces confirm() browser)
  const [showReplaceConfirmModal, setShowReplaceConfirmModal] = useState<boolean>(false);
  const [pendingAbsenData, setPendingAbsenData] = useState<Absensi | null>(null);

  // Modal State for Owner / Admin DC Pusat Scheduling Off / Libur
  const [showScheduleModal, setShowScheduleModal] = useState<boolean>(false);
  const [scheduleKaryawanId, setScheduleKaryawanId] = useState<string>('');
  const [scheduleJenis, setScheduleJenis] = useState<'Off' | 'Libur'>('Off');
  const [scheduleTanggal, setScheduleTanggal] = useState<string>(today);
  const [scheduleKeterangan, setScheduleKeterangan] = useState<string>('');
  const [scheduleFilterCabang, setScheduleFilterCabang] = useState<string>('Semua');
  const [scheduleModalError, setScheduleModalError] = useState<string | null>(null);
  const [scheduleModalSuccess, setScheduleModalSuccess] = useState<string | null>(null);

  // Modal State for Deleting / Canceling Attendance (replaces confirm() browser)
  const [deletingAbsenTarget, setDeletingAbsenTarget] = useState<Absensi | null>(null);

  // Auto-update clock & date rollover (reset tombol ke Absen Masuk otomatis saat berganti hari)
  useEffect(() => {
    const timer = window.setInterval(() => {
      const nextDate = getTodayStr();
      setToday((prev) => {
        if (prev !== nextDate) {
          setFilterTanggal((curr) => (curr === prev ? nextDate : curr));
          setSelectedTanggal((curr) => (curr === prev ? nextDate : curr));
          setScheduleTanggal((curr) => (curr === prev ? nextDate : curr));
        }
        return nextDate;
      });
      setNowClock(getNowShortTime());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Check today's record for logged-in user (supports both karyawanId & karyawan_id, prefers work/Off records)
  const myTodayMatches = absensiList.filter(
    (a) =>
      (a.karyawanId === currentUser.id || a.karyawan_id === currentUser.id) &&
      a.tanggal === today
  );
  const myTodayAbsen =
    myTodayMatches.find((a) => a.status === 'Tepat Waktu' || a.status === 'Terlambat') ||
    myTodayMatches.find((a) => a.status === 'Off') ||
    myTodayMatches[0];

  const lastUnclosedPastAbsen = absensiList
    .filter(
      (a) =>
        (a.karyawanId === currentUser.id || a.karyawan_id === currentUser.id) &&
        getEffectiveAbsensiStatus(a, today) === 'Tidak Absen Pulang'
    )
    .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''))[0];

  const isActingAtPusat = isPusatBranch(currentBranchName || currentUser.cabang, dataCabangList);
  const myBranchTokoState = !isActingAtPusat
    ? getTokoStateForBranch(tokoState, currentBranchName || currentUser.cabang, dataCabangList)
    : undefined;
  const effectiveMyStoreStatus = getEffectiveTokoStatus(myBranchTokoState, today);
  const activeBranchShift = getActiveShiftForBranch(myBranchTokoState, today);
  const myOpenShift =
    activeBranchShift && activeBranchShift.kasirId === currentUser.id ? activeBranchShift : null;
  const isClockedInWorkToday = Boolean(
    myTodayAbsen && (myTodayAbsen.status === 'Tepat Waktu' || myTodayAbsen.status === 'Terlambat')
  );
  const isClockedOutWorkToday = Boolean(
    isClockedInWorkToday && myTodayAbsen?.jamPulang && myTodayAbsen.jamPulang !== '-'
  );
  const enforceOperationalOrder = shouldEnforceBranchOperationalGate(currentUser, dataCabangList);
  const canManageBukaTutup = !['kitchen', 'crew store', 'driver'].includes(roleNorm);
  const mustOpenStoreBeforeAbsen = enforceOperationalOrder && effectiveMyStoreStatus !== 'Buka';
  const isBeforeJamPulang = compareHHmm(nowClock, targetJamPulang) < 0;

  // Calculate duration between HH:mm:ss and HH:mm:ss safely without NaN
  const calculateDuration = (start: string, end: string): string => {
    try {
      if (!start || !end || start === '-' || end === '-') return '-';
      const [sh, sm, ss = 0] = start.split(':').map(Number);
      const [eh, em, es = 0] = end.split(':').map(Number);
      if (
        !Number.isFinite(sh) ||
        !Number.isFinite(sm) ||
        !Number.isFinite(eh) ||
        !Number.isFinite(em)
      ) {
        return '-';
      }
      const startSec = sh * 3600 + sm * 60 + (Number.isFinite(ss) ? ss : 0);
      const endSec = eh * 3600 + em * 60 + (Number.isFinite(es) ? es : 0);
      const diffSec = Math.max(0, endSec - startSec);
      const hours = Math.floor(diffSec / 3600);
      const mins = Math.floor((diffSec % 3600) / 60);
      return `${hours} Jam ${mins} Menit`;
    } catch {
      return '-';
    }
  };

  // 1. Absen Masuk Mandiri (Owner tidak melakukan absen pribadi)
  const handleAbsenMasukSaya = () => {
    if (isOwner) return;
    // Proteksi: Jadwal OFF yang sudah ditentukan oleh Admin DC Pusat tidak bisa diubah karyawan
    if (myTodayAbsen && myTodayAbsen.status === 'Off' && !isDcPusatOrOwner) {
      setAbsensiNotice({
        title: 'Jadwal OFF Terkunci',
        message: 'Hari ini Anda memiliki Jadwal OFF resmi yang telah ditetapkan oleh Admin DC Pusat. Karyawan tidak dapat mengubah jadwal OFF ini.',
      });
      return;
    }

    if (mustOpenStoreBeforeAbsen) {
      setAbsensiNotice({
        title: 'Toko Belum Dibuka',
        message: canManageBukaTutup
          ? `Cabang ${currentBranchName || currentUser.cabang} belum berstatus BUKA. Silakan lakukan Buka Toko terlebih dahulu di menu Buka / Tutup Toko sebelum melakukan Absen Masuk.`
          : `Cabang ${currentBranchName || currentUser.cabang} belum berstatus BUKA. Harap tunggu Cashier atau Kepala Toko membuka operasional toko terlebih dahulu sebelum melakukan Absen Masuk.`,
      });
      return;
    }

    const jamMasuk = getNowTimeStr();
    // Rule: Telat jika melewati targetJamMasuk karyawan
    const isLate = isClockInLate(jamMasuk, targetJamMasuk);
    const status: Absensi['status'] = isLate ? 'Terlambat' : 'Tepat Waktu';
    const resolvedBranchName = currentBranchName || currentUser.cabang;
    const resolvedBranchId =
      getBranchId(resolvedBranchName, dataCabangList) ||
      currentUser.branchId ||
      currentUser.cabang_id ||
      resolvedBranchName;

    const newAbsen: Absensi = {
      id: myTodayAbsen?.id || 'abs-' + Date.now(),
      tanggal: today,
      cabang: resolvedBranchName,
      cabang_id: resolvedBranchId,
      karyawanId: currentUser.id,
      karyawan_id: currentUser.id,
      nama: currentUser.nama,
      nik: currentUser.nik || '',
      jabatan: currentUser.jabatan,
      kasirBertugas: currentUser.nama,
      jamMasuk,
      jamPulang: '-',
      durasi: '-',
      status,
      keterangan: isLate
        ? `Masuk melewati batas jadwal ${targetJamMasuk}`
        : `Hadir tepat waktu (jadwal ${targetJamMasuk})`,
    };

    onAddAbsensi(newAbsen);
  };

  // 2. Absen Pulang Mandiri (Owner tidak melakukan absen pribadi)
  const handleAbsenPulangSaya = () => {
    if (isOwner) return;
    if (!myTodayAbsen || !isClockedInWorkToday || isClockedOutWorkToday) return;
    if (myOpenShift) {
      setAbsensiNotice({
        title: 'Shift Kasir Masih Aktif',
        message: `Shift #${myOpenShift.shiftKe} atas nama ${myOpenShift.kasirNama} masih berstatus BUKA. Harap lakukan Tutup Shift Kasir terlebih dahulu di menu Buka / Tutup Toko sebelum klik Absen Pulang.`,
      });
      return;
    }
    if (isBeforeJamPulang) {
      setAbsensiNotice({
        title: 'Belum Waktunya Absen Pulang',
        message: `Jadwal absen pulang Anda adalah pukul ${targetJamPulang} WIB (waktu saat ini ${nowClock} WIB). Tombol Absen Pulang baru dapat diklik mulai pukul ${targetJamPulang} WIB.`,
      });
      return;
    }
    const jamPulang = getNowTimeStr();
    const durasi = calculateDuration(myTodayAbsen.jamMasuk, jamPulang);
    onAbsenPulang(myTodayAbsen.id, jamPulang, durasi);
  };

  // 3. Izin / Sakit / Off / Libur Mandiri
  const handleSubmitIzinSakitSaya = (e: React.FormEvent) => {
    e.preventDefault();
    if (isOwner) return;
    setFormError(null);

    // Proteksi: Cek apakah tanggal yang dipilih sudah memiliki Jadwal OFF yang ditentukan oleh DC Pusat/Owner
    const existingOffOnDate = absensiList.find(
      (a) =>
        (a.karyawanId === currentUser.id || a.karyawan_id === currentUser.id) &&
        a.tanggal === selectedTanggal &&
        a.status === 'Off'
    );

    if (existingOffOnDate && !isDcPusatOrOwner) {
      setFormError(
        `Tanggal ${selectedTanggal} telah ditetapkan sebagai Jadwal OFF oleh Admin DC Pusat. Karyawan tidak dapat mengubah atau mengganti jadwal OFF ini kecuali Admin DC Pusat.`
      );
      return;
    }

    // Jika hari ini statusnya Off dan bukan Admin DC Pusat, tidak boleh diubah
    if (myTodayAbsen && myTodayAbsen.status === 'Off' && !isDcPusatOrOwner && selectedTanggal === today) {
      setFormError('Jadwal OFF hari ini telah ditetapkan oleh Admin DC Pusat dan tidak dapat diubah oleh karyawan.');
      return;
    }

    // Keterangan opsional untuk Off / Libur tapi wajib untuk Izin / Sakit
    if (!alasanIzinSakit.trim() && (selectedJenis === 'Izin' || selectedJenis === 'Sakit')) {
      setFormError(`Harap masukkan keterangan/alasan ${selectedJenis}!`);
      return;
    }

    const defaultKeterangan =
      selectedJenis === 'Off'
        ? 'Jadwal Libur Shift Kerja'
        : selectedJenis === 'Libur'
        ? 'Hari Libur Toko / Nasional'
        : `${selectedJenis}: ${alasanIzinSakit.trim()}`;

    const resolvedBranchName = currentBranchName || currentUser.cabang;
    const resolvedBranchId =
      getBranchId(resolvedBranchName, dataCabangList) ||
      currentUser.branchId ||
      currentUser.cabang_id ||
      resolvedBranchName;

    const existingOnSelectedDate = absensiList.find(
      (a) =>
        (a.karyawanId === currentUser.id || a.karyawan_id === currentUser.id) &&
        a.tanggal === selectedTanggal
    );

    const newAbsen: Absensi = {
      id: existingOnSelectedDate?.id || ('abs-' + Date.now() + '-' + currentUser.id.slice(-4)),
      tanggal: selectedTanggal,
      cabang: resolvedBranchName,
      cabang_id: resolvedBranchId,
      karyawanId: currentUser.id,
      karyawan_id: currentUser.id,
      nama: currentUser.nama,
      nik: currentUser.nik || '',
      jabatan: currentUser.jabatan,
      kasirBertugas: currentUser.nama,
      jamMasuk: '-',
      jamPulang: '-',
      durasi: '-',
      status: selectedJenis,
      keterangan: alasanIzinSakit.trim() ? `${selectedJenis}: ${alasanIzinSakit.trim()}` : defaultKeterangan,
    };

    if (myTodayAbsen && selectedTanggal === today) {
      setPendingAbsenData(newAbsen);
      setShowReplaceConfirmModal(true);
      return;
    }

    onAddAbsensi(newAbsen);
    setShowIzinModal(false);
  };

  const handleConfirmReplaceAbsen = () => {
    if (pendingAbsenData) {
      if (myTodayAbsen?.status === 'Off' && !isDcPusatOrOwner) {
        setAbsensiNotice({
          title: 'Jadwal OFF Terkunci',
          message: 'Jadwal OFF resmi dari Admin DC Pusat tidak dapat diubah oleh karyawan.',
        });
        setShowReplaceConfirmModal(false);
        setPendingAbsenData(null);
        return;
      }
      onAddAbsensi(pendingAbsenData);
      setPendingAbsenData(null);
    }
    setShowReplaceConfirmModal(false);
    setShowIzinModal(false);
  };

  // Helper konversi tanggal YYYY-MM-DD ke nama hari dalam pengaturan_off
  const getHariFromDate = (dateStr: string): 'senin' | 'selasa' | 'rabu' | 'kamis' | 'jumat' | 'sabtu' | 'minggu' => {
    try {
      const d = new Date(dateStr + 'T00:00:00');
      const dayNum = d.getDay();
      const map: Record<number, 'senin' | 'selasa' | 'rabu' | 'kamis' | 'jumat' | 'sabtu' | 'minggu'> = {
        0: 'minggu',
        1: 'senin',
        2: 'selasa',
        3: 'rabu',
        4: 'kamis',
        5: 'jumat',
        6: 'sabtu',
      };
      return map[dayNum] || 'senin';
    } catch {
      return 'senin';
    }
  };

  // Helper mendapatkan Pengaturan OFF cabang dari state pengaturanOffList (case-insensitive & branchId-safe)
  const getBranchPengaturanOff = (cabangId: string, cabangNama: string): PengaturanOff => {
    const canonicalName = getBranchName(cabangId || cabangNama, dataCabangList) || cabangNama;
    const canonicalId = getBranchId(canonicalName, dataCabangList) || cabangId;
    const found = (pengaturanOffList || []).find(
      (p) =>
        (p.cabangId && canonicalId && p.cabangId.toLowerCase() === canonicalId.toLowerCase()) ||
        (p.cabangId && cabangId && p.cabangId.toLowerCase() === cabangId.toLowerCase()) ||
        isSameBranch(p.cabangNama || p.cabangId, canonicalName, dataCabangList)
    );
    if (found) return found;
    return {
      id: 'poff-' + canonicalId,
      cabangId: canonicalId,
      cabangNama: canonicalName,
      senin: 1,
      selasa: 1,
      rabu: 1,
      kamis: 1,
      jumat: 1,
      sabtu: 0,
      minggu: 0,
    };
  };

  // Sync branch filters for non-DC/Owner accounts & prevent access to laporanBulanan
  useEffect(() => {
    if (!isDcPusatOrOwner) {
      if (activeSubTab === 'laporanBulanan') {
        setActiveSubTab('presensi');
      }
      const myBranch = currentBranchName || currentUser.cabang;
      if (myBranch) {
        if (filterCabang !== myBranch) setFilterCabang(myBranch);
        if (laporanCabangFilter !== myBranch) setLaporanCabangFilter(myBranch);
        if (jadwalOffCabang !== myBranch) setJadwalOffCabang(myBranch);
      }
      if (searchCabangInput) setSearchCabangInput('');
      return;
    }
    if (jadwalOffCabang === 'Semua' && dataCabangList.length > 0) {
      // Only keep 'Semua' if user explicitly chose it or wait - keep initial default to first store branch if none matches
      return;
    }
    if (!jadwalOffCabang && dataCabangList.length > 0) {
      const firstStore = dataCabangList.find((b) => !b.isPusat && (b.nama || '').trim().toUpperCase() !== 'DC PUSAT');
      setJadwalOffCabang(firstStore?.nama || dataCabangList[0]?.nama || 'Semua');
    }
  }, [dataCabangList, isDcPusatOrOwner, currentBranchName, currentUser.cabang, jadwalOffCabang, activeSubTab]);

  // Sync inline quota draft whenever selected branch or pengaturanOffList changes
  useEffect(() => {
    const activeBranch = isDcPusatOrOwner ? jadwalOffCabang : (currentBranchName || currentUser.cabang);
    if (!activeBranch || activeBranch === 'Semua') return;
    const branchObj = dataCabangList.find(
      (b) => b.nama === activeBranch || b.id === activeBranch || b.branchId === activeBranch
    );
    const branchKey = branchObj?.branchId || branchObj?.id || activeBranch;
    const setting = getBranchPengaturanOff(branchKey, branchObj?.nama || activeBranch);
    setInlineQuotaDraft({
      senin: setting.senin ?? 0,
      selasa: setting.selasa ?? 0,
      rabu: setting.rabu ?? 0,
      kamis: setting.kamis ?? 0,
      jumat: setting.jumat ?? 0,
      sabtu: setting.sabtu ?? 0,
      minggu: setting.minggu ?? 0,
    });
  }, [jadwalOffCabang, isDcPusatOrOwner, currentBranchName, currentUser.cabang, dataCabangList, pengaturanOffList]);

  // Helper: format Date object as local YYYY-MM-DD
  const toLocalYmd = (d: Date): string => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  // Helper: compute Monday..Sunday dates for today + jadwalOffWeekOffset
  const getWeekDaysMonToSun = (baseYmd: string, weekOffset: number) => {
    const base = new Date(baseYmd + 'T00:00:00');
    const diffToMon = (base.getDay() + 6) % 7;
    const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() - diffToMon + weekOffset * 7);
    const dayMeta: Array<{
      key: 'senin' | 'selasa' | 'rabu' | 'kamis' | 'jumat' | 'sabtu' | 'minggu';
      label: string;
      shortLabel: string;
    }> = [
      { key: 'senin', label: 'Senin', shortLabel: 'Sen' },
      { key: 'selasa', label: 'Selasa', shortLabel: 'Sel' },
      { key: 'rabu', label: 'Rabu', shortLabel: 'Rab' },
      { key: 'kamis', label: 'Kamis', shortLabel: 'Kam' },
      { key: 'jumat', label: 'Jumat', shortLabel: 'Jum' },
      { key: 'sabtu', label: 'Sabtu', shortLabel: 'Sab' },
      { key: 'minggu', label: 'Minggu', shortLabel: 'Min' },
    ];
    return dayMeta.map((meta, idx) => {
      const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
      const dateStr = toLocalYmd(dt);
      return {
        ...meta,
        dateStr,
        shortDate: `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`,
      };
    });
  };

  const handleSaveInlineQuota = () => {
    if (!onSavePengaturanOff || jadwalOffCabang === 'Semua') return;
    const branchObj = dataCabangList.find(
      (b) => b.nama === jadwalOffCabang || b.id === jadwalOffCabang || b.branchId === jadwalOffCabang
    );
    const branchKey = branchObj?.branchId || branchObj?.id || jadwalOffCabang;
    const branchName = branchObj?.nama || jadwalOffCabang;
    const updatedPo: PengaturanOff = {
      id: 'poff-' + branchKey,
      cabangId: branchKey,
      cabangNama: branchName,
      senin: Math.max(0, Number(inlineQuotaDraft.senin) || 0),
      selasa: Math.max(0, Number(inlineQuotaDraft.selasa) || 0),
      rabu: Math.max(0, Number(inlineQuotaDraft.rabu) || 0),
      kamis: Math.max(0, Number(inlineQuotaDraft.kamis) || 0),
      jumat: Math.max(0, Number(inlineQuotaDraft.jumat) || 0),
      sabtu: Math.max(0, Number(inlineQuotaDraft.sabtu) || 0),
      minggu: Math.max(0, Number(inlineQuotaDraft.minggu) || 0),
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser.nama,
    };
    onSavePengaturanOff(updatedPo);
    setInlineQuotaSavedMsg('Tersimpan');
    setTimeout(() => setInlineQuotaSavedMsg(null), 1800);
  };

  const openCalendarOffModal = (emp: Karyawan, focusDateStr?: string) => {
    if (!isDcPusatOrOwner) return;
    const existingOffDates = absensiList
      .filter((a) => (a.karyawanId === emp.id || a.karyawan_id === emp.id) && a.status === 'Off')
      .map((a) => a.tanggal)
      .sort();
    setCalendarOffEmp(emp);
    setCalendarInitialDates(existingOffDates);
    setCalendarSelectedDates(existingOffDates);
    setCalendarMonthStr((focusDateStr || today).substring(0, 7));
    setCalendarNote('');
    setCalendarError(null);
  };

  const handleToggleCalendarDate = (dateStr: string) => {
    if (!calendarOffEmp) return;
    setCalendarError(null);

    if (calendarSelectedDates.includes(dateStr)) {
      setCalendarSelectedDates((prev) => prev.filter((d) => d !== dateStr));
      return;
    }

    // Validate branch daily OFF quota before adding date
    const empBranchName =
      getBranchName(calendarOffEmp.cabang_id || calendarOffEmp.branchId || calendarOffEmp.cabang, dataCabangList) ||
      calendarOffEmp.cabang;
    const branchKey =
      getBranchId(empBranchName, dataCabangList) ||
      calendarOffEmp.branchId ||
      calendarOffEmp.cabang_id ||
      empBranchName;
    const branchSetting = getBranchPengaturanOff(branchKey, empBranchName);
    const dayKey = getHariFromDate(dateStr);
    const maxQuota = branchSetting[dayKey] ?? 0;

    if (maxQuota === 0) {
      setCalendarError(`Kuota OFF ${empBranchName} hari ${dayKey} adalah 0.`);
      return;
    }

    const otherOffCount = absensiList.filter((a) => {
      return (
        isSameBranch(a.cabang_id || a.cabang, empBranchName, dataCabangList) &&
        a.tanggal === dateStr &&
        a.status === 'Off' &&
        a.karyawanId !== calendarOffEmp.id &&
        a.karyawan_id !== calendarOffEmp.id
      );
    }).length;

    if (otherOffCount >= maxQuota) {
      setCalendarError(`Kuota OFF ${dateStr} (${dayKey}) penuh (${otherOffCount}/${maxQuota}).`);
      return;
    }

    setCalendarSelectedDates((prev) => [...prev, dateStr].sort());
  };

  const handleSaveCalendarOff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!calendarOffEmp) return;

    const toAdd = calendarSelectedDates.filter((d) => !calendarInitialDates.includes(d));
    const toRemove = calendarInitialDates.filter((d) => !calendarSelectedDates.includes(d));

    // Delete all unchecked OFF records (handles any duplicate entries safely)
    if (onDeleteAbsensi) {
      toRemove.forEach((dateStr) => {
        absensiList
          .filter(
            (a) =>
              (a.karyawanId === calendarOffEmp.id || a.karyawan_id === calendarOffEmp.id) &&
              a.tanggal === dateStr &&
              a.status === 'Off'
          )
          .forEach((rec) => onDeleteAbsensi(rec.id));
      });
    }

    // Create new OFF records
    const empBranchName =
      getBranchName(calendarOffEmp.cabang_id || calendarOffEmp.branchId || calendarOffEmp.cabang, dataCabangList) ||
      calendarOffEmp.cabang;
    const empBranchKey =
      getBranchId(empBranchName, dataCabangList) ||
      calendarOffEmp.branchId ||
      calendarOffEmp.cabang_id ||
      empBranchName;
    toAdd.forEach((dateStr, idx) => {
      const existingRecord = absensiList.find(
        (a) => (a.karyawanId === calendarOffEmp.id || a.karyawan_id === calendarOffEmp.id) && a.tanggal === dateStr
      );
      const scheduledAbsen: Absensi = {
        id: existingRecord
          ? existingRecord.id
          : `abs-${Date.now()}-${idx}-${dateStr}-${calendarOffEmp.id.slice(-4)}`,
        tanggal: dateStr,
        cabang: empBranchName,
        cabang_id: empBranchKey,
        karyawanId: calendarOffEmp.id,
        karyawan_id: calendarOffEmp.id,
        nama: calendarOffEmp.nama,
        nik: calendarOffEmp.nik || '',
        jabatan: calendarOffEmp.jabatan,
        kasirBertugas: currentUser.nama,
        jamMasuk: '-',
        jamPulang: '-',
        durasi: '-',
        status: 'Off',
        keterangan: calendarNote.trim()
          ? `Off: ${calendarNote.trim()}`
          : `Jadwal OFF (${currentUser.nama})`,
      };
      onAddAbsensi(scheduledAbsen);
    });

    setCalendarOffEmp(null);
  };

  // Buka Modal Setting Maks. OFF/Hari per Cabang
  const openSettingOffModal = (branch: DataCabang) => {
    const branchKey = branch.branchId || branch.id;
    const currentSetting = getBranchPengaturanOff(branchKey, branch.nama);
    setSettingOffBranch(branch);
    setInputSenin(currentSetting.senin);
    setInputSelasa(currentSetting.selasa);
    setInputRabu(currentSetting.rabu);
    setInputKamis(currentSetting.kamis);
    setInputJumat(currentSetting.jumat);
    setInputSabtu(currentSetting.sabtu);
    setInputMinggu(currentSetting.minggu);
    setSettingOffSuccess(null);
  };

  // Simpan Pengaturan Maks. OFF/Hari ke tabel pengaturan_off
  const handleSaveSettingOff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingOffBranch || !onSavePengaturanOff) return;
    const branchKey = settingOffBranch.branchId || settingOffBranch.id;
    const updatedPo: PengaturanOff = {
      id: 'poff-' + branchKey,
      cabangId: branchKey,
      cabangNama: settingOffBranch.nama,
      senin: Math.max(0, Number(inputSenin) || 0),
      selasa: Math.max(0, Number(inputSelasa) || 0),
      rabu: Math.max(0, Number(inputRabu) || 0),
      kamis: Math.max(0, Number(inputKamis) || 0),
      jumat: Math.max(0, Number(inputJumat) || 0),
      sabtu: Math.max(0, Number(inputSabtu) || 0),
      minggu: Math.max(0, Number(inputMinggu) || 0),
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser.nama,
    };
    onSavePengaturanOff(updatedPo);
    setSettingOffSuccess(`Pengaturan Maks. OFF/Hari untuk ${settingOffBranch.nama} berhasil disimpan.`);
    setTimeout(() => {
      setSettingOffBranch(null);
      setSettingOffSuccess(null);
    }, 1200);
  };

  // 4. Owner / Admin DC Pusat Handler: Jadwalkan Off / Libur untuk Karyawan
  const handleSaveScheduleOffLibur = (e: React.FormEvent) => {
    e.preventDefault();
    setScheduleModalError(null);
    setScheduleModalSuccess(null);

    if (!scheduleKaryawanId) {
      setScheduleModalError('Harap pilih karyawan yang ingin dijadwalkan!');
      return;
    }
    if (!scheduleTanggal) {
      setScheduleModalError('Harap pilih tanggal jadwal!');
      return;
    }

    const targetKaryawan = karyawanList.find((k) => k.id === scheduleKaryawanId);
    if (!targetKaryawan) {
      setScheduleModalError('Karyawan tidak ditemukan!');
      return;
    }

    const empBranchName =
      getBranchName(targetKaryawan.cabang_id || targetKaryawan.branchId || targetKaryawan.cabang, dataCabangList) ||
      targetKaryawan.cabang;
    const branchKey =
      getBranchId(empBranchName, dataCabangList) ||
      targetKaryawan.branchId ||
      targetKaryawan.cabang_id ||
      empBranchName;

    // Validasi kuota OFF jika tipe adalah 'Off'
    if (scheduleJenis === 'Off') {
      const branchSetting = getBranchPengaturanOff(branchKey, empBranchName);
      const dayKey = getHariFromDate(scheduleTanggal);
      const maxQuota = branchSetting[dayKey] ?? 0;

      if (maxQuota === 0) {
        setScheduleModalError(
          `Cabang ${empBranchName} pada hari ${dayKey.toUpperCase()} diatur 0 (Full Team - Tidak ada OFF). Karyawan tidak dapat dijadwalkan OFF pada hari ini!`
        );
        return;
      }

      // Hitung jumlah karyawan yang sudah dijadwalkan OFF pada tanggal tersebut di cabang ini
      const currentOffCount = absensiList.filter(
        (a) =>
          isSameBranch(a.cabang_id || a.cabang, empBranchName, dataCabangList) &&
          a.tanggal === scheduleTanggal &&
          a.status === 'Off' &&
          a.karyawanId !== targetKaryawan.id &&
          a.karyawan_id !== targetKaryawan.id
      ).length;

      if (currentOffCount >= maxQuota) {
        setScheduleModalError(
          `Kuota OFF cabang ${empBranchName} pada ${scheduleTanggal} (${dayKey.toUpperCase()}) sudah penuh! Maksimal ${maxQuota} orang per hari, saat ini sudah ada ${currentOffCount} orang.`
        );
        return;
      }
    }

    const existingRecord = absensiList.find(
      (a) => (a.karyawanId === targetKaryawan.id || a.karyawan_id === targetKaryawan.id) && a.tanggal === scheduleTanggal
    );

    const defaultKeterangan =
      scheduleJenis === 'Off'
        ? `Jadwal Libur Shift Kerja (oleh ${currentUser.nama})`
        : `Jadwal Hari Libur Toko (oleh ${currentUser.nama})`;

    const scheduledAbsen: Absensi = {
      id: existingRecord ? existingRecord.id : 'abs-' + Date.now() + '-' + targetKaryawan.id.slice(-4),
      tanggal: scheduleTanggal,
      cabang: empBranchName,
      cabang_id: branchKey,
      karyawanId: targetKaryawan.id,
      karyawan_id: targetKaryawan.id,
      nama: targetKaryawan.nama,
      nik: targetKaryawan.nik || '',
      jabatan: targetKaryawan.jabatan,
      kasirBertugas: currentUser.nama,
      jamMasuk: '-',
      jamPulang: '-',
      durasi: '-',
      status: scheduleJenis,
      keterangan: scheduleKeterangan.trim() ? `${scheduleJenis}: ${scheduleKeterangan.trim()}` : defaultKeterangan,
    };

    onAddAbsensi(scheduledAbsen);
    setScheduleModalSuccess(
      `Sukses: Jadwal ${scheduleJenis} untuk ${targetKaryawan.nama} (${targetKaryawan.cabang}) pada ${scheduleTanggal} berhasil disimpan.`
    );
    setScheduleKeterangan('');
    setTimeout(() => {
      setShowScheduleModal(false);
      setScheduleModalSuccess(null);
    }, 1200);
  };

  const handleConfirmDeleteAbsen = () => {
    if (deletingAbsenTarget && onDeleteAbsensi) {
      onDeleteAbsensi(deletingAbsenTarget.id);
      setDeletingAbsenTarget(null);
    }
  };

  const effectiveFilterCabang = isDcPusatOrOwner
    ? filterCabang
    : (currentBranchName || currentUser.cabang);

  // Filtered absensi table (resolves branch ID & searchCabangInput globally)
  const filteredAbsensi = absensiList.filter((a) => {
    const aBranch = getBranchName(a.cabang_id || a.cabang, dataCabangList) || a.cabang || '';
    const matchCabang = isDcPusatOrOwner
      ? (effectiveFilterCabang === 'Semua' ||
          aBranch.trim().toUpperCase() === effectiveFilterCabang.trim().toUpperCase() ||
          (a.cabang || '').trim().toUpperCase() === effectiveFilterCabang.trim().toUpperCase())
      : isMyOwnBranch(a.cabang, a.cabang_id);
    const matchSearchCabang =
      !isDcPusatOrOwner ||
      !searchCabangInput.trim() ||
      aBranch.toLowerCase().includes(searchCabangInput.toLowerCase().trim()) ||
      (a.cabang || '').toLowerCase().includes(searchCabangInput.toLowerCase().trim());
    const matchTanggal = !filterTanggal || a.tanggal === filterTanggal;
    const effectiveStatus = getEffectiveAbsensiStatus(a, today);
    const matchStatus = filterStatus === 'Semua' || effectiveStatus === filterStatus;
    const matchNama = !searchNama || (a.nama || '').toLowerCase().includes(searchNama.toLowerCase());
    return matchCabang && matchSearchCabang && matchTanggal && matchStatus && matchNama;
  });

  // Summary counts for current filter
  const activeAbsensiSubset = absensiList.filter((a) => {
    const aBranch = getBranchName(a.cabang_id || a.cabang, dataCabangList) || a.cabang || '';
    const matchCabang = isDcPusatOrOwner
      ? (effectiveFilterCabang === 'Semua' ||
          aBranch.trim().toUpperCase() === effectiveFilterCabang.trim().toUpperCase() ||
          (a.cabang || '').trim().toUpperCase() === effectiveFilterCabang.trim().toUpperCase())
      : isMyOwnBranch(a.cabang, a.cabang_id);
    return (!filterTanggal || a.tanggal === filterTanggal) && matchCabang;
  });

  const countHadirTepat = activeAbsensiSubset.filter((a) => getEffectiveAbsensiStatus(a, today) === 'Tepat Waktu').length;
  const countHadirTelat = activeAbsensiSubset.filter((a) => getEffectiveAbsensiStatus(a, today) === 'Terlambat').length;
  const countTidakAbsenPulang = activeAbsensiSubset.filter((a) => getEffectiveAbsensiStatus(a, today) === 'Tidak Absen Pulang').length;
  const countIzin = activeAbsensiSubset.filter((a) => getEffectiveAbsensiStatus(a, today) === 'Izin').length;
  const countSakit = activeAbsensiSubset.filter((a) => getEffectiveAbsensiStatus(a, today) === 'Sakit').length;
  const countOff = activeAbsensiSubset.filter((a) => getEffectiveAbsensiStatus(a, today) === 'Off').length;
  const countLibur = activeAbsensiSubset.filter((a) => getEffectiveAbsensiStatus(a, today) === 'Libur').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-orange-600" />
            <h2 className="text-xl font-black text-slate-800 dark:text-slate-100">
              Absensi Kehadiran Karyawan (Akun Mandiri)
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isOwner
              ? 'Pantau kehadiran seluruh karyawan & cabang serta uji simulasi jam operasional tanpa jam masuk/pulang pribadi Owner.'
              : <>Setiap karyawan (Crew Store, Driver, Cashier, Kepala Toko, SPV, Admin) wajib absen masuk, pulang, atau mengajukan izin/sakit menggunakan <strong>akun login masing-masing</strong>.</>}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          {/* Input Pencarian Nama Cabang (Khusus Owner & Admin DC Pusat) */}
          {isDcPusatOrOwner && (
            <div className="relative min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchCabangInput}
                onChange={(e) => setSearchCabangInput(e.target.value)}
                placeholder="Cari nama cabang..."
                className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 shadow-xs"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => onOpenPrintModal('absen', filteredAbsensi)}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Rekap Absensi A4</span>
          </button>
        </div>
      </div>

      {/* 3 Sub-Tabs Navigation */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-2 pb-px overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveSubTab('presensi')}
          className={`px-4 py-2.5 font-bold text-xs rounded-t-xl transition flex items-center gap-2 border-b-2 cursor-pointer whitespace-nowrap ${
            activeSubTab === 'presensi'
              ? 'border-orange-600 text-orange-600 dark:text-orange-400 bg-orange-50/50 dark:bg-orange-950/30'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Presensi Harian & Mandiri</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('jadwalOff')}
          className={`px-4 py-2.5 font-bold text-xs rounded-t-xl transition flex items-center gap-2 border-b-2 cursor-pointer whitespace-nowrap ${
            activeSubTab === 'jadwalOff'
              ? 'border-purple-600 text-purple-600 dark:text-purple-400 bg-purple-50/50 dark:bg-purple-950/30'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Coffee className="w-4 h-4" />
          <span>Jadwal OFF Karyawan</span>
          <span className="px-1.5 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-300 text-[10px] font-black">
            Dinamis
          </span>
        </button>

        {isDcPusatOrOwner && (
          <button
            type="button"
            onClick={() => setActiveSubTab('laporanBulanan')}
            className={`px-4 py-2.5 font-bold text-xs rounded-t-xl transition flex items-center gap-2 border-b-2 cursor-pointer whitespace-nowrap ${
              activeSubTab === 'laporanBulanan'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/30'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Laporan Absensi &amp; Gaji Bulanan</span>
          </button>
        )}
      </div>

      {/* TAB 1: PRESENSI HARIAN & MANDIRI */}
      {activeSubTab === 'presensi' && (
        <div className="space-y-6">
          {/* CARD 1: MODE SIMULASI OWNER vs ABSENSI MANDIRI KARYAWAN */}
          {isOwner ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-purple-200 dark:border-purple-900/60 p-6 shadow-sm space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-black bg-purple-100 dark:bg-purple-950/60 text-purple-900 dark:text-purple-300 px-2.5 py-0.5 rounded-full uppercase">
                      OWNER &bull; MODE SIMULASI &amp; PEMANTAUAN
                    </span>
                    <span className="text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2.5 py-0.5 rounded-full">
                      Tanpa Jam Masuk &amp; Jam Pulang
                    </span>
                  </div>
                  <h3 className="text-lg font-black text-slate-800 dark:text-slate-100 mt-1.5 flex items-center gap-2">
                    <Eye className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                    <span>Pantau &amp; Simulasi Operasional: {currentUser.nama}</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    Tanggal: <strong>{today}</strong> &bull; Jam Aktual: <strong>{nowClock} WIB</strong> &bull; Owner tidak perlu absen masuk/pulang (simulasi hanya untuk memantau seluruh cabang &amp; karyawan).
                  </p>
                </div>

                {/* Owner Simulation Time Controls */}
                <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs space-y-2 self-start lg:self-auto">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useSimulationTime}
                        onChange={(e) => setUseSimulationTime(e.target.checked)}
                        className="rounded text-purple-600"
                      />
                      <span>Aktifkan Simulasi Jam:</span>
                    </label>
                    <input
                      type="time"
                      disabled={!useSimulationTime}
                      value={simulatedTime.slice(0, 5)}
                      onChange={(e) => setSimulatedTime(`${normalizeHHmm(e.target.value, '08:00')}:00`)}
                      className="px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg font-black tabular-nums text-xs text-slate-800 dark:text-slate-100 disabled:opacity-50"
                    />
                  </div>
                  {useSimulationTime && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { label: '07:45 (Tepat)', val: '07:45:00' },
                        { label: '08:15 (Telat)', val: '08:15:00' },
                        { label: '17:00 (Pulang)', val: '17:00:00' },
                        { label: '20:00 (Tutup)', val: '20:00:00' },
                      ].map((preset) => (
                        <button
                          key={preset.val}
                          type="button"
                          onClick={() => setSimulatedTime(preset.val)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer tabular-nums ${
                            simulatedTime === preset.val
                              ? 'bg-purple-600 text-white shadow-xs'
                              : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {(() => {
                const simClock = useSimulationTime ? normalizeHHmm(simulatedTime.slice(0, 5), nowClock) : nowClock;
                const activeEmps = nonOwnerKaryawanList.filter((k) => k.status !== 'Nonaktif');
                const simBranchFilteredEmps = activeEmps.filter((k) => {
                  const empBranch = getBranchName(k.cabang_id || k.branchId || k.cabang, dataCabangList) || k.cabang || '';
                  if (ownerSimCabangFilter !== 'Semua' && !isSameBranch(empBranch, ownerSimCabangFilter, dataCabangList)) {
                    return false;
                  }
                  if (searchCabangInput.trim() && !empBranch.toLowerCase().includes(searchCabangInput.toLowerCase().trim())) {
                    return false;
                  }
                  return true;
                });

                const openBranchCount = activeBranches.filter((b) => {
                  const st = getTokoStateForBranch(tokoState, b, dataCabangList);
                  return getEffectiveTokoStatus(st, today) === 'Buka';
                }).length;

                const todayWorkAbsenMap = new Map<string, Absensi>();
                absensiList
                  .filter((a) => a.tanggal === today)
                  .forEach((a) => {
                    const key = a.karyawanId || a.karyawan_id || '';
                    if (key && !todayWorkAbsenMap.has(key)) todayWorkAbsenMap.set(key, a);
                  });

                return (
                  <div className="space-y-4">
                    {/* Branch Operational Status + Simulation */}
                    <div className="space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <h4 className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                          <Store className="w-4 h-4 text-orange-600" />
                          <span>
                            Pantau &amp; Simulasi Cabang ({openBranchCount}/{activeBranches.length} Buka) — Jam {useSimulationTime ? `${simClock} (Simulasi)` : `${simClock} (Aktual)`}
                          </span>
                        </h4>
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() => setOwnerSimCabangFilter('Semua')}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition ${
                              ownerSimCabangFilter === 'Semua'
                                ? 'bg-slate-900 dark:bg-orange-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            Semua Cabang
                          </button>
                          {activeBranches.map((b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => setOwnerSimCabangFilter(b)}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition ${
                                ownerSimCabangFilter === b
                                  ? 'bg-slate-900 dark:bg-orange-600 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {b}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                        {activeBranches
                          .filter((b) => ownerSimCabangFilter === 'Semua' || isSameBranch(b, ownerSimCabangFilter, dataCabangList))
                          .map((b) => {
                            const branchObj = dataCabangList.find((dc) => dc.nama === b);
                            const bJamBuka = normalizeHHmm(branchObj?.jamBuka, '08:00');
                            const bJamTutup = normalizeHHmm(branchObj?.jamTutup, '20:00');
                            const st = getTokoStateForBranch(tokoState, b, dataCabangList);
                            const effStatus = getEffectiveTokoStatus(st, today);
                            const activeShift = getActiveShiftForBranch(st, today);
                            const overnight = compareHHmm(bJamTutup, bJamBuka) <= 0;
                            const simCanOpen = overnight
                              ? !(compareHHmm(simClock, bJamBuka) < 0 && compareHHmm(simClock, bJamTutup) >= 0)
                              : compareHHmm(simClock, bJamBuka) >= 0;
                            const simCanClose = overnight
                              ? compareHHmm(simClock, bJamTutup) >= 0 && compareHHmm(simClock, bJamBuka) < 0
                              : compareHHmm(simClock, bJamTutup) >= 0;

                            return (
                              <div
                                key={b}
                                className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-black text-slate-800 dark:text-slate-100">{b}</span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                      effStatus === 'Buka'
                                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                        : effStatus === 'Tutup'
                                        ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                                        : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                    }`}
                                  >
                                    {effStatus}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  Jadwal: <strong>{bJamBuka} - {bJamTutup} WIB</strong> &bull;{' '}
                                  {activeShift ? `Shift #${activeShift.shiftKe} (${activeShift.kasirNama})` : 'Belum Buka Shift'}
                                </div>
                                <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10px] font-bold">
                                  <span className={`px-2 py-0.5 rounded-md ${simCanOpen ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'}`}>
                                    {simCanOpen ? `Jam ${simClock}: Boleh Buka` : `Jam ${simClock}: Belum Jam Buka`}
                                  </span>
                                  <span className={`px-2 py-0.5 rounded-md ${simCanClose ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
                                    {simCanClose ? 'Boleh Tutup' : `Tutup Mulai ${bJamTutup}`}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>

                    {/* Employee Simulation Preview Table */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h4 className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                          <UserCheck className="w-4 h-4 text-purple-600" />
                          <span>Simulasi Aturan Jam Masuk &amp; Pulang Karyawan ({simBranchFilteredEmps.length} Staf)</span>
                        </h4>
                        <span className="text-[10px] text-slate-400">
                          Hanya simulasi pemantauan — tidak menyimpan absensi Owner
                        </span>
                      </div>

                      <div className="overflow-x-auto max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-2xl">
                        <table className="w-full text-left text-xs">
                          <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300">
                            <tr>
                              <th className="py-2.5 px-3">Karyawan / Cabang</th>
                              <th className="py-2.5 px-3">Jadwal Kerja</th>
                              <th className="py-2.5 px-3">Status Aktual ({today})</th>
                              <th className="py-2.5 px-3">Simulasi Jam {simClock}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {simBranchFilteredEmps.map((emp) => {
                              const empBranch = getBranchName(emp.cabang_id || emp.branchId || emp.cabang, dataCabangList) || emp.cabang;
                              const empMasuk = normalizeHHmm(emp.jamMasukJadwal, '08:00');
                              const empPulang = normalizeHHmm(emp.jamPulangJadwal, '17:00');
                              const rec = todayWorkAbsenMap.get(emp.id);
                              const actualLabel = rec
                                ? rec.jamPulang && rec.jamPulang !== '-'
                                  ? `${rec.status} (Pulang ${rec.jamPulang})`
                                  : rec.jamMasuk && rec.jamMasuk !== '-'
                                  ? `${rec.status} (${rec.jamMasuk})`
                                  : rec.status
                                : 'Belum Absen';
                              const simLate = isClockInLate(simClock, empMasuk);
                              const simCanLeave = compareHHmm(simClock, empPulang) >= 0;

                              return (
                                <tr key={emp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                  <td className="py-2 px-3">
                                    <div className="font-bold text-slate-800 dark:text-slate-100">{emp.nama}</div>
                                    <div className="text-[10px] text-slate-400">
                                      {emp.jabatan} &bull; {empBranch}
                                    </div>
                                  </td>
                                  <td className="py-2 px-3 font-bold tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                                    {empMasuk} - {empPulang}
                                  </td>
                                  <td className="py-2 px-3 whitespace-nowrap">
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                        !rec
                                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                          : rec.status === 'Tepat Waktu'
                                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                          : rec.status === 'Terlambat'
                                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                          : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                                      }`}
                                    >
                                      {actualLabel}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 whitespace-nowrap">
                                    <div className="flex flex-wrap gap-1 text-[10px] font-bold">
                                      <span
                                        className={`px-2 py-0.5 rounded-md ${
                                          simLate
                                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                            : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                        }`}
                                      >
                                        Masuk: {simLate ? 'Terlambat' : 'Tepat Waktu'}
                                      </span>
                                      <span
                                        className={`px-2 py-0.5 rounded-md ${
                                          simCanLeave
                                            ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                        }`}
                                      >
                                        {simCanLeave ? 'Boleh Pulang' : 'Belum Waktunya Pulang'}
                                      </span>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-orange-200 dark:border-orange-900/60 p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-black bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 px-2.5 py-0.5 rounded-full uppercase">
                {currentBranchName || currentUser.cabang}
              </span>
              <span className="text-[10px] font-black bg-purple-100 dark:bg-purple-950/60 text-purple-900 dark:text-purple-300 px-2.5 py-0.5 rounded-full uppercase">
                {currentUser.jabatan}
              </span>
              {currentUser.nik && (
                <span className="text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-full">
                  NIK: {currentUser.nik}
                </span>
              )}
            </div>
            <h3 className="text-lg font-black text-slate-800 dark:text-slate-100 mt-1.5">
              Absensi Mandiri: {currentUser.nama}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Tanggal Hari Ini: <strong>{today}</strong> • Jadwal Kerja Anda: <strong>{targetJamMasuk} - {targetJamPulang} WIB</strong>
            </p>
          </div>
        </div>

        {/* If user is recorded as Izin, Sakit, Off, or Libur today */}
        {myTodayAbsen && ['Izin', 'Sakit', 'Off', 'Libur'].includes(myTodayAbsen.status) ? (
          <div
            className={`p-5 rounded-2xl border-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
              myTodayAbsen.status === 'Izin'
                ? 'bg-blue-50/80 border-blue-300 text-blue-900'
                : myTodayAbsen.status === 'Sakit'
                ? 'bg-rose-50/80 border-rose-300 text-rose-900'
                : myTodayAbsen.status === 'Off'
                ? 'bg-purple-50/80 border-purple-300 text-purple-900'
                : 'bg-indigo-50/80 border-indigo-300 text-indigo-900'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black ${
                  myTodayAbsen.status === 'Izin'
                    ? 'bg-blue-200 text-blue-800'
                    : myTodayAbsen.status === 'Sakit'
                    ? 'bg-rose-200 text-rose-800'
                    : myTodayAbsen.status === 'Off'
                    ? 'bg-purple-200 text-purple-800'
                    : 'bg-indigo-200 text-indigo-800'
                }`}
              >
                {myTodayAbsen.status === 'Izin' ? (
                  <UserMinus className="w-6 h-6" />
                ) : myTodayAbsen.status === 'Sakit' ? (
                  <HeartPulse className="w-6 h-6" />
                ) : myTodayAbsen.status === 'Off' ? (
                  <Coffee className="w-6 h-6" />
                ) : (
                  <Calendar className="w-6 h-6" />
                )}
              </div>
              <div>
                <div className="font-black text-base flex items-center gap-2">
                  <span>Hari Ini Anda Tercatat: {myTodayAbsen.status}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/80 shadow-xs">
                    Tidak Wajib Absen Jam Kerja
                  </span>
                </div>
                <div className="text-xs opacity-85 mt-0.5 font-medium">
                  Keterangan: {myTodayAbsen.keterangan || '-'}
                </div>
              </div>
            </div>
            {myTodayAbsen.status === 'Off' && !isDcPusatOrOwner ? (
              <div className="px-3.5 py-2 bg-purple-100 text-purple-950 border border-purple-300 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 shadow-2xs">
                <Shield className="w-4 h-4 text-purple-700" />
                <span>Jadwal OFF Terkunci (Ditetapkan Admin DC Pusat)</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSelectedJenis(myTodayAbsen.status as any);
                  setSelectedTanggal(today);
                  setAlasanIzinSakit(myTodayAbsen.keterangan?.replace(/^(Izin|Sakit|Off|Libur):\s*/, '') || '');
                  setShowIzinModal(true);
                }}
                className="px-4 py-2 bg-white text-xs font-bold rounded-xl border border-slate-300 shadow-xs hover:bg-slate-50 transition cursor-pointer"
              >
                Ubah Status {myTodayAbsen.status}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {!isActingAtPusat && (
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-lg font-bold border ${
                    effectiveMyStoreStatus === 'Buka'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                  }`}>
                    1. Toko: {effectiveMyStoreStatus}
                  </span>
                  <span className={`px-2.5 py-1 rounded-lg font-bold border ${
                    isClockedInWorkToday && !isClockedOutWorkToday
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : isClockedOutWorkToday
                      ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                      : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                  }`}>
                    2. Absen: {isClockedOutWorkToday ? 'Sudah Pulang' : isClockedInWorkToday ? 'Aktif Masuk' : 'Belum Absen'}
                  </span>
                  <span className={`px-2.5 py-1 rounded-lg font-bold border ${
                    activeBranchShift
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                  }`}>
                    3. Shift Kasir: {activeBranchShift ? `Shift #${activeBranchShift.shiftKe} (${activeBranchShift.kasirNama})` : 'Belum Buka Shift'}
                  </span>
                </div>
                {onNavigateToTab && canManageBukaTutup && (
                  <button
                    type="button"
                    onClick={() => onNavigateToTab('bukaTutup')}
                    className="px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shrink-0 cursor-pointer transition"
                  >
                    Buka Toko &amp; Shift Kasir
                  </button>
                )}
              </div>
            )}

            {!myTodayAbsen && lastUnclosedPastAbsen && (
              <div className="p-3.5 rounded-2xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800 flex items-start gap-2.5 text-xs text-orange-900 dark:text-orange-200">
                <AlertTriangle className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="block">Hari Sebelumnya ({lastUnclosedPastAbsen.tanggal}): Tidak Absen Pulang</strong>
                  <span className="text-[11px]">
                    Anda tidak melakukan Absen Pulang pada tanggal tersebut sehingga tercatat status <strong>Tidak Absen Pulang</strong> di laporan. Pergantian hari otomatis mereset tombol ke <strong>Absen Masuk</strong> hari ini.
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Absen Masuk Box */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-200 text-xs flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                    Absen Masuk
                  </span>
                  {myTodayAbsen && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        myTodayAbsen.status === 'Tepat Waktu'
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                          : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                      }`}
                    >
                      {myTodayAbsen.status}
                    </span>
                  )}
                </div>

                {myTodayAbsen ? (
                  <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                    <div className="text-slate-500 dark:text-slate-400 text-[11px]">Tercatat Jam Masuk:</div>
                    <div className="text-xl font-black text-slate-800 dark:text-slate-100 tabular-nums">
                      {myTodayAbsen.jamMasuk}
                    </div>
                    <div className="text-[11px] text-slate-400 dark:text-slate-400">
                      {myTodayAbsen.keterangan}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      disabled={mustOpenStoreBeforeAbsen}
                      onClick={handleAbsenMasukSaya}
                      className={`w-full py-3 font-black rounded-xl text-xs flex items-center justify-center gap-2 transition ${
                        mustOpenStoreBeforeAbsen
                          ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed shadow-none'
                          : 'bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-700 hover:to-red-700 text-white shadow-md shadow-orange-500/20 cursor-pointer active:scale-95'
                      }`}
                    >
                      <Check className="w-4 h-4 stroke-[3]" />
                      <span>
                        {mustOpenStoreBeforeAbsen
                          ? canManageBukaTutup
                            ? 'BUKA TOKO DULU SEBELUM ABSEN'
                            : 'MENUNGGU TOKO BUKA'
                          : 'KLIK ABSEN MASUK SEKARANG'}
                      </span>
                    </button>

                    {mustOpenStoreBeforeAbsen && (
                      <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 space-y-2">
                        <p className="leading-snug font-medium">
                          {canManageBukaTutup
                            ? `Toko ${currentBranchName || currentUser.cabang} belum berstatus BUKA. Buka toko terlebih dahulu sebelum melakukan Absen Masuk.`
                            : `Toko ${currentBranchName || currentUser.cabang} belum berstatus BUKA. Menunggu Cashier / Kepala Toko membuka toko terlebih dahulu.`}
                        </p>
                        {canManageBukaTutup && onNavigateToTab && (
                          <button
                            type="button"
                            onClick={() => onNavigateToTab('bukaTutup')}
                            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-[11px] cursor-pointer transition"
                          >
                            Ke Menu Buka / Tutup Toko
                          </button>
                        )}
                      </div>
                    )}

                    <div className="text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedJenis('Izin');
                          setSelectedTanggal(today);
                          setAlasanIzinSakit('');
                          setShowIzinModal(true);
                        }}
                        className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 hover:underline flex items-center justify-center gap-1 mx-auto cursor-pointer"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        <span>Tidak Masuk Hari Ini? Ajukan Izin / Sakit / Off / Libur</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Absen Pulang Box */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-200 text-xs flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    Absen Pulang
                  </span>
                  {myTodayAbsen?.jamPulang && myTodayAbsen.jamPulang !== '-' && (
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 text-[10px] font-bold border border-blue-300 dark:border-blue-800">
                      Selesai Kerja
                    </span>
                  )}
                </div>

                {myTodayAbsen?.jamPulang && myTodayAbsen.jamPulang !== '-' ? (
                  <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                    <div className="text-slate-500 dark:text-slate-400 text-[11px]">Jam Pulang &amp; Durasi:</div>
                    <div className="text-xl font-black text-slate-800 dark:text-slate-100 tabular-nums">
                      {myTodayAbsen.jamPulang}
                    </div>
                    <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                      Total Waktu Kerja: {myTodayAbsen.durasi || '-'}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={!isClockedInWorkToday || Boolean(myOpenShift) || isBeforeJamPulang}
                      onClick={handleAbsenPulangSaya}
                      className="w-full py-3 bg-slate-800 dark:bg-slate-700 hover:bg-black dark:hover:bg-slate-600 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-500 text-white font-black rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed transition shadow-xs tabular-nums"
                    >
                      <Clock className="w-4 h-4" />
                      <span>
                        {myOpenShift
                          ? 'TUTUP SHIFT DULU SEBELUM PULANG'
                          : isClockedInWorkToday && isBeforeJamPulang
                          ? `BELUM WAKTUNYA PULANG (${targetJamPulang})`
                          : 'KLIK ABSEN PULANG'}
                      </span>
                    </button>
                    {myOpenShift ? (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold leading-snug">
                        Shift #{myOpenShift.shiftKe} masih BUKA. Tutup shift kasir terlebih dahulu sebelum absen pulang.
                      </p>
                    ) : isClockedInWorkToday && isBeforeJamPulang ? (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold leading-snug tabular-nums">
                        Belum waktunya pulang. Tombol Absen Pulang aktif mulai pukul {targetJamPulang} WIB (saat ini {nowClock} WIB).
                      </p>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
          )}

      {/* QUICK SUMMARY COUNTERS */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl text-center space-y-0.5">
          <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-center gap-1">
            <CheckCircle className="w-3.5 h-3.5" />
            <span>Tepat Waktu</span>
          </div>
          <div className="text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">{countHadirTepat}</div>
        </div>

        <div className="p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl text-center space-y-0.5">
          <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center justify-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            <span>Terlambat</span>
          </div>
          <div className="text-xl font-black text-amber-700 dark:text-amber-400 tabular-nums">{countHadirTelat}</div>
        </div>

        <div className="p-3.5 bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800 rounded-2xl text-center space-y-0.5">
          <div className="text-[11px] font-bold text-orange-800 dark:text-orange-300 flex items-center justify-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Tdk Pulang</span>
          </div>
          <div className="text-xl font-black text-orange-700 dark:text-orange-400 tabular-nums">{countTidakAbsenPulang}</div>
        </div>

        <div className="p-3.5 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-2xl text-center space-y-0.5">
          <div className="text-[11px] font-bold text-blue-800 dark:text-blue-300 flex items-center justify-center gap-1">
            <UserMinus className="w-3.5 h-3.5" />
            <span>Izin</span>
          </div>
          <div className="text-xl font-black text-blue-700 dark:text-blue-400 tabular-nums">{countIzin}</div>
        </div>

        <div className="p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-2xl text-center space-y-0.5">
          <div className="text-[11px] font-bold text-rose-800 dark:text-rose-300 flex items-center justify-center gap-1">
            <HeartPulse className="w-3.5 h-3.5" />
            <span>Sakit</span>
          </div>
          <div className="text-xl font-black text-rose-700 dark:text-rose-400 tabular-nums">{countSakit}</div>
        </div>

        <div className="p-3.5 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 rounded-2xl text-center space-y-0.5">
          <div className="text-[11px] font-bold text-purple-800 dark:text-purple-300 flex items-center justify-center gap-1">
            <Coffee className="w-3.5 h-3.5" />
            <span>Off (Shift)</span>
          </div>
          <div className="text-xl font-black text-purple-700 dark:text-purple-400 tabular-nums">{countOff}</div>
        </div>

        <div className="p-3.5 bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-2xl text-center space-y-0.5">
          <div className="text-[11px] font-bold text-indigo-800 dark:text-indigo-300 flex items-center justify-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            <span>Libur</span>
          </div>
          <div className="text-xl font-black text-indigo-700 dark:text-indigo-400 tabular-nums">{countLibur}</div>
        </div>
      </div>

      {/* REKAP TABEL ABSENSI */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm flex items-center gap-2">
              <Calendar className="w-4 h-4 text-orange-600" />
              <span>Tabel Rekap Kehadiran, Izin &amp; Sakit</span>
            </h3>
            <p className="text-[11px] text-slate-400">
              Audit kedisiplinan jam masuk kerja &amp; rekap permohonan izin/sakit karyawan
            </p>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2 text-xs w-full sm:w-auto">
            {/* Search by Name */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari nama karyawan..."
                value={searchNama}
                onChange={(e) => setSearchNama(e.target.value)}
                className="pl-8 pr-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-lg text-xs font-semibold w-40"
              />
            </div>

            {/* Cabang Filter via BottomSheetPicker (Khusus Owner & Admin DC Pusat) */}
            {isDcPusatOrOwner && (
              <div className="w-auto">
                <BottomSheetPickerTrigger
                  valueTitle={filterCabang === 'Semua' ? 'Semua Cabang' : filterCabang}
                  onClick={() => setShowPickerTab1Cabang(true)}
                  size="sm"
                  icon={<Building2 size={14} />}
                  className="w-auto min-w-[130px]"
                />
                <BottomSheetPicker
                  isOpen={showPickerTab1Cabang}
                  onClose={() => setShowPickerTab1Cabang(false)}
                  title="Pilih Cabang (Tabel Rekap)"
                  selectedId={filterCabang}
                  onSelect={(opt) => setFilterCabang(String(opt.id))}
                  options={[
                    { id: 'Semua', title: 'Semua Cabang', subtitle: 'Tampilkan seluruh cabang', badge: 'Semua' },
                    { id: 'DC PUSAT', title: 'DC PUSAT', subtitle: 'Pusat Distribusi' },
                    ...activeBranches.map((cName) => ({
                      id: cName,
                      title: cName,
                      subtitle: 'Cabang Toko Resmi',
                    })),
                  ]}
                />
              </div>
            )}

            {/* Status Filter via BottomSheetPicker */}
            <div className="w-auto">
              <BottomSheetPickerTrigger
                valueTitle={filterStatus === 'Semua' ? 'Semua Status' : filterStatus}
                onClick={() => setShowPickerTab1Status(true)}
                size="sm"
                icon={<Check size={14} />}
                className="w-auto min-w-[130px]"
              />
              <BottomSheetPicker
                isOpen={showPickerTab1Status}
                onClose={() => setShowPickerTab1Status(false)}
                title="Pilih Status Kehadiran"
                selectedId={filterStatus}
                onSelect={(opt) => setFilterStatus(String(opt.id))}
                options={[
                  { id: 'Semua', title: 'Semua Status', subtitle: 'Tampilkan seluruh status' },
                  { id: 'Tepat Waktu', title: 'Tepat Waktu', subtitle: 'Hadir sesuai jadwal masuk', badge: 'Hadir' },
                  { id: 'Terlambat', title: 'Terlambat', subtitle: 'Hadir melewati batas jadwal masuk', badge: 'Telat' },
                  { id: 'Tidak Absen Pulang', title: 'Tidak Absen Pulang', subtitle: 'Tidak klik absen pulang hingga hari berganti', badge: 'Lupa Pulang' },
                  { id: 'Izin', title: 'Izin', subtitle: 'Izin tidak masuk resmi' },
                  { id: 'Sakit', title: 'Sakit', subtitle: 'Sakit dengan keterangan' },
                  { id: 'Off', title: 'Off (Libur Shift)', subtitle: 'Jadwal OFF berkala' },
                  { id: 'Libur', title: 'Libur (Toko/Nasional)', subtitle: 'Hari libur toko/nasional' },
                ]}
              />
            </div>

            {/* Date Filter */}
            <input
              type="date"
              value={filterTanggal}
              onChange={(e) => setFilterTanggal(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-lg text-xs font-semibold"
            />
          </div>
        </div>

        {filteredAbsensi.length === 0 ? (
          <div className="py-12 text-center text-slate-400 dark:text-slate-500 text-xs">
            Tidak ada rekaman absensi untuk filter ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold uppercase text-[10px]">
                  <th className="py-3 px-3">Tanggal</th>
                  <th className="py-3 px-3">Nama Karyawan</th>
                  <th className="py-3 px-3">Jabatan</th>
                  <th className="py-3 px-3">Cabang</th>
                  <th className="py-3 px-3">Jam Masuk</th>
                  <th className="py-3 px-3">Jam Pulang</th>
                  <th className="py-3 px-3">Durasi</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3">Keterangan / Alasan</th>
                  {isDcPusatOrOwner && (
                    <th className="py-3 px-3 text-right">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAbsensi.slice().reverse().map((a) => {
                  const displayJabatan =
                    a.jabatan ||
                    karyawanList.find((k) => k.id === a.karyawanId || k.nama === a.nama)?.jabatan ||
                    '-';
                  const effectiveStatus = getEffectiveAbsensiStatus(a, today);

                  return (
                    <tr key={a.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                      <td className="py-3 px-3 text-slate-700 dark:text-slate-300 font-semibold whitespace-nowrap">
                        {a.tanggal}
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-900 dark:text-slate-100">
                        {a.nama}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                          {displayJabatan}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-bold text-orange-700 dark:text-orange-400 whitespace-nowrap">
                        {getBranchName(a.cabang_id || a.cabang, dataCabangList) || a.cabang}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {a.jamMasuk}
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {a.jamPulang || '-'}
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {a.durasi || '-'}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${
                            effectiveStatus === 'Tepat Waktu'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : effectiveStatus === 'Terlambat'
                              ? 'bg-amber-100 text-amber-800 border border-amber-300'
                              : effectiveStatus === 'Tidak Absen Pulang'
                              ? 'bg-orange-100 text-orange-800 border border-orange-300'
                              : effectiveStatus === 'Izin'
                              ? 'bg-blue-100 text-blue-800 border border-blue-300'
                              : effectiveStatus === 'Sakit'
                              ? 'bg-rose-100 text-rose-800 border border-rose-300'
                              : effectiveStatus === 'Off'
                              ? 'bg-purple-100 text-purple-800 border border-purple-300'
                              : 'bg-indigo-100 text-indigo-800 border border-indigo-300'
                          }`}
                        >
                          {effectiveStatus === 'Tidak Absen Pulang' && <AlertTriangle className="w-3 h-3" />}
                          {effectiveStatus === 'Izin' && <UserMinus className="w-3 h-3" />}
                          {effectiveStatus === 'Sakit' && <HeartPulse className="w-3 h-3" />}
                          {effectiveStatus === 'Off' && <Coffee className="w-3 h-3" />}
                          {effectiveStatus === 'Libur' && <Calendar className="w-3 h-3" />}
                          <span>{effectiveStatus}</span>
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-500 text-[11px] max-w-xs">
                        {effectiveStatus === 'Tidak Absen Pulang' && !(a.keterangan || '').toLowerCase().includes('tidak absen pulang')
                          ? `${a.keterangan ? `${a.keterangan} • ` : ''}Tidak melakukan absen pulang`
                          : (a.keterangan || '-')}
                      </td>
                      {isDcPusatOrOwner && (
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {(a.status === 'Off' || a.status === 'Libur') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setScheduleKaryawanId(a.karyawanId);
                                  setScheduleJenis(a.status as 'Off' | 'Libur');
                                  setScheduleTanggal(a.tanggal);
                                  setScheduleKeterangan(
                                    a.keterangan?.replace(/^(Off|Libur):\s*/, '') || ''
                                  );
                                  setScheduleModalError(null);
                                  setScheduleModalSuccess(null);
                                  setShowScheduleModal(true);
                                }}
                                title="Ubah Jadwal Off / Libur"
                                className="p-1.5 text-slate-500 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeletingAbsenTarget(a)}
                              title="Hapus / Batalkan Catatan Absensi"
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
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
    </div>
  )}

  {/* TAB 2: JADWAL OFF KARYAWAN (COMPACT TABLE VIEW) */}
  {activeSubTab === 'jadwalOff' && (() => {
    const weekDays = getWeekDaysMonToSun(today, jadwalOffWeekOffset);
    const weekRangeLabel = `${weekDays[0].shortDate} – ${weekDays[6].shortDate}`;
    const effectiveJadwalOffCabang = isDcPusatOrOwner
      ? jadwalOffCabang
      : (currentBranchName || currentUser.cabang);

    const selectedBranchObj =
      effectiveJadwalOffCabang === 'Semua'
        ? undefined
        : dataCabangList.find(
            (b) =>
              b.nama === effectiveJadwalOffCabang ||
              b.id === effectiveJadwalOffCabang ||
              b.branchId === effectiveJadwalOffCabang
          );

    const weekDateSet = new Set(weekDays.map((d) => d.dateStr));
    const visibleEmployees = nonOwnerKaryawanList
      .filter((k) => {
        const hasWeekRecord = absensiList.some(
          (a) => (a.karyawanId === k.id || a.karyawan_id === k.id) && weekDateSet.has(a.tanggal)
        );
        if (k.status === 'Nonaktif' && !hasWeekRecord) return false;

        const empBranchName = getBranchName(k.cabang_id || k.branchId || k.cabang, dataCabangList) || k.cabang || '';
        if (!isDcPusatOrOwner) {
          return isMyOwnBranch(k.cabang, k.cabang_id || k.branchId);
        }

        const matchSearchCabang =
          !searchCabangInput.trim() ||
          empBranchName.toLowerCase().includes(searchCabangInput.toLowerCase().trim()) ||
          (k.nama || '').toLowerCase().includes(searchCabangInput.toLowerCase().trim());

        if (!matchSearchCabang) return false;
        if (effectiveJadwalOffCabang === 'Semua') return true;
        if (!selectedBranchObj) {
          return isSameBranch(k.cabang_id || k.branchId || k.cabang, effectiveJadwalOffCabang, dataCabangList);
        }

        return isSameBranch(k.cabang_id || k.branchId || k.cabang, selectedBranchObj.nama, dataCabangList);
      })
      .sort((a, b) => (a.nama || '').localeCompare(b.nama || ''));

    return (
      <div className="space-y-3">
        {/* 1. Top Toolbar: Pilih Cabang Dropdown + Week Switcher */}
        <div className="bg-white dark:bg-slate-900 px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-[200px] flex-1 sm:flex-initial">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
              Cabang:
            </span>
            <div className="min-w-[190px] flex-1 sm:w-56">
              <BottomSheetPickerTrigger
                size="sm"
                valueTitle={effectiveJadwalOffCabang === 'Semua' ? 'Semua Cabang' : effectiveJadwalOffCabang}
                onClick={() => {
                  if (isDcPusatOrOwner) setShowPickerJadwalOffCabang(true);
                }}
                disabled={!isDcPusatOrOwner}
                icon={<Building2 size={14} />}
              />
              {isDcPusatOrOwner && (
                <BottomSheetPicker
                  isOpen={showPickerJadwalOffCabang}
                  onClose={() => setShowPickerJadwalOffCabang(false)}
                  title="Pilih Cabang Jadwal OFF"
                  selectedId={jadwalOffCabang}
                  onSelect={(opt) => setJadwalOffCabang(String(opt.id))}
                  options={[
                    { id: 'Semua', title: 'Semua Cabang', subtitle: 'Tampilkan seluruh cabang dalam 1 tabel' },
                    ...dataCabangList.map((b) => ({
                      id: b.nama,
                      title: b.nama,
                      subtitle: b.isPusat ? 'Pusat Distribusi' : 'Cabang Toko',
                      badge: b.kode,
                    })),
                  ]}
                />
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Compact Week Switcher */}
            <div className="inline-flex items-center bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setJadwalOffWeekOffset((v) => v - 1)}
                className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer transition"
                title="Minggu Sebelumnya"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2.5 font-bold text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                {weekRangeLabel}
              </span>
              <button
                type="button"
                onClick={() => setJadwalOffWeekOffset((v) => v + 1)}
                className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer transition"
                title="Minggu Berikutnya"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              {jadwalOffWeekOffset !== 0 && (
                <button
                  type="button"
                  onClick={() => setJadwalOffWeekOffset(0)}
                  className="ml-0.5 px-2 py-1 rounded-lg bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-300 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                >
                  Minggu Ini
                </button>
              )}
            </div>

            {isDcPusatOrOwner && (
              <span className="text-[11px] text-slate-400 dark:text-slate-500 hidden md:inline">
                Klik nama karyawan untuk atur tanggal OFF
              </span>
            )}
          </div>
        </div>

        {/* 2. Compact 1-Row Horizontal Setting Kuota OFF (7 Columns Senin-Minggu) */}
        {effectiveJadwalOffCabang !== 'Semua' ? (
          <div className="bg-white dark:bg-slate-900 px-3.5 py-2 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <div className="min-w-[580px] flex items-center gap-3">
              <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0">
                Kuota OFF/Hari:
              </span>

              <div className="grid grid-cols-7 gap-1.5 flex-1">
                {weekDays.map((day) => (
                  <label
                    key={day.key}
                    className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {day.shortLabel}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      disabled={!isDcPusatOrOwner}
                      value={inlineQuotaDraft[day.key]}
                      onChange={(e) => {
                        const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                        setInlineQuotaDraft((prev) => ({ ...prev, [day.key]: val }));
                      }}
                      className="w-10 py-0.5 px-1 text-center text-xs font-black tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-orange-500 disabled:opacity-75"
                    />
                  </label>
                ))}
              </div>

              {isDcPusatOrOwner && (
                <div className="flex items-center gap-2 shrink-0">
                  {inlineQuotaSavedMsg && (
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                      {inlineQuotaSavedMsg}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveInlineQuota}
                    className="px-3 py-1.5 bg-slate-900 dark:bg-orange-600 hover:bg-black dark:hover:bg-orange-700 text-white text-[11px] font-bold rounded-lg flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                  >
                    <Save className="w-3 h-3" />
                    <span>Simpan</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-slate-50 dark:bg-slate-900 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
            Pilih cabang spesifik pada dropdown di atas untuk mengedit kuota OFF harian (Senin–Minggu).
          </div>
        )}

        {/* 3. Compact Table (Horizontally Scrollable on Mobile) */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full min-w-[700px] text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                <th className="py-2.5 px-3 sticky left-0 z-10 bg-slate-50 dark:bg-slate-800 min-w-[150px] border-r border-slate-200/70 dark:border-slate-700">
                  Nama Karyawan
                </th>
                <th className="py-2.5 px-2.5 whitespace-nowrap">Jabatan</th>
                {weekDays.map((day) => {
                  const isTodayCol = day.dateStr === today;
                  return (
                    <th
                      key={day.key}
                      className={`py-2 px-2 text-center whitespace-nowrap ${
                        isTodayCol ? 'bg-orange-50/70 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300' : ''
                      }`}
                    >
                      <div className="font-bold">{day.label}</div>
                      <div className="text-[10px] font-normal text-slate-400 tabular-nums">
                        {day.shortDate}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleEmployees.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 px-4 text-center text-xs text-slate-400 dark:text-slate-500">
                    Tidak ada karyawan ditemukan untuk cabang ini.
                  </td>
                </tr>
              ) : (
                visibleEmployees.map((emp) => {
                  const empBranchName = getBranchName(emp.cabang_id || emp.branchId || emp.cabang, dataCabangList) || emp.cabang;
                  return (
                    <tr
                      key={emp.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2 px-3 sticky left-0 z-10 bg-white dark:bg-slate-900 border-r border-slate-100 dark:border-slate-800">
                        {isDcPusatOrOwner ? (
                          <button
                            type="button"
                            onClick={() => openCalendarOffModal(emp)}
                            className="font-bold text-slate-800 dark:text-slate-100 hover:text-orange-600 dark:hover:text-orange-400 hover:underline text-left whitespace-nowrap cursor-pointer transition block"
                            title="Klik untuk atur tanggal OFF di kalender"
                          >
                            {emp.nama}
                          </button>
                        ) : (
                          <span className="font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap block">
                            {emp.nama}
                          </span>
                        )}
                        {effectiveJadwalOffCabang === 'Semua' && (
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 block whitespace-nowrap">
                            {empBranchName}
                          </span>
                        )}
                      </td>

                      <td className="py-2 px-2.5 text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {emp.jabatan}
                      </td>

                      {weekDays.map((day) => {
                        const rec = absensiList.find(
                          (a) =>
                            (a.karyawanId === emp.id || a.karyawan_id === emp.id) &&
                            a.tanggal === day.dateStr
                        );
                        const isTodayCol = day.dateStr === today;

                        return (
                          <td
                            key={day.key}
                            onClick={() => {
                              if (isDcPusatOrOwner) openCalendarOffModal(emp, day.dateStr);
                            }}
                            className={`py-2 px-2 text-center align-middle ${
                              isTodayCol ? 'bg-orange-50/30 dark:bg-orange-950/10' : ''
                            } ${isDcPusatOrOwner ? 'cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-800/70' : ''}`}
                          >
                            {rec?.status === 'Off' ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 text-[10px] font-bold whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-red-600 shrink-0" />
                                OFF
                              </span>
                            ) : rec && getEffectiveAbsensiStatus(rec, today) === 'Tidak Absen Pulang' ? (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 text-[10px] font-bold" title="Tidak Absen Pulang">
                                TP
                              </span>
                            ) : rec?.status === 'Tepat Waktu' || rec?.status === 'Terlambat' ? (
                              <Check
                                className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mx-auto stroke-[2.5]"
                                aria-label="Masuk"
                              />
                            ) : rec?.status === 'Libur' ? (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold">
                                Libur
                              </span>
                            ) : rec?.status === 'Izin' || rec?.status === 'Sakit' ? (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                                {rec.status}
                              </span>
                            ) : (
                              <span className="text-slate-300 dark:text-slate-600 font-bold">-</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  })()}

  {/* TAB 3: LAPORAN ABSENSI BULANAN (1 BULAN FULL & GAJI) - KHUSUS OWNER & ADMIN DC PUSAT */}
  {isDcPusatOrOwner && activeSubTab === 'laporanBulanan' && (
    <div className="space-y-6">
      {/* Header & Filter Controls */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
              <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">
                Laporan Absensi &amp; Gaji Bulanan
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Otomatis menggabungkan data Presensi Masuk (Hadir/Telat) dan <strong>Jadwal OFF</strong> untuk kalkulasi kehadiran dan estimasi gaji bersih karyawan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isOwner && (
              <button
                type="button"
                onClick={handleOpenEditGajiCabang}
                className="px-3.5 py-2 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white font-black rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-orange-500/20 transition cursor-pointer active:scale-95"
              >
                <Building2 className="w-4 h-4" />
                <span>Edit Gaji Semua Karyawan Per Cabang</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const targetMonth = laporanBulan || today.substring(0, 7);
                const monthlyAbsensiForPrint = absensiList.filter((a) => {
                  if (!a.tanggal || !a.tanggal.startsWith(targetMonth)) return false;
                  const matchBranch =
                    laporanCabangFilter === 'Semua' ||
                    isSameBranch(a.cabang_id || a.cabang, laporanCabangFilter, dataCabangList);
                  const matchName =
                    !laporanSearchNama.trim() ||
                    (a.nama || '').toLowerCase().includes(laporanSearchNama.toLowerCase().trim());
                  return matchBranch && matchName;
                });
                onOpenPrintModal('absen', monthlyAbsensiForPrint);
              }}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Rekap A4</span>
            </button>
          </div>
        </div>

        {/* Filter Row: Bulan, (Cabang khusus DC/Owner), Cari Nama */}
        <div className={`grid grid-cols-1 ${isDcPusatOrOwner ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3 pt-2 border-t border-slate-100 text-xs`}>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Pilih Bulan & Tahun:
            </label>
            <input
              type="month"
              value={laporanBulan}
              onChange={(e) => setLaporanBulan(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-800"
            />
          </div>

          {isDcPusatOrOwner && (
            <div>
              <BottomSheetPickerTrigger
                label="Filter Cabang:"
                valueTitle={
                  laporanCabangFilter === 'Semua'
                    ? `Semua Cabang (${dataCabangList.length})`
                    : laporanCabangFilter
                }
                onClick={() => setShowPickerTab3Cabang(true)}
                icon={<Building2 size={16} />}
                size="md"
              />
              <BottomSheetPicker
                isOpen={showPickerTab3Cabang}
                onClose={() => setShowPickerTab3Cabang(false)}
                title="Pilih Cabang (Laporan Bulanan)"
                selectedId={laporanCabangFilter}
                onSelect={(opt) => setLaporanCabangFilter(String(opt.id))}
                options={[
                  {
                    id: 'Semua',
                    title: `Semua Cabang (${dataCabangList.length})`,
                    subtitle: 'Tampilkan laporan seluruh cabang',
                    badge: 'Semua',
                  },
                  ...dataCabangList.map((b) => ({
                    id: b.nama,
                    title: b.nama,
                    subtitle: `${b.isPusat ? 'DC Pusat' : 'Outlet'} • ${b.alamat || 'Operasional'}`,
                    badge: b.isPusat ? 'Pusat' : 'Outlet',
                  })),
                ]}
              />
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Cari Nama Karyawan / NIK:
            </label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Ketik nama atau NIK..."
                value={laporanSearchNama}
                onChange={(e) => setLaporanSearchNama(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Matrix Grid Table */}
      {(() => {
        const [yearStr, monthStr] = (laporanBulan || today.substring(0, 7)).split('-');
        const yearNum = parseInt(yearStr, 10) || new Date().getFullYear();
        const monthNum = parseInt(monthStr, 10) || new Date().getMonth() + 1;
        const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
        const daysArray = Array.from({ length: daysInMonth }, (_, i) => i + 1);
        const effectiveLaporanCabang = isDcPusatOrOwner
          ? laporanCabangFilter
          : (currentBranchName || currentUser.cabang);

        const filteredEmployees = nonOwnerKaryawanList
          .filter((k) => {
            const empBranch = getBranchName(k.cabang_id || k.branchId || k.cabang, dataCabangList) || k.cabang || '';
            const matchCabang =
              (isDcPusatOrOwner && effectiveLaporanCabang === 'Semua') ||
              empBranch.trim().toUpperCase() === effectiveLaporanCabang.trim().toUpperCase() ||
              (k.cabang || '').trim().toUpperCase() === effectiveLaporanCabang.trim().toUpperCase();
            const matchSearchCabang =
              !isDcPusatOrOwner ||
              !searchCabangInput.trim() ||
              empBranch.toLowerCase().includes(searchCabangInput.toLowerCase().trim());
            const matchSearch =
              !laporanSearchNama ||
              (k.nama || '').toLowerCase().includes(laporanSearchNama.toLowerCase()) ||
              (k.nik && k.nik.toLowerCase().includes(laporanSearchNama.toLowerCase()));
            return matchCabang && matchSearchCabang && matchSearch;
          })
          .sort((a, b) => (a.nama || '').localeCompare(b.nama || ''));

        return (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs space-y-4 p-5">
            {/* Legend */}
            <div className="flex flex-wrap items-center gap-3 text-xs border-b pb-3">
              <span className="font-bold text-slate-600">Keterangan Status:</span>
              <span className="inline-flex items-center gap-1 text-emerald-800 font-bold">
                <span className="w-5 h-5 rounded-md bg-emerald-100 flex items-center justify-center text-[10px]">H</span>
                Hadir (Tepat Waktu)
              </span>
              <span className="inline-flex items-center gap-1 text-amber-800 font-bold">
                <span className="w-5 h-5 rounded-md bg-amber-100 flex items-center justify-center text-[10px]">T</span>
                Terlambat
              </span>
              <span className="inline-flex items-center gap-1 text-orange-800 font-bold">
                <span className="w-5 h-5 rounded-md bg-orange-100 flex items-center justify-center text-[10px]">TP</span>
                Tidak Absen Pulang
              </span>
              <span className="inline-flex items-center gap-1 text-purple-800 font-bold">
                <span className="w-5 h-5 rounded-md bg-purple-100 flex items-center justify-center text-[10px]">OFF</span>
                Jadwal OFF Shift
              </span>
              <span className="inline-flex items-center gap-1 text-blue-800 font-bold">
                <span className="w-5 h-5 rounded-md bg-blue-100 flex items-center justify-center text-[10px]">I</span>
                Izin
              </span>
              <span className="inline-flex items-center gap-1 text-rose-800 font-bold">
                <span className="w-5 h-5 rounded-md bg-rose-100 flex items-center justify-center text-[10px]">S</span>
                Sakit
              </span>
              <span className="inline-flex items-center gap-1 text-indigo-800 font-bold">
                <span className="w-5 h-5 rounded-md bg-indigo-100 flex items-center justify-center text-[10px]">L</span>
                Libur Toko
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse min-w-[900px]">
                <thead>
                  <tr className="bg-slate-100/80 text-slate-700 font-extrabold uppercase text-[10px] border-b">
                    <th className="p-2.5 text-center w-8 sticky left-0 bg-slate-100 z-10">No</th>
                    <th className="p-2.5 min-w-[160px] sticky left-8 bg-slate-100 z-10">Karyawan (NIK)</th>
                    <th className="p-2.5 min-w-[100px]">Cabang</th>
                    {daysArray.map((d) => (
                      <th key={d} className="p-1 text-center w-7 border-l border-slate-200">
                        {d}
                      </th>
                    ))}
                    <th className="p-2 text-center bg-emerald-50 text-emerald-800 border-l">Hadir</th>
                    <th className="p-2 text-center bg-amber-50 text-amber-800">Telat</th>
                    <th className="p-2 text-center bg-orange-50 text-orange-800" title="Tidak Absen Pulang">TP</th>
                    <th className="p-2 text-center bg-purple-50 text-purple-800">OFF</th>
                    <th className="p-2 text-center bg-blue-50 text-blue-800">Izin</th>
                    <th className="p-2 text-center bg-rose-50 text-rose-800">Sakit</th>
                    <th className="p-2 text-center bg-slate-50 text-slate-700">Kerja</th>
                    <th className="p-2.5 text-right min-w-[130px] bg-emerald-100 text-emerald-950 font-black">
                      Perhitungan Gaji
                    </th>
                    <th className="p-2.5 text-center min-w-[210px] bg-slate-200 text-slate-800 font-black">
                      Aksi &amp; Slip Gaji
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={daysArray.length + 12} className="p-8 text-center text-slate-400 italic">
                        Tidak ada data karyawan yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    filteredEmployees.map((emp, idx) => {
                      let hadirCount = 0;
                      let telatCount = 0;
                      let tidakPulangCount = 0;
                      let offCount = 0;
                      let izinCount = 0;
                      let sakitCount = 0;
                      let liburCount = 0;

                      return (
                        <tr key={emp.id} className="hover:bg-slate-50/70 transition">
                          <td className="p-2 text-center font-bold text-slate-400 sticky left-0 bg-white">
                            {idx + 1}
                          </td>
                          <td className="p-2 sticky left-8 bg-white font-bold text-slate-800 min-w-[160px]">
                            <div className="truncate">{emp.nama}</div>
                            <div className="text-[10px] text-slate-500 font-mono">
                              {emp.nik ? `NIK: ${emp.nik}` : emp.jabatan}
                            </div>
                          </td>
                          <td className="p-2 text-slate-600 font-semibold truncate max-w-[110px]">
                            {getBranchName(emp.cabang_id || emp.branchId || emp.cabang, dataCabangList) || emp.cabang}
                          </td>

                          {/* Daily Attendance Columns (1 .. daysInMonth) */}
                          {daysArray.map((dayNum) => {
                            const dateFormatted = `${yearNum}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                            const record = absensiList.find(
                              (a) =>
                                (a.karyawanId === emp.id || a.karyawan_id === emp.id) &&
                                a.tanggal === dateFormatted
                            );

                            let cellContent = <span className="text-slate-300">-</span>;
                            if (record) {
                              const effStatus = getEffectiveAbsensiStatus(record, today);
                              if (effStatus === 'Tidak Absen Pulang') {
                                hadirCount++;
                                tidakPulangCount++;
                                if (record.status === 'Terlambat') {
                                  telatCount++;
                                }
                                cellContent = (
                                  <span className="w-5 h-5 rounded bg-orange-100 text-orange-800 font-black text-[9px] flex items-center justify-center mx-auto" title="Tidak Absen Pulang">
                                    TP
                                  </span>
                                );
                              } else if (effStatus === 'Tepat Waktu') {
                                hadirCount++;
                                cellContent = (
                                  <span className="w-5 h-5 rounded bg-emerald-100 text-emerald-800 font-black text-[9px] flex items-center justify-center mx-auto" title="Tepat Waktu">
                                    H
                                  </span>
                                );
                              } else if (effStatus === 'Terlambat') {
                                telatCount++;
                                hadirCount++;
                                cellContent = (
                                  <span className="w-5 h-5 rounded bg-amber-100 text-amber-800 font-black text-[9px] flex items-center justify-center mx-auto" title="Terlambat">
                                    T
                                  </span>
                                );
                              } else if (effStatus === 'Off') {
                                offCount++;
                                cellContent = (
                                  <span className="w-5 h-5 rounded bg-purple-100 text-purple-800 font-black text-[8px] flex items-center justify-center mx-auto" title="Off Shift">
                                    OFF
                                  </span>
                                );
                              } else if (effStatus === 'Izin') {
                                izinCount++;
                                cellContent = (
                                  <span className="w-5 h-5 rounded bg-blue-100 text-blue-800 font-black text-[9px] flex items-center justify-center mx-auto" title="Izin">
                                    I
                                  </span>
                                );
                              } else if (effStatus === 'Sakit') {
                                sakitCount++;
                                cellContent = (
                                  <span className="w-5 h-5 rounded bg-rose-100 text-rose-800 font-black text-[9px] flex items-center justify-center mx-auto" title="Sakit">
                                    S
                                  </span>
                                );
                              } else if (effStatus === 'Libur') {
                                liburCount++;
                                cellContent = (
                                  <span className="w-5 h-5 rounded bg-indigo-100 text-indigo-800 font-black text-[9px] flex items-center justify-center mx-auto" title="Libur Toko">
                                    L
                                  </span>
                                );
                              }
                            }

                            return (
                              <td key={dayNum} className="p-1 text-center border-l border-slate-100 text-[11px]">
                                {cellContent}
                              </td>
                            );
                          })}

                          {/* Summary Columns */}
                          <td className="p-2 text-center font-black text-emerald-700 bg-emerald-50/50">
                            {hadirCount}
                          </td>
                          <td className="p-2 text-center font-bold text-amber-700 bg-amber-50/50">
                            {telatCount}
                          </td>
                          <td className="p-2 text-center font-bold text-orange-700 bg-orange-50/50">
                            {tidakPulangCount}
                          </td>
                          <td className="p-2 text-center font-black text-purple-700 bg-purple-50/50">
                            {offCount}
                          </td>
                          <td className="p-2 text-center font-bold text-blue-700 bg-blue-50/50">
                            {izinCount}
                          </td>
                          <td className="p-2 text-center font-bold text-rose-700 bg-rose-50/50">
                            {sakitCount}
                          </td>
                          <td className="p-2 text-center font-black text-slate-800 bg-slate-50">
                            {hadirCount} Hari
                          </td>

                          {/* Perhitungan Gaji Bersih & Aksi */}
                          {(() => {
                            const gajiConfig = getEmpGajiSetting(emp.id);
                            const totalGajiPokok = hadirCount * gajiConfig.gajiPokokHarian;
                            const totalUangMakan = hadirCount * gajiConfig.uangMakanHarian;
                            const bonus = gajiConfig.bonus || 0;
                            const penghasilanKotor = totalGajiPokok + totalUangMakan + bonus;
                            const potonganTelat = telatCount * gajiConfig.dendaTelat;
                            const potonganLain = 0;
                            const totalPotongan = potonganTelat + potonganLain;
                            const totalGajiBersih = Math.max(0, penghasilanKotor - totalPotongan);

                            const monthNamesIndo = [
                              'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
                              'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
                            ];
                            const bulanNama = `${monthNamesIndo[monthNum - 1] || monthStr} ${yearNum}`;

                            const slipData: SlipGajiData = {
                              karyawanId: emp.id,
                              nama: emp.nama,
                              nik: emp.nik,
                              jabatan: emp.jabatan,
                              cabang: getBranchName(emp.cabang_id || emp.cabang, dataCabangList) || emp.cabang,
                              hp: emp.hp,
                              bulan: laporanBulan,
                              bulanNama,
                              hadirCount,
                              tepatWaktuCount: Math.max(0, hadirCount - telatCount),
                              telatCount,
                              tidakPulangCount,
                              offCount,
                              izinCount,
                              sakitCount,
                              liburCount,
                              gajiPokokHarian: gajiConfig.gajiPokokHarian,
                              uangMakanHarian: gajiConfig.uangMakanHarian,
                              dendaTelat: gajiConfig.dendaTelat,
                              totalGajiPokok,
                              totalUangMakan,
                              bonus,
                              potonganTelat,
                              potonganLain,
                              penghasilanKotor,
                              totalPotongan,
                              totalGajiBersih,
                            };

                            return (
                              <>
                                <td className="p-2.5 text-right font-black text-emerald-800 dark:text-emerald-300 bg-emerald-50/60 dark:bg-emerald-950/30 whitespace-nowrap tabular-nums">
                                  <div className="text-xs">{formatRupiah(totalGajiBersih)}</div>
                                  <div className="text-[9px] text-slate-500 dark:text-slate-400 font-normal">
                                    {hadirCount}x ({formatRupiah(gajiConfig.gajiPokokHarian + gajiConfig.uangMakanHarian)}) - {telatCount}x telat
                                  </div>
                                </td>
                                <td className="p-2 text-center bg-white dark:bg-slate-900 whitespace-nowrap">
                                  <div className="flex items-center justify-center gap-1.5">
                                    {isOwner && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEditGaji(emp)}
                                        title="Atur tarif gaji harian karyawan ini"
                                        className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                                      >
                                        <Settings className="w-3 h-3" />
                                        <span>Edit Gaji</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handlePrintSlipGaji(slipData)}
                                      title="Cetak Dokumen Slip Gaji Resmi A4"
                                      className="px-2 py-1 bg-slate-800 hover:bg-black text-white rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer shadow-xs"
                                    >
                                      <Printer className="w-3 h-3" />
                                      <span>Slip Gaji</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleShareSlipWhatsApp(emp, slipData)}
                                      title={`Bagikan rincian slip gaji ke WhatsApp (${emp.hp || 'Belum ada No. HP'})`}
                                      className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer shadow-xs"
                                    >
                                      <Share2 className="w-3 h-3" />
                                      <span>Kirim WA</span>
                                    </button>
                                  </div>
                                </td>
                              </>
                            );
                          })()}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-[11px] text-slate-600 flex items-center justify-between flex-wrap gap-2">
              <div>
                * Standar Perhitungan Gaji: <strong>Gaji Pokok Harian + Uang Makan</strong> dikurangi <strong>Denda Keterlambatan (melewati jadwal masuk)</strong>. Owner dapat mengatur tarif gaji harian masing-masing karyawan lewat tombol <strong>&quot;Edit Gaji&quot;</strong>, mencetak slip gaji resmi, dan membagikannya langsung ke WhatsApp karyawan.
              </div>
              <div>
                Total Karyawan Terhitung: <strong>{filteredEmployees.length} Orang</strong>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  )}

  {/* MODAL 1: INPUT IZIN / SAKIT / OFF / LIBUR MANDIRI (Akun Login Saat Ini) */}
      {showIzinModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 border-2 border-slate-100 dark:border-slate-800 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center">
                  <UserMinus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-800 text-sm">
                    Pengajuan Ketidakhadiran ({currentUser.nama})
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Pengajuan Izin, Sakit, Off (Shift), atau Libur
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIzinModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitIzinSakitSaya} className="space-y-4 text-xs">
              {/* Status Selection: 4 Options */}
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Jenis Ketidakhadiran <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedJenis('Izin')}
                    className={`p-2.5 rounded-2xl border-2 font-bold text-xs flex flex-col items-center gap-1 transition cursor-pointer ${
                      selectedJenis === 'Izin'
                        ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <UserMinus className={`w-4 h-4 ${selectedJenis === 'Izin' ? 'text-blue-600' : 'text-slate-400'}`} />
                    <span>Izin</span>
                    <span className="text-[10px] font-normal opacity-75">
                      Pribadi / Keluarga
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedJenis('Sakit')}
                    className={`p-2.5 rounded-2xl border-2 font-bold text-xs flex flex-col items-center gap-1 transition cursor-pointer ${
                      selectedJenis === 'Sakit'
                        ? 'border-rose-600 bg-rose-50 text-rose-900 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <HeartPulse className={`w-4 h-4 ${selectedJenis === 'Sakit' ? 'text-rose-600' : 'text-slate-400'}`} />
                    <span>Sakit</span>
                    <span className="text-[10px] font-normal opacity-75">
                      Istirahat Dokter
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedJenis('Off')}
                    className={`p-2.5 rounded-2xl border-2 font-bold text-xs flex flex-col items-center gap-1 transition cursor-pointer ${
                      selectedJenis === 'Off'
                        ? 'border-purple-600 bg-purple-50 text-purple-900 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Coffee className={`w-4 h-4 ${selectedJenis === 'Off' ? 'text-purple-600' : 'text-slate-400'}`} />
                    <span>Off (Shift)</span>
                    <span className="text-[10px] font-normal opacity-75">
                      Libur Shift Kerja
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedJenis('Libur')}
                    className={`p-2.5 rounded-2xl border-2 font-bold text-xs flex flex-col items-center gap-1 transition cursor-pointer ${
                      selectedJenis === 'Libur'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-900 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Calendar className={`w-4 h-4 ${selectedJenis === 'Libur' ? 'text-indigo-600' : 'text-slate-400'}`} />
                    <span>Libur Toko</span>
                    <span className="text-[10px] font-normal opacity-75">
                      Hari Libur Toko
                    </span>
                  </button>
                </div>
              </div>

              {/* Tanggal */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tanggal Berlaku <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={selectedTanggal}
                  onChange={(e) => setSelectedTanggal(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-800"
                  required
                />
                {(() => {
                  const offExists = absensiList.some(
                    (a) =>
                      (a.karyawanId === currentUser.id || a.karyawan_id === currentUser.id) &&
                      a.tanggal === selectedTanggal &&
                      a.status === 'Off'
                  );
                  if (offExists && !isDcPusatOrOwner) {
                    return (
                      <div className="mt-2 p-2.5 bg-purple-50 border border-purple-200 rounded-xl text-purple-950 text-[11px] font-bold flex items-start gap-2 shadow-2xs">
                        <Shield className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
                        <div>
                          <span className="block font-black text-purple-900">Jadwal OFF Terkunci</span>
                          <span className="text-[10px] font-normal text-purple-800 leading-tight block mt-0.5">
                            Tanggal {selectedTanggal} telah ditetapkan sebagai Jadwal OFF oleh Admin DC Pusat. Karyawan tidak dapat mengubah jadwal OFF ini kecuali Admin DC Pusat.
                          </span>
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}
              </div>

              {/* Alasan / Keterangan */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Keterangan / Alasan {selectedJenis === 'Izin' || selectedJenis === 'Sakit' ? <span className="text-red-500">*</span> : <span className="text-slate-400 font-normal">(Opsional)</span>}
                </label>
                <textarea
                  rows={2}
                  required={selectedJenis === 'Izin' || selectedJenis === 'Sakit'}
                  placeholder={
                    selectedJenis === 'Izin'
                      ? 'Contoh: Izin urusan keluarga mendesak...'
                      : selectedJenis === 'Sakit'
                      ? 'Contoh: Demam, istirahat dokter...'
                      : selectedJenis === 'Off'
                      ? 'Contoh: Giliran shift libur mingguan'
                      : 'Contoh: Toko libur nasional'
                  }
                  value={alasanIzinSakit}
                  onChange={(e) => setAlasanIzinSakit(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowIzinModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                {(() => {
                  const isDateLockedOff =
                    !isDcPusatOrOwner &&
                    absensiList.some(
                      (a) =>
                        (a.karyawanId === currentUser.id || a.karyawan_id === currentUser.id) &&
                        a.tanggal === selectedTanggal &&
                        a.status === 'Off'
                    );

                  return (
                    <button
                      type="submit"
                      disabled={isDateLockedOff}
                      className={`px-5 py-2 text-white font-extrabold rounded-xl shadow-xs transition flex items-center gap-1.5 ${
                        isDateLockedOff
                          ? 'bg-slate-400 cursor-not-allowed opacity-60'
                          : selectedJenis === 'Izin'
                          ? 'bg-blue-600 hover:bg-blue-700 cursor-pointer'
                          : selectedJenis === 'Sakit'
                          ? 'bg-rose-600 hover:bg-rose-700 cursor-pointer'
                          : selectedJenis === 'Off'
                          ? 'bg-purple-600 hover:bg-purple-700 cursor-pointer'
                          : 'bg-indigo-600 hover:bg-indigo-700 cursor-pointer'
                      }`}
                    >
                      <Check className="w-4 h-4 stroke-[3]" />
                      <span>{isDateLockedOff ? 'Jadwal OFF Terkunci' : `Kirim ${selectedJenis}`}</span>
                    </button>
                  );
                })()}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: PENJADWALAN OFF & LIBUR OLEH OWNER / ADMIN DC PUSAT */}
      {showScheduleModal && isDcPusatOrOwner && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 border-2 border-purple-200 dark:border-purple-800 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 bg-purple-100 text-purple-700 rounded-2xl flex items-center justify-center shadow-xs">
                  <Coffee className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-800 text-sm flex items-center gap-2">
                    <span>Atur & Jadwalkan Off / Libur Karyawan</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800">
                      Owner / DC
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Atur jadwal libur shift karyawan toko atau libur operasional
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {scheduleModalSuccess && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs rounded-xl flex items-center gap-2 font-bold">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{scheduleModalSuccess}</span>
              </div>
            )}

            {scheduleModalError && (
              <div className="p-3 bg-rose-50 border border-rose-300 text-rose-800 text-xs rounded-xl flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{scheduleModalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveScheduleOffLibur} className="space-y-4 text-xs">
              {/* Filter Cabang untuk Mempermudah Memilih Karyawan */}
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-700 text-xs shrink-0">
                    Filter Cabang:
                  </label>
                  <div className="w-auto">
                    <BottomSheetPickerTrigger
                      valueTitle={scheduleFilterCabang}
                      onClick={() => setShowPickerScheduleCabang(true)}
                      size="sm"
                      icon={<Building2 size={13} />}
                      className="min-w-[140px]"
                    />
                    <BottomSheetPicker
                      isOpen={showPickerScheduleCabang}
                      onClose={() => setShowPickerScheduleCabang(false)}
                      title="Filter Cabang Karyawan"
                      selectedId={scheduleFilterCabang}
                      onSelect={(opt) => setScheduleFilterCabang(String(opt.id))}
                      options={[
                        { id: 'Semua', title: 'Semua Cabang', subtitle: 'Tampilkan semua cabang' },
                        { id: 'DC PUSAT', title: 'DC PUSAT', subtitle: 'Pusat Distribusi' },
                        ...activeBranches.map((bName) => ({
                          id: bName,
                          title: bName,
                          subtitle: 'Cabang Toko',
                        })),
                      ]}
                    />
                  </div>
                </div>

                {/* Pilih Karyawan via BottomSheetPicker */}
                <div>
                  {(() => {
                    const selEmp = karyawanList.find((k) => k.id === scheduleKaryawanId);
                    const selTitle = selEmp
                      ? `[${selEmp.cabang}] ${selEmp.nama} (${selEmp.jabatan})`
                      : '';
                    const filteredEmps = nonOwnerKaryawanList.filter(
                      (k) =>
                        k.status !== 'Nonaktif' &&
                        (scheduleFilterCabang === 'Semua' ||
                          isSameBranch(k.cabang_id || k.branchId || k.cabang, scheduleFilterCabang, dataCabangList))
                    );

                    return (
                      <>
                        <BottomSheetPickerTrigger
                          label="Pilih Nama Karyawan *"
                          placeholder="Pilih karyawan dari database..."
                          valueTitle={selTitle}
                          onClick={() => setShowPickerScheduleKaryawan(true)}
                          icon={<User size={16} />}
                          badge={selEmp?.cabang}
                        />
                        <BottomSheetPicker
                          isOpen={showPickerScheduleKaryawan}
                          onClose={() => setShowPickerScheduleKaryawan(false)}
                          title="Pilih Karyawan untuk Jadwal OFF"
                          selectedId={scheduleKaryawanId}
                          onSelect={(opt) => setScheduleKaryawanId(String(opt.id))}
                          options={filteredEmps.map((k) => ({
                            id: k.id,
                            title: k.nama,
                            subtitle: `Cabang: ${k.cabang} ${k.nik ? `• NIK: ${k.nik}` : ''}`,
                            category: k.jabatan,
                            badge: k.cabang,
                          }))}
                        />
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* Status Radio: Off vs Libur */}
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Tipe Jadwal Ketidakhadiran <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setScheduleJenis('Off')}
                    className={`p-3 rounded-2xl border-2 font-bold text-xs flex flex-col items-center gap-1.5 transition cursor-pointer ${
                      scheduleJenis === 'Off'
                        ? 'border-purple-600 bg-purple-50 text-purple-900 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Coffee className={`w-5 h-5 ${scheduleJenis === 'Off' ? 'text-purple-600' : 'text-slate-400'}`} />
                    <span className="font-extrabold">Off (Shift Kerja)</span>
                    <span className="text-[10px] font-normal opacity-80 text-center">
                      Jadwal libur shift mingguan karyawan
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScheduleJenis('Libur')}
                    className={`p-3 rounded-2xl border-2 font-bold text-xs flex flex-col items-center gap-1.5 transition cursor-pointer ${
                      scheduleJenis === 'Libur'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-900 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Calendar className={`w-5 h-5 ${scheduleJenis === 'Libur' ? 'text-indigo-600' : 'text-slate-400'}`} />
                    <span className="font-extrabold">Libur (Toko / Nasional)</span>
                    <span className="text-[10px] font-normal opacity-80 text-center">
                      Toko tutup / libur nasional
                    </span>
                  </button>
                </div>
              </div>

              {/* Tanggal Penjadwalan */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tanggal Berlaku Jadwal <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={scheduleTanggal}
                  onChange={(e) => setScheduleTanggal(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-800"
                  required
                />
              </div>

              {/* Conflict / Notice Box if employee already has attendance on that date */}
              {(() => {
                const conflict = absensiList.find(
                  (a) => a.karyawanId === scheduleKaryawanId && a.tanggal === scheduleTanggal
                );
                if (conflict) {
                  return (
                    <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-[11px] text-amber-900 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <strong>Perhatian:</strong> Karyawan ini sudah tercatat <strong>{conflict.status}</strong> pada tanggal {scheduleTanggal}. Menyimpan jadwal ini akan memperbarui statusnya menjadi <strong>{scheduleJenis}</strong>.
                      </div>
                    </div>
                  );
                }
                return null;
              })()}

              {/* Keterangan Tambahan */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Keterangan / Catatan Jadwal <span className="text-slate-400 font-normal">(Opsional)</span>
                </label>
                <input
                  type="text"
                  placeholder={
                    scheduleJenis === 'Off'
                      ? 'Contoh: Jadwal giliran libur shift Senin'
                      : 'Contoh: Toko libur pemeliharaan / tanggal merah'
                  }
                  value={scheduleKeterangan}
                  onChange={(e) => setScheduleKeterangan(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-black rounded-xl shadow-md shadow-purple-500/20 cursor-pointer transition flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Simpan Jadwal {scheduleJenis}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: KONFIRMASI GANTI STATUS HARI INI (Replaces window.confirm()) */}
      {showReplaceConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 border-2 border-amber-200 dark:border-amber-800 text-center max-h-[92dvh] overflow-y-auto">
            <div className="w-12 h-12 bg-amber-100 text-amber-700 rounded-2xl flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-black text-slate-800 text-base">
                Konfirmasi Perubahan Status Absensi
              </h3>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Hari ini Anda sudah tercatat absen masuk jam <strong>{myTodayAbsen?.jamMasuk}</strong>. Apakah Anda yakin ingin membatalkan absen masuk dan mengubah status menjadi <strong>{selectedJenis}</strong>?
              </p>
            </div>
            <div className="flex gap-2 justify-center pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowReplaceConfirmModal(false);
                  setPendingAbsenData(null);
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmReplaceAbsen}
                className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-black rounded-xl text-xs cursor-pointer shadow-xs"
              >
                Ya, Ubah Menjadi {selectedJenis}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: KONFIRMASI HAPUS / BATALKAN JADWAL (Replaces window.confirm()) */}
      {deletingAbsenTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 border-2 border-red-200 dark:border-red-800 text-center max-h-[92dvh] overflow-y-auto">
            <div className="w-12 h-12 bg-red-100 text-red-600 rounded-2xl flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-black text-slate-800 text-base">
                Hapus Catatan Absensi?
              </h3>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Apakah Anda yakin ingin menghapus catatan <strong>{deletingAbsenTarget.status}</strong> untuk <strong>{deletingAbsenTarget.nama}</strong> pada tanggal <strong>{deletingAbsenTarget.tanggal}</strong>?
              </p>
            </div>
            <div className="flex gap-2 justify-center pt-2">
              <button
                type="button"
                onClick={() => setDeletingAbsenTarget(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteAbsen}
                className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white font-black rounded-xl text-xs cursor-pointer shadow-xs"
              >
                Ya, Hapus Catatan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: PENGATURAN MAKS. OFF/HARI PER CABANG (Tabel: pengaturan_off) */}
      {settingOffBranch && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 border-2 border-purple-200 dark:border-purple-800 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 bg-purple-100 text-purple-700 rounded-xl flex items-center justify-center">
                  <Settings className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-800 text-sm">
                    Setting Maks. OFF/Hari Cabang
                  </h3>
                  <p className="text-[11px] text-purple-700 font-bold">
                    {settingOffBranch.nama} {settingOffBranch.kode ? `(${settingOffBranch.kode})` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSettingOffBranch(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {settingOffSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs rounded-xl flex items-center gap-2 font-bold">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{settingOffSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSaveSettingOff} className="space-y-4 text-xs">
              <div className="p-3 bg-purple-50 rounded-2xl border border-purple-200 text-[11px] text-purple-900 leading-relaxed">
                Atur kuota jumlah karyawan yang diizinkan libur shift (OFF) pada setiap hari.
                <br />
                <strong>Aturan: Nilai 0 = Full Team ("Tidak ada OFF", semua tim wajib hadir).</strong>
              </div>

              {/* Quick Preset Buttons */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[10px] font-bold text-slate-500 mr-1">Preset:</span>
                <button
                  type="button"
                  onClick={() => {
                    setInputSenin(1);
                    setInputSelasa(1);
                    setInputRabu(1);
                    setInputKamis(1);
                    setInputJumat(1);
                    setInputSabtu(0);
                    setInputMinggu(0);
                  }}
                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-[10px] font-bold text-slate-700 cursor-pointer"
                >
                  Weekday 1, Weekend 0
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInputSenin(1);
                    setInputSelasa(1);
                    setInputRabu(1);
                    setInputKamis(1);
                    setInputJumat(1);
                    setInputSabtu(1);
                    setInputMinggu(1);
                  }}
                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-[10px] font-bold text-slate-700 cursor-pointer"
                >
                  Semua Hari 1
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInputSenin(0);
                    setInputSelasa(0);
                    setInputRabu(0);
                    setInputKamis(0);
                    setInputJumat(0);
                    setInputSabtu(0);
                    setInputMinggu(0);
                  }}
                  className="px-2 py-1 bg-emerald-100 hover:bg-emerald-200 rounded-lg text-[10px] font-bold text-emerald-800 cursor-pointer"
                >
                  Semua Full Team (0)
                </button>
              </div>

              {/* Inputs for Monday to Sunday */}
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { key: 'senin', label: 'Senin', val: inputSenin, setter: setInputSenin },
                  { key: 'selasa', label: 'Selasa', val: inputSelasa, setter: setInputSelasa },
                  { key: 'rabu', label: 'Rabu', val: inputRabu, setter: setInputRabu },
                  { key: 'kamis', label: 'Kamis', val: inputKamis, setter: setInputKamis },
                  { key: 'jumat', label: 'Jumat', val: inputJumat, setter: setInputJumat },
                  { key: 'sabtu', label: 'Sabtu', val: inputSabtu, setter: setInputSabtu },
                  { key: 'minggu', label: 'Minggu', val: inputMinggu, setter: setInputMinggu },
                ].map((item) => (
                  <div key={item.key} className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-slate-700 text-xs">{item.label}</label>
                      <span className={`text-[10px] font-bold ${item.val === 0 ? 'text-emerald-700' : 'text-purple-700'}`}>
                        {item.val === 0 ? 'Full Team (0)' : `Maks ${item.val}`}
                      </span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={item.val}
                      onChange={(e) => item.setter(Math.max(0, parseInt(e.target.value, 10) || 0))}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-black text-slate-800 text-xs text-center"
                    />
                  </div>
                ))}
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setSettingOffBranch(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-purple-700 hover:bg-purple-800 text-white font-black rounded-xl shadow-md shadow-purple-600/20 cursor-pointer transition flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Simpan ke Pengaturan OFF</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDIT GAJI KARYAWAN OLEH OWNER */}
      {isOwner && editingGajiEmp && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 border-2 border-slate-100 dark:border-slate-800 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 bg-amber-100 text-amber-700 rounded-xl flex items-center justify-center">
                  <DollarSign className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-800 text-sm">
                    Atur Gaji Harian Karyawan (Khusus Owner)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {editingGajiEmp.nama} • {editingGajiEmp.cabang} ({editingGajiEmp.jabatan})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingGajiEmp(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {gajiSaveSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-xl flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{gajiSaveSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSaveGajiSetting} className="space-y-3.5 text-xs">
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                <div className="text-[10px] text-slate-500 uppercase font-bold">Data Karyawan</div>
                <div className="font-bold text-slate-800 text-sm">{editingGajiEmp.nama}</div>
                <div className="text-[11px] text-slate-600">NIK: {editingGajiEmp.nik || '-'} | No. HP: {editingGajiEmp.hp || '-'}</div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Gaji Pokok Harian (Rp / Hari Hadir) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="5000"
                  value={editGajiPokok}
                  onChange={(e) => setEditGajiPokok(Number(e.target.value) || 0)}
                  className="w-full p-2.5 border border-slate-300 rounded-xl font-mono font-bold text-slate-800 focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  placeholder="100000"
                  required
                />
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Nominal: {formatRupiah(editGajiPokok)} / hari
                </span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Uang Makan &amp; Transport (Rp / Hari Hadir)
                </label>
                <input
                  type="number"
                  min="0"
                  step="5000"
                  value={editUangMakan}
                  onChange={(e) => setEditUangMakan(Number(e.target.value) || 0)}
                  className="w-full p-2.5 border border-slate-300 rounded-xl font-mono font-bold text-slate-800 focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  placeholder="20000"
                />
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Nominal: {formatRupiah(editUangMakan)} / hari
                </span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Denda Keterlambatan (Rp / Kali Telat)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={editDendaTelat}
                  onChange={(e) => setEditDendaTelat(Number(e.target.value) || 0)}
                  className="w-full p-2.5 border border-slate-300 rounded-xl font-mono font-bold text-rose-700 focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  placeholder="10000"
                />
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Potongan per telat: {formatRupiah(editDendaTelat)}
                </span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Bonus / Insentif Bulanan (Rp)
                </label>
                <input
                  type="number"
                  min="0"
                  step="10000"
                  value={editBonus}
                  onChange={(e) => setEditBonus(Number(e.target.value) || 0)}
                  className="w-full p-2.5 border border-slate-300 rounded-xl font-mono font-bold text-emerald-700 focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  placeholder="0"
                />
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Bonus performa: {formatRupiah(editBonus)}
                </span>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t">
                <button
                  type="button"
                  onClick={() => setEditingGajiEmp(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white rounded-xl font-black shadow-md shadow-orange-500/20 cursor-pointer"
                >
                  Simpan Pengaturan Gaji
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDIT GAJI SEMUA KARYAWAN PER CABANG (Filter dari Data Cabang) */}
      {isOwner && showGajiCabangModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 border-2 border-slate-100 my-8">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 bg-amber-100 text-amber-700 rounded-2xl flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-800 text-sm">
                    Edit Gaji Semua Karyawan Per Cabang
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Filter dinamis dari Master Data Cabang &bull; Berlaku ke seluruh staf cabang terpilih
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGajiCabangModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {cabangGajiSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-xl flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{cabangGajiSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSaveGajiCabang} className="space-y-4 text-xs">
              {/* Dropdown Pemilihan Cabang via BottomSheetPicker */}
              <div>
                <BottomSheetPickerTrigger
                  label="Pilih Cabang (Filter dari Master Data Cabang) *"
                  placeholder="Pilih cabang..."
                  valueTitle={selectedCabangForGaji}
                  onClick={() => setShowPickerGajiCabang(true)}
                  icon={<Building2 size={16} />}
                />
                <BottomSheetPicker
                  isOpen={showPickerGajiCabang}
                  onClose={() => setShowPickerGajiCabang(false)}
                  title="Pilih Cabang Target Gaji"
                  selectedId={selectedCabangForGaji}
                  onSelect={(opt) => handleSelectCabangChange(String(opt.id))}
                  options={dataCabangList.map((branch) => {
                    const branchKey = branch.branchId || branch.id;
                    const count = nonOwnerKaryawanList.filter(
                      (k) =>
                        k.cabang === branch.nama ||
                        k.cabang_id === branchKey ||
                        k.branchId === branchKey ||
                        k.cabang_id === branch.id
                    ).length;
                    return {
                      id: branch.nama,
                      title: branch.nama,
                      subtitle: `${count} Karyawan Terdaftar • ${branch.isPusat ? 'DC Pusat' : 'Outlet'}`,
                      badge: `${count} Staf`,
                    };
                  })}
                />
              </div>

              {/* Ringkasan Karyawan di Cabang Terpilih */}
              {(() => {
                const targetBranch = dataCabangList.find(
                  (b) =>
                    b.nama === selectedCabangForGaji ||
                    b.id === selectedCabangForGaji ||
                    b.branchId === selectedCabangForGaji
                );
                const branchKey = targetBranch?.branchId || targetBranch?.id || selectedCabangForGaji;
                const empsInBranch = nonOwnerKaryawanList.filter(
                  (k) =>
                    k.cabang === selectedCabangForGaji ||
                    k.cabang_id === branchKey ||
                    k.branchId === branchKey ||
                    (targetBranch && k.cabang_id === targetBranch.id)
                );

                return (
                  <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-amber-950 text-xs">
                        Karyawan Terdaftar di {selectedCabangForGaji}:
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 font-black text-[10px]">
                        {empsInBranch.length} Orang
                      </span>
                    </div>
                    {empsInBranch.length === 0 ? (
                      <p className="text-[11px] text-amber-800 italic">
                        Belum ada karyawan terdaftar untuk cabang ini di Data Karyawan.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto pt-1">
                        {empsInBranch.map((emp) => (
                          <span
                            key={emp.id}
                            className="px-2 py-0.5 bg-white border border-amber-200 rounded-lg text-[10px] font-semibold text-slate-700 shadow-2xs"
                          >
                            {emp.nama} ({emp.jabatan})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Form Input Nominal Tarif Gaji Standar Cabang */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Gaji Pokok Harian (Rp/hari) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="5000"
                    value={cabangGajiPokok}
                    onChange={(e) => setCabangGajiPokok(Number(e.target.value) || 0)}
                    className="w-full p-2.5 border border-slate-300 rounded-xl font-mono font-bold text-slate-800 focus:ring-2 focus:ring-orange-500 focus:outline-none"
                    placeholder="100000"
                    required
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    {formatRupiah(cabangGajiPokok)}
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Uang Makan &amp; Transport (Rp/hari)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="5000"
                    value={cabangUangMakan}
                    onChange={(e) => setCabangUangMakan(Number(e.target.value) || 0)}
                    className="w-full p-2.5 border border-slate-300 rounded-xl font-mono font-bold text-slate-800 focus:ring-2 focus:ring-orange-500 focus:outline-none"
                    placeholder="20000"
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    {formatRupiah(cabangUangMakan)}
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Denda Terlambat (Rp/kali telat)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={cabangDendaTelat}
                    onChange={(e) => setCabangDendaTelat(Number(e.target.value) || 0)}
                    className="w-full p-2.5 border border-slate-300 rounded-xl font-mono font-bold text-rose-700 focus:ring-2 focus:ring-orange-500 focus:outline-none"
                    placeholder="10000"
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    {formatRupiah(cabangDendaTelat)}
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Bonus / Insentif Bulanan (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={cabangBonus}
                    onChange={(e) => setCabangBonus(Number(e.target.value) || 0)}
                    className="w-full p-2.5 border border-slate-300 rounded-xl font-mono font-bold text-emerald-700 focus:ring-2 focus:ring-orange-500 focus:outline-none"
                    placeholder="0"
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    {formatRupiah(cabangBonus)}
                  </span>
                </div>
              </div>

              {/* Total Gaji Harian Hadir Penuh Preview */}
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold text-emerald-800 uppercase">
                    Total Gaji Hadir Penuh (Pokok + Makan)
                  </div>
                  <div className="text-[11px] text-slate-500">Per hari kerja hadir normal</div>
                </div>
                <div className="text-base font-black text-emerald-900 font-mono">
                  {formatRupiah(cabangGajiPokok + cabangUangMakan)} / hari
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t">
                <button
                  type="button"
                  onClick={() => setShowGajiCabangModal(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white rounded-xl font-black shadow-md shadow-orange-500/20 cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Simpan &amp; Terapkan ke Cabang {selectedCabangForGaji}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PREVIEW & KIRIM SLIP GAJI VIA WHATSAPP (Pengganti window.open) */}
      {waShareModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 border border-slate-200 dark:border-slate-800 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-xl flex items-center justify-center">
                  <Share2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-800 dark:text-slate-100 text-sm">
                    Bagikan Slip Gaji WhatsApp
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {waShareModal.nama} &bull; +{waShareModal.phone}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWaShareModal(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <pre className="p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-[11px] text-slate-700 dark:text-slate-200 whitespace-pre-wrap font-mono max-h-60 overflow-y-auto leading-relaxed">
              {waShareModal.message}
            </pre>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(waShareModal.message).catch(() => {});
                  setWaShareModal({ ...waShareModal, copied: true });
                }}
                className="flex-1 py-2.5 px-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{waShareModal.copied ? 'Tersalin!' : 'Salin Teks'}</span>
              </button>
              <a
                href={waShareModal.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-2 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-sm transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KALENDER ATUR TANGGAL OFF KARYAWAN (Triggered by clicking employee name) */}
      {calendarOffEmp && isDcPusatOrOwner && (() => {
        const [yr, mo] = calendarMonthStr.split('-').map(Number);
        const firstDayOfMonth = new Date(yr, mo - 1, 1);
        const daysInMonth = new Date(yr, mo, 0).getDate();
        const startOffset = (firstDayOfMonth.getDay() + 6) % 7; // Mon=0..Sun=6
        const monthLabel = firstDayOfMonth.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
        const empBranchName =
          getBranchName(calendarOffEmp.cabang_id || calendarOffEmp.branchId || calendarOffEmp.cabang, dataCabangList) ||
          calendarOffEmp.cabang;
        const empBranchKey =
          getBranchId(empBranchName, dataCabangList) ||
          calendarOffEmp.branchId ||
          calendarOffEmp.cabang_id ||
          empBranchName;
        const branchSetting = getBranchPengaturanOff(empBranchKey, empBranchName);

        const shiftMonth = (delta: number) => {
          const dt = new Date(yr, mo - 1 + delta, 1);
          setCalendarMonthStr(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
        };

        return (
          <div
            className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setCalendarOffEmp(null)}
          >
            <div
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-5 shadow-2xl space-y-4 border border-slate-200 dark:border-slate-800 max-h-[92dvh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="font-black text-slate-800 dark:text-slate-100 text-sm">
                    Atur Tanggal OFF — {calendarOffEmp.nama}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {calendarOffEmp.jabatan} &bull; {empBranchName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCalendarOffEmp(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {calendarError && (
                <div className="p-2.5 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs rounded-xl font-semibold">
                  {calendarError}
                </div>
              )}

              <form onSubmit={handleSaveCalendarOff} className="space-y-3.5 text-xs">
                {/* Month Navigator */}
                <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-800 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    className="p-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-black text-slate-800 dark:text-slate-100 capitalize">
                    {monthLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    className="p-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Calendar Grid */}
                <div className="space-y-1">
                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400 pb-1">
                    <span>Sen</span>
                    <span>Sel</span>
                    <span>Rab</span>
                    <span>Kam</span>
                    <span>Jum</span>
                    <span>Sab</span>
                    <span>Min</span>
                  </div>

                  <div className="grid grid-cols-7 gap-1">
                    {Array.from({ length: startOffset }).map((_, i) => (
                      <div key={`empty-${i}`} className="h-9" />
                    ))}

                    {Array.from({ length: daysInMonth }).map((_, idx) => {
                      const dayNum = idx + 1;
                      const dateStr = `${yr}-${String(mo).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                      const isSelected = calendarSelectedDates.includes(dateStr);
                      const dayKey = getHariFromDate(dateStr);
                      const maxQuota = branchSetting[dayKey] ?? 0;

                      const otherOffCount = absensiList.filter((a) => {
                        return (
                          isSameBranch(a.cabang_id || a.cabang, empBranchName, dataCabangList) &&
                          a.tanggal === dateStr &&
                          a.status === 'Off' &&
                          a.karyawanId !== calendarOffEmp.id &&
                          a.karyawan_id !== calendarOffEmp.id
                        );
                      }).length;

                      const isQuotaZero = maxQuota === 0 && !isSelected;
                      const isQuotaFull = !isQuotaZero && otherOffCount >= maxQuota && !isSelected;
                      const isDisabled = isQuotaZero || isQuotaFull;
                      const isTodayCell = dateStr === today;

                      return (
                        <button
                          key={dateStr}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => handleToggleCalendarDate(dateStr)}
                          title={
                            isQuotaZero
                              ? 'Kuota OFF = 0'
                              : isQuotaFull
                              ? `Kuota penuh (${otherOffCount}/${maxQuota})`
                              : isSelected
                              ? 'Klik untuk batalkan OFF'
                              : `Klik untuk set OFF (${otherOffCount}/${maxQuota} terpakai)`
                          }
                          className={`h-9 rounded-xl text-xs font-bold tabular-nums flex flex-col items-center justify-center transition border ${
                            isSelected
                              ? 'bg-red-600 text-white border-red-600 shadow-xs cursor-pointer'
                              : isQuotaZero
                              ? 'bg-slate-50 dark:bg-slate-800/40 text-slate-300 dark:text-slate-600 border-transparent cursor-not-allowed'
                              : isQuotaFull
                              ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-500 border-amber-200 dark:border-amber-900 cursor-not-allowed'
                              : isTodayCell
                              ? 'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border-orange-300 dark:border-orange-700 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer'
                          }`}
                        >
                          <span>{dayNum}</span>
                          {isSelected && <span className="text-[8px] leading-none font-black">OFF</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Legend */}
                <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 pt-1">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded bg-red-600 inline-block" /> Dipilih OFF
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded bg-amber-200 dark:bg-amber-800 inline-block" /> Penuh
                    </span>
                  </div>
                  <span className="font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                    {calendarSelectedDates.length} hari OFF
                  </span>
                </div>

                {/* Optional Note */}
                <input
                  type="text"
                  placeholder="Catatan jadwal OFF (opsional)..."
                  value={calendarNote}
                  onChange={(e) => setCalendarNote(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100"
                />

                <div className="flex gap-2 justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setCalendarOffEmp(null)}
                    className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white font-black rounded-xl shadow-xs cursor-pointer transition flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>Simpan Jadwal OFF</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* IN-APP NOTICE DIALOG (Pengganti alert()) */}
      {absensiNotice && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 border border-slate-200 dark:border-slate-800 text-center max-h-[92dvh] overflow-y-auto">
            <div className="w-12 h-12 bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 rounded-2xl flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-black text-slate-800 dark:text-slate-100 text-base">
                {absensiNotice.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {absensiNotice.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAbsensiNotice(null)}
              className="w-full py-2.5 bg-slate-900 dark:bg-orange-600 hover:bg-black dark:hover:bg-orange-700 text-white font-black rounded-xl text-xs cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
