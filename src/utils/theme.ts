import {
  AppSettings,
  BorderStateColors,
  MenuCategoryItem,
  NavbarCustomColors,
  ThemeColorId,
  ThemeMode,
} from '../types';

export const DEFAULT_BUSINESS_NAME = 'TELAGA WARNA';
export const DEFAULT_TAGLINE = 'Pedas Gurih Bikin Nagih';
export const DEFAULT_LOGO_URL = '/assets/logo-telaga-warna.png';

export const DEFAULT_MENU_CATEGORIES: MenuCategoryItem[] = [
  { id: 'cat-seblak-kuah', nama: 'Seblak Kuah', deskripsi: 'Menu kuah gurih & pedas nampol', aktif: true },
  { id: 'cat-seblak-kering', nama: 'Seblak Kering', deskripsi: 'Menu seblak goreng rempah renyah', aktif: true },
  { id: 'cat-topping-tambahan', nama: 'Topping Tambahan', deskripsi: 'Pilihan aneka isian dan topping', aktif: true },
  { id: 'cat-minuman-segar', nama: 'Minuman Segar', deskripsi: 'Es teh, jus, dan pelepas dahaga', aktif: true },
  { id: 'cat-paket-hemat', nama: 'Paket Hemat', deskripsi: 'Bundling makan + minum hemat', aktif: true },
];

export function normalizeMenuCategories(raw?: Array<Partial<MenuCategoryItem> | string> | null): MenuCategoryItem[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_MENU_CATEGORIES.map((c) => ({ ...c }));
  }
  const seen = new Set<string>();
  const result: MenuCategoryItem[] = [];
  raw.forEach((item, idx) => {
    const nama = (typeof item === 'string' ? item : item?.nama || '').trim();
    if (!nama) return;
    const key = nama.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const id =
      typeof item === 'object' && item?.id
        ? item.id
        : `cat-${key.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || idx}`;
    const deskripsi = typeof item === 'object' ? (item?.deskripsi || '').trim() : '';
    const aktif = typeof item === 'object' && typeof item?.aktif === 'boolean' ? item.aktif : true;
    let statusPerCabang: Record<string, boolean> | undefined;
    if (typeof item === 'object' && item?.statusPerCabang && typeof item.statusPerCabang === 'object') {
      const cleaned: Record<string, boolean> = {};
      Object.entries(item.statusPerCabang).forEach(([branchKey, val]) => {
        if (branchKey && typeof val === 'boolean') {
          cleaned[branchKey] = val;
        }
      });
      if (Object.keys(cleaned).length > 0) {
        statusPerCabang = cleaned;
      }
    }
    result.push({
      id,
      nama,
      aktif,
      ...(statusPerCabang ? { statusPerCabang } : {}),
      ...(deskripsi ? { deskripsi } : {}),
    });
  });
  return result.length > 0 ? result : DEFAULT_MENU_CATEGORIES.map((c) => ({ ...c }));
}

export const DEFAULT_NAVBAR_COLORS: NavbarCustomColors = {
  useCustom: false,
  bannerFrom: '#DC2626',
  bannerTo: '#D97706',
  bannerText: '#FFFFFF',
  tabBarBg: '#FFFFFF',
  tabText: '#475569',
  tabActiveBg: '#EA580C',
  tabActiveText: '#FFFFFF',
};

export interface NavbarColorPreset {
  id: string;
  nama: string;
  deskripsi: string;
  colors: Omit<NavbarCustomColors, 'useCustom'>;
}

