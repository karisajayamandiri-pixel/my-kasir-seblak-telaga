import React from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  // Sembunyikan tombol jika sudah berjalan di mode standalone atau prompt beforeinstallprompt belum tersedia
  if (isInstalled || !isInstallable) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => void install()}
      className="flex items-center gap-1.5 bg-white/20 hover:bg-white/30 text-white px-2.5 py-1.5 rounded-lg font-bold transition cursor-pointer whitespace-nowrap shrink-0"
      title="Instal aplikasi menggunakan beforeinstallprompt"
    >
      <Download className="w-3.5 h-3.5 shrink-0" />
      <span>Instal Aplikasi</span>
    </button>
  );
};