export const NAVBAR_COLOR_PRESETS: NavbarColorPreset[] = [
  {
    id: 'signature',
    nama: 'Merah Oranye Signature',
    deskripsi: 'Banner hangat & tab putih bersih',
    colors: {
      bannerFrom: '#DC2626',
      bannerTo: '#D97706',
      bannerText: '#FFFFFF',
      tabBarBg: '#FFFFFF',
      tabText: '#475569',
      tabActiveBg: '#EA580C',
      tabActiveText: '#FFFFFF',
    },
  },
  {
    id: 'midnight',
    nama: 'Gelap Elegan (Dark Bar)',
    deskripsi: 'Navigator bar gelap modern kontras tinggi',
    colors: {
      bannerFrom: '#0F172A',
      bannerTo: '#1E293B',
      bannerText: '#F8FAFC',
      tabBarBg: '#1E293B',
      tabText: '#CBD5E1',
      tabActiveBg: '#EA580C',
      tabActiveText: '#FFFFFF',
    },
  },
  {
    id: 'ocean',
    nama: 'Biru Korporat',
    deskripsi: 'Segar, rapi & profesional',
    colors: {
      bannerFrom: '#1E3A8A',
      bannerTo: '#0284C7',
      bannerText: '#FFFFFF',
      tabBarBg: '#F8FAFC',
      tabText: '#334155',
      tabActiveBg: '#0284C7',
      tabActiveText: '#FFFFFF',
    },
  },
  {
    id: 'emerald',
    nama: 'Hijau Zamrud',
    deskripsi: 'Natural, tenang & nyaman di mata',
    colors: {
      bannerFrom: '#065F46',
      bannerTo: '#0D9488',
      bannerText: '#FFFFFF',
      tabBarBg: '#FFFFFF',
      tabText: '#334155',
      tabActiveBg: '#059669',
      tabActiveText: '#FFFFFF',
    },
  },
  {
    id: 'minimal-light',
    nama: 'Putih Minimalis',
    deskripsi: 'Bersih terang dengan aksen hitam tegas',
    colors: {
      bannerFrom: '#FFFFFF',
      bannerTo: '#F1F5F9',
      bannerText: '#0F172A',
      tabBarBg: '#FFFFFF',
      tabText: '#475569',
      tabActiveBg: '#0F172A',
      tabActiveText: '#FFFFFF',
    },
  },
  {
    id: 'royal',
    nama: 'Ungu Kontemporer',
    deskripsi: 'Tegas, kreatif & modern',
    colors: {
      bannerFrom: '#4C1D95',
      bannerTo: '#9333EA',
      bannerText: '#FFFFFF',
      tabBarBg: '#FFFFFF',
      tabText: '#475569',
      tabActiveBg: '#7C3AED',
      tabActiveText: '#FFFFFF',
    },
  },
];

export const DEFAULT_BORDER_COLORS: BorderStateColors = {
  useCustom: false,
  defaultBorder: '#E2E8F0',
  inputBorder: '#CBD5E1',
  activeBorder: '#EA580C',
};

export interface BorderColorPreset {
  id: string;
  nama: string;
  deskripsi: string;
  colors: Omit<BorderStateColors, 'useCustom'>;
}

export const BORDER_COLOR_PRESETS: BorderColorPreset[] = [
  {
    id: 'clean-slate',
    nama: 'Abu Halus (Default)',
    deskripsi: 'Garis bersih netral untuk operasional harian',
    colors: {
      defaultBorder: '#E2E8F0',
      inputBorder: '#CBD5E1',
      activeBorder: '#EA580C',
    },
  },
  {
    id: 'ocean-line',
    nama: 'Biru Korporat',
    deskripsi: 'Garis kartu & fokus biru segar profesional',
    colors: {
      defaultBorder: '#BFDBFE',
      inputBorder: '#93C5FD',
      activeBorder: '#0284C7',
    },
  },
  {
    id: 'emerald-line',
    nama: 'Hijau Zamrud',
    deskripsi: 'Garis sejuk natural dengan sorotan hijau',
    colors: {
      defaultBorder: '#A7F3D0',
      inputBorder: '#6EE7B7',
      activeBorder: '#059669',
    },
  },
  {
    id: 'royal-line',
    nama: 'Ungu Kontemporer',
    deskripsi: 'Bingkai elegan bernuansa ungu modern',
    colors: {
      defaultBorder: '#DDD6FE',
      inputBorder: '#C4B5FD',
      activeBorder: '#7C3AED',
    },
  },
  {
    id: 'amber-line',
    nama: 'Karamel Hangat',
    deskripsi: 'Garis bernuansa emas hangat yang tegas',
    colors: {
      defaultBorder: '#FDE68A',
      inputBorder: '#FCD34D',
      activeBorder: '#B45309',
    },
  },
  {
    id: 'slate-bold',
    nama: 'Kontras Gelap Tegas',
    deskripsi: 'Border lebih tegas & jelas di layar terang/gelap',
    colors: {
      defaultBorder: '#64748B',
      inputBorder: '#475569',
      activeBorder: '#0F172A',
    },
  },
];

export const DEFAULT_APP_SETTINGS: AppSettings = {
  id: 'branding',
  namaUsaha: DEFAULT_BUSINESS_NAME,
  tagline: DEFAULT_TAGLINE,
  logoUrl: DEFAULT_LOGO_URL,
  temaWarna: 'sunset',
  customThemeColor: '',
  modeTampilan: 'light',
  navbarSettings: DEFAULT_NAVBAR_COLORS,
  borderSettings: DEFAULT_BORDER_COLORS,
  tarifDelivery1Km: 2500,
  tarifDeliveryPer500m: 500,
  kategoriMenu: DEFAULT_MENU_CATEGORIES,
};

export interface ThemePaletteScale {
  50: string;
  100: string;
  200: string;
  300: string;
  400: string;
  500: string;
  600: string;
  700: string;
  800: string;
  900: string;
  950: string;
}

export interface ThemePresetDefinition {
  id: ThemeColorId;
  nama: string;
  deskripsi: string;
  gradientFrom: string;
  gradientVia: string;
  gradientTo: string;
  primary: string;
  primaryHover: string;
  accent: string;
  softBg: string;
  softBorder: string;
  softText: string;
  ring: string;
  loginBgFrom: string;
  loginBgVia: string;
  loginBgTo: string;
  swatchHex: [string, string];
  palette: ThemePaletteScale;
}

export const THEME_COLOR_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'sunset',
    nama: 'Merah Oranye (Default)',
    deskripsi: 'Khas signature hangat & enerjik',
    gradientFrom: '#dc2626',
    gradientVia: '#ea580c',
    gradientTo: '#d97706',
    primary: '#ea580c',
    primaryHover: '#c2410c',
    accent: '#e53935',
    softBg: '#fff7ed',
    softBorder: '#fed7aa',
    softText: '#c2410c',
    ring: 'rgba(234, 88, 12, 0.35)',
    loginBgFrom: '#fffbeb',
    loginBgVia: '#fff7ed',
    loginBgTo: '#fee2e2',
    swatchHex: ['#e53935', '#ff6f00'],
    palette: {
      50: '#fff7ed',
      100: '#ffedd5',
      200: '#fed7aa',
      300: '#fdba74',
      400: '#fb923c',
      500: '#f97316',
      600: '#ea580c',
      700: '#c2410c',
      800: '#9a3412',
      900: '#7c2d12',
      950: '#431407',
    },
  },
  {
    id: 'ocean',
    nama: 'Biru Samudra',
    deskripsi: 'Profesional, bersih & modern',
    gradientFrom: '#1d4ed8',
    gradientVia: '#0284c7',
    gradientTo: '#0891b2',
    primary: '#0284c7',
    primaryHover: '#0369a1',
    accent: '#2563eb',
    softBg: '#f0f9ff',
    softBorder: '#bae6fd',
    softText: '#0369a1',
    ring: 'rgba(2, 132, 199, 0.35)',
    loginBgFrom: '#eff6ff',
    loginBgVia: '#f0f9ff',
    loginBgTo: '#ecfeff',
    swatchHex: ['#1d4ed8', '#0891b2'],
    palette: {
      50: '#f0f9ff',
      100: '#e0f2fe',
      200: '#bae6fd',
      300: '#7dd3fc',
      400: '#38bdf8',
      500: '#0ea5e9',
      600: '#0284c7',
      700: '#0369a1',
      800: '#075985',
      900: '#0c4a6e',
      950: '#082f49',
    },
  },
  {
    id: 'emerald',
    nama: 'Hijau Zamrud',
    deskripsi: 'Segar, natural & tenang',
    gradientFrom: '#047857',
    gradientVia: '#059669',
    gradientTo: '#0d9488',
    primary: '#059669',
    primaryHover: '#047857',
    accent: '#10b981',
    softBg: '#ecfdf5',
    softBorder: '#a7f3d0',
    softText: '#047857',
    ring: 'rgba(5, 150, 105, 0.35)',
    loginBgFrom: '#ecfdf5',
    loginBgVia: '#f0fdf4',
    loginBgTo: '#f0fdfa',
    swatchHex: ['#047857', '#0d9488'],
    palette: {
      50: '#ecfdf5',
      100: '#d1fae5',
      200: '#a7f3d0',
      300: '#6ee7b7',
      400: '#34d399',
      500: '#10b981',
      600: '#059669',
      700: '#047857',
      800: '#065f46',
      900: '#064e3b',
      950: '#022c22',
    },
  },
  {
    id: 'royal',
    nama: 'Ungu Royal',
    deskripsi: 'Kreatif, tegas & kontemporer',
    gradientFrom: '#5b21b6',
    gradientVia: '#7c3aed',
    gradientTo: '#c026d3',
    primary: '#7c3aed',
    primaryHover: '#6d28d9',
    accent: '#9333ea',
    softBg: '#f5f3ff',
    softBorder: '#ddd6fe',
    softText: '#6d28d9',
    ring: 'rgba(124, 58, 237, 0.35)',
    loginBgFrom: '#f5f3ff',
    loginBgVia: '#faf5ff',
    loginBgTo: '#fdf4ff',
    swatchHex: ['#6d28d9', '#c026d3'],
    palette: {
      50: '#f5f3ff',
      100: '#ede9fe',
      200: '#ddd6fe',
      300: '#c4b5fd',
      400: '#a78bfa',
      500: '#8b5cf6',
      600: '#7c3aed',
      700: '#6d28d9',
      800: '#5b21b6',
      900: '#4c1d95',
      950: '#2e1065',
    },
  },
  {
    id: 'amber',
    nama: 'Karamel Emas',
    deskripsi: 'Hangat premium & berkelas',
    gradientFrom: '#78350f',
    gradientVia: '#b45309',
    gradientTo: '#d97706',
    primary: '#b45309',
    primaryHover: '#92400e',
    accent: '#d97706',
    softBg: '#fffbeb',
    softBorder: '#fde68a',
    softText: '#92400e',
    ring: 'rgba(180, 83, 9, 0.35)',
    loginBgFrom: '#fffbeb',
    loginBgVia: '#fef3c7',
    loginBgTo: '#ffedd5',
    swatchHex: ['#78350f', '#d97706'],
    palette: {
      50: '#fffbeb',
      100: '#fef3c7',
      200: '#fde68a',
      300: '#fcd34d',
      400: '#fbbf24',
      500: '#d97706',
      600: '#b45309',
      700: '#92400e',
      800: '#78350f',
      900: '#5c280b',
      950: '#451a03',
    },
  },
  {
    id: 'slate',
    nama: 'Monokrom Elegan',
    deskripsi: 'Minimalis kontras tinggi',
    gradientFrom: '#0f172a',
    gradientVia: '#1e293b',
    gradientTo: '#334155',
    primary: '#1e293b',
    primaryHover: '#0f172a',
    accent: '#475569',
    softBg: '#f8fafc',
    softBorder: '#cbd5e1',
    softText: '#334155',
    ring: 'rgba(51, 65, 85, 0.35)',
    loginBgFrom: '#f8fafc',
    loginBgVia: '#f1f5f9',
    loginBgTo: '#e2e8f0',
    swatchHex: ['#0f172a', '#475569'],
    palette: {
      50: '#f8fafc',
      100: '#f1f5f9',
      200: '#e2e8f0',
      300: '#cbd5e1',
      400: '#94a3b8',
      500: '#475569',
      600: '#1e293b',
      700: '#0f172a',
      800: '#0f172a',
      900: '#020617',
      950: '#020617',
    },
  },
];

export function getThemePreset(id?: ThemeColorId): ThemePresetDefinition {
  return THEME_COLOR_PRESETS.find((t) => t.id === id) || THEME_COLOR_PRESETS[0];
}

function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().toUpperCase();
  return /^#[0-9A-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return null;
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return null;
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  if (!a || !b) return hexA;
  const t = Math.max(0, Math.min(1, weightB));
  return rgbToHex(
    a.r * (1 - t) + b.r * t,
    a.g * (1 - t) + b.g * t,
    a.b * (1 - t) + b.b * t
  );
}

export function isLightHexColor(hex: string): boolean {
  const rgb = hexToRgb(hex);
  if (!rgb) return false;
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return luminance > 0.65;
}

export function buildThemeFromCustomHex(
  customHex: string,
  basePresetId: ThemeColorId = 'sunset'
): ThemePresetDefinition {
  const clean = sanitizeHexColor(customHex, '#EA580C');
  const rgb = hexToRgb(clean) || { r: 234, g: 88, b: 12 };
  const palette: ThemePaletteScale = {
    50: mixHex(clean, '#FFFFFF', 0.94),
    100: mixHex(clean, '#FFFFFF', 0.86),
    200: mixHex(clean, '#FFFFFF', 0.72),
    300: mixHex(clean, '#FFFFFF', 0.52),
    400: mixHex(clean, '#FFFFFF', 0.28),
    500: mixHex(clean, '#FFFFFF', 0.12),
    600: clean,
    700: mixHex(clean, '#0F172A', 0.18),
    800: mixHex(clean, '#0F172A', 0.34),
    900: mixHex(clean, '#0F172A', 0.52),
    950: mixHex(clean, '#0F172A', 0.72),
  };

  return {
    id: basePresetId,
    nama: `Warna Kustom (${clean})`,
    deskripsi: 'Warna tombol dan aksen pilihan kustom',
    gradientFrom: palette[700],
    gradientVia: clean,
    gradientTo: palette[500],
    primary: clean,
    primaryHover: palette[700],
    accent: palette[500],
    softBg: palette[50],
    softBorder: palette[200],
    softText: palette[700],
    ring: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.35)`,
    loginBgFrom: palette[50],
    loginBgVia: palette[100],
    loginBgTo: palette[200],
    swatchHex: [palette[700], clean],
    palette,
  };
}

export function resolveEffectiveTheme(
  temaWarna?: ThemeColorId,
  customThemeColor?: string
): ThemePresetDefinition {
  const cleanCustom = sanitizeHexColor(customThemeColor, '');
  if (cleanCustom) {
    return buildThemeFromCustomHex(cleanCustom, temaWarna || 'sunset');
  }
  return getThemePreset(temaWarna);
}

export function getDefaultNavbarColorsForTheme(
  temaWarna?: ThemeColorId,
  modeTampilan?: ThemeMode,
  customThemeColor?: string
): NavbarCustomColors {
  const preset = resolveEffectiveTheme(temaWarna, customThemeColor);
  const isDark = modeTampilan === 'dark';
  const activeText = isLightHexColor(preset.primary) ? '#0F172A' : '#FFFFFF';
  const bannerText = isLightHexColor(preset.gradientFrom) ? '#0F172A' : '#FFFFFF';
  return {
    useCustom: false,
    bannerFrom: preset.gradientFrom.toUpperCase(),
    bannerTo: preset.gradientTo.toUpperCase(),
    bannerText,
    tabBarBg: isDark ? '#0F172A' : '#FFFFFF',
    tabText: isDark ? '#CBD5E1' : '#475569',
    tabActiveBg: preset.primary.toUpperCase(),
    tabActiveText: activeText,
  };
}

export function normalizeNavbarSettings(
  raw?: Partial<NavbarCustomColors> | null,
  temaWarna?: ThemeColorId,
  modeTampilan?: ThemeMode,
  customThemeColor?: string
): NavbarCustomColors {
  const fallback = getDefaultNavbarColorsForTheme(temaWarna, modeTampilan, customThemeColor);
  return {
    useCustom: Boolean(raw?.useCustom),
    bannerFrom: sanitizeHexColor(raw?.bannerFrom, fallback.bannerFrom),
    bannerTo: sanitizeHexColor(raw?.bannerTo, fallback.bannerTo),
    bannerText: sanitizeHexColor(raw?.bannerText, fallback.bannerText),
    tabBarBg: sanitizeHexColor(raw?.tabBarBg, fallback.tabBarBg),
    tabText: sanitizeHexColor(raw?.tabText, fallback.tabText),
    tabActiveBg: sanitizeHexColor(raw?.tabActiveBg, fallback.tabActiveBg),
    tabActiveText: sanitizeHexColor(raw?.tabActiveText, fallback.tabActiveText),
  };
}

export function getDefaultBorderColorsForTheme(
  temaWarna?: ThemeColorId,
  modeTampilan?: ThemeMode,
  customThemeColor?: string
): BorderStateColors {
  const preset = resolveEffectiveTheme(temaWarna, customThemeColor);
  const isDark = modeTampilan === 'dark';
  return {
    useCustom: false,
    defaultBorder: isDark ? '#1E293B' : '#E2E8F0',
    inputBorder: isDark ? '#334155' : '#CBD5E1',
    activeBorder: preset.primary.toUpperCase(),
  };
}

export function normalizeBorderSettings(
  raw?: Partial<BorderStateColors> | null,
  temaWarna?: ThemeColorId,
  modeTampilan?: ThemeMode,
  customThemeColor?: string
): BorderStateColors {
  const fallback = getDefaultBorderColorsForTheme(temaWarna, modeTampilan, customThemeColor);
  return {
    useCustom: Boolean(raw?.useCustom),
    defaultBorder: sanitizeHexColor(raw?.defaultBorder, fallback.defaultBorder),
    inputBorder: sanitizeHexColor(raw?.inputBorder, fallback.inputBorder),
    activeBorder: sanitizeHexColor(raw?.activeBorder, fallback.activeBorder),
  };
}

export function normalizeAppSettings(raw?: Partial<AppSettings> | null): AppSettings {
  const baseTarif1Km = Number(raw?.tarifDelivery1Km);
  const step500m = Number(raw?.tarifDeliveryPer500m);
  const temaWarna = THEME_COLOR_PRESETS.some((t) => t.id === raw?.temaWarna)
    ? (raw?.temaWarna as ThemeColorId)
    : 'sunset';
  const customThemeColor = sanitizeHexColor(raw?.customThemeColor, '');
  const modeTampilan: ThemeMode = raw?.modeTampilan === 'dark' ? 'dark' : 'light';
  return {
    id: raw?.id || 'branding',
    namaUsaha: (raw?.namaUsaha || DEFAULT_BUSINESS_NAME).trim() || DEFAULT_BUSINESS_NAME,
    tagline: raw?.tagline !== undefined ? raw.tagline : DEFAULT_TAGLINE,
    logoUrl: (raw?.logoUrl || DEFAULT_LOGO_URL).trim() || DEFAULT_LOGO_URL,
    temaWarna,
    customThemeColor,
    modeTampilan,
    navbarSettings: normalizeNavbarSettings(raw?.navbarSettings, temaWarna, modeTampilan, customThemeColor),
    borderSettings: normalizeBorderSettings(raw?.borderSettings, temaWarna, modeTampilan, customThemeColor),
    tarifDelivery1Km: !isNaN(baseTarif1Km) && baseTarif1Km >= 0 ? baseTarif1Km : 2500,
    tarifDeliveryPer500m: !isNaN(step500m) && step500m >= 0 ? step500m : 500,
    kategoriMenu: normalizeMenuCategories(raw?.kategoriMenu),
    updatedAt: raw?.updatedAt,
    updatedBy: raw?.updatedBy,
  };
}

export function getBusinessHandle(namaUsaha: string): string {
  const clean = (namaUsaha || DEFAULT_BUSINESS_NAME)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return clean || 'telagawarna';
}

export function replaceBusinessNameText(
  text: string | undefined,
  oldName: string,
  newName: string
): string | undefined {
  if (!text) return text;
  const trimmedOld = oldName.trim();
  const trimmedNew = newName.trim();
  if (!trimmedOld || !trimmedNew || trimmedOld.toLowerCase() === trimmedNew.toLowerCase()) {
    return text;
  }
  const escaped = trimmedOld.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(escaped, 'gi');
  return text.replace(regex, (matched) => {
    if (matched === matched.toUpperCase()) return trimmedNew.toUpperCase();
    return trimmedNew;
  });
}

export function resolveEffectiveNavbarColors(settings: AppSettings): NavbarCustomColors {
  const defaults = getDefaultNavbarColorsForTheme(
    settings.temaWarna,
    settings.modeTampilan,
    settings.customThemeColor
  );
  if (!settings.navbarSettings?.useCustom) {
    return defaults;
  }
  return normalizeNavbarSettings(
    settings.navbarSettings,
    settings.temaWarna,
    settings.modeTampilan,
    settings.customThemeColor
  );
}

export function resolveEffectiveBorderColors(settings: AppSettings): BorderStateColors {
  const defaults = getDefaultBorderColorsForTheme(
    settings.temaWarna,
    settings.modeTampilan,
    settings.customThemeColor
  );
  if (!settings.borderSettings?.useCustom) {
    return defaults;
  }
  return normalizeBorderSettings(
    settings.borderSettings,
    settings.temaWarna,
    settings.modeTampilan,
    settings.customThemeColor
  );
}

export function applyAppTheme(settings: AppSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const preset = resolveEffectiveTheme(settings.temaWarna, settings.customThemeColor);
  const isDark = settings.modeTampilan === 'dark';
  const isLightPrimary = isLightHexColor(preset.primary);

  root.classList.toggle('dark', isDark);
  root.setAttribute('data-theme-mode', settings.modeTampilan);
  root.setAttribute('data-brand-theme', preset.id);
  root.setAttribute('data-light-primary', isLightPrimary ? 'true' : 'false');

  root.style.setProperty('--brand-from', preset.gradientFrom);
  root.style.setProperty('--brand-via', preset.gradientVia);
  root.style.setProperty('--brand-to', preset.gradientTo);
  root.style.setProperty('--brand-primary', preset.primary);
  root.style.setProperty('--brand-primary-hover', preset.primaryHover);
  root.style.setProperty('--brand-accent', preset.accent);
  root.style.setProperty('--brand-btn-text', isLightPrimary ? '#0F172A' : '#FFFFFF');
  root.style.setProperty('--brand-soft-bg', isDark ? 'rgba(30, 41, 59, 0.7)' : preset.softBg);
  root.style.setProperty('--brand-soft-border', isDark ? '#334155' : preset.softBorder);
  root.style.setProperty('--brand-soft-text', isDark ? '#e2e8f0' : preset.softText);
  root.style.setProperty('--brand-ring', preset.ring);
  root.style.setProperty('--brand-login-from', isDark ? '#020617' : preset.loginBgFrom);
  root.style.setProperty('--brand-login-via', isDark ? '#0f172a' : preset.loginBgVia);
  root.style.setProperty('--brand-login-to', isDark ? '#1e293b' : preset.loginBgTo);

  // Sync Tailwind v4 --color-orange-* tokens so all action buttons, active pills, badges & focus rings follow app theme
  (Object.keys(preset.palette) as unknown as Array<keyof ThemePaletteScale>).forEach((shade) => {
    root.style.setProperty(`--color-orange-${shade}`, preset.palette[shade]);
  });

  // Navigator bar custom colors
  const nav = resolveEffectiveNavbarColors(settings);
  const bannerIsLight = isLightHexColor(nav.bannerFrom);
  const tabBarIsLight = isLightHexColor(nav.tabBarBg);
  const activeRgb = hexToRgb(nav.tabActiveBg);
  const activeRing = activeRgb
    ? `rgba(${activeRgb.r}, ${activeRgb.g}, ${activeRgb.b}, 0.35)`
    : preset.ring;

  root.style.setProperty('--nav-banner-from', nav.bannerFrom);
  root.style.setProperty('--nav-banner-to', nav.bannerTo);
  root.style.setProperty('--nav-banner-text', nav.bannerText);
  root.style.setProperty(
    '--nav-banner-chip-bg',
    bannerIsLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(0, 0, 0, 0.2)'
  );
  root.style.setProperty('--nav-tabbar-bg', nav.tabBarBg);
  root.style.setProperty(
    '--nav-tabbar-border',
    tabBarIsLight ? 'rgba(15, 23, 42, 0.09)' : 'rgba(255, 255, 255, 0.1)'
  );
  root.style.setProperty('--nav-tab-text', nav.tabText);
  root.style.setProperty(
    '--nav-tab-hover-bg',
    tabBarIsLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.09)'
  );
  root.style.setProperty('--nav-tab-hover-text', nav.tabActiveBg);
  root.style.setProperty('--nav-tab-active-bg', nav.tabActiveBg);
  root.style.setProperty('--nav-tab-active-text', nav.tabActiveText);
  root.style.setProperty('--nav-tab-active-ring', activeRing);

  // Border state colors
  const border = resolveEffectiveBorderColors(settings);
  const useCustomBorder = Boolean(settings.borderSettings?.useCustom);
  const activeBorderRgb = hexToRgb(border.activeBorder);
  const borderRing = activeBorderRgb
    ? `rgba(${activeBorderRgb.r}, ${activeBorderRgb.g}, ${activeBorderRgb.b}, 0.28)`
    : preset.ring;
  const subtleBorder = mixHex(border.defaultBorder, isDark ? '#0F172A' : '#FFFFFF', 0.45);
  const softActiveBorder = mixHex(border.activeBorder, isDark ? '#0F172A' : '#FFFFFF', 0.55);

  root.setAttribute('data-custom-border', useCustomBorder ? 'true' : 'false');
  root.style.setProperty('--border-state-default', border.defaultBorder);
  root.style.setProperty('--border-state-subtle', subtleBorder);
  root.style.setProperty('--border-state-input', border.inputBorder);
  root.style.setProperty('--border-state-active', border.activeBorder);
  root.style.setProperty('--border-state-soft', softActiveBorder);
  root.style.setProperty('--border-state-ring', borderRing);
}

export function syncDocumentBranding(settings: AppSettings): void {
  if (typeof document === 'undefined') return;
  const namaUsaha = settings.namaUsaha || DEFAULT_BUSINESS_NAME;
  const pageTitle = `My Kasir POS ${namaUsaha}`;
  document.title = pageTitle;

  const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (iconLink && settings.logoUrl) {
    iconLink.href = settings.logoUrl;
  }

  const descContent = `Sistem Kasir POS & Manajemen Multi-Cabang ${namaUsaha}`;
  const metaDesc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (metaDesc) metaDesc.content = descContent;
  const ogTitle = document.querySelector<HTMLMetaElement>('meta[property="og:title"]');
  if (ogTitle) ogTitle.content = pageTitle;
  const ogDesc = document.querySelector<HTMLMetaElement>('meta[property="og:description"]');
  if (ogDesc) ogDesc.content = descContent;
}
