import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  darkText?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showSubtitle = false,
  darkText = true,
}) => {
  const iconDim = size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-14 h-14' : 'w-10 h-10';
  const titleClass =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className="flex items-center gap-3 shrink-0">
      <div
        className={`${iconDim} shrink-0 rounded-xl overflow-hidden flex items-center justify-center ${
          darkText ? 'bg-white border border-slate-200 p-0.5' : 'bg-white p-1'
        }`}
      >
        <img
          src="/assets/aistudio/LOGO_SDN_2_SOOKA_95caa87a.png"
          alt="Logo UJIAN CERDAS SDN 2 Sooka"
          className="w-full h-full object-contain"
        />
      </div>
      <div className="min-w-0">
        <span
          className={`block font-bold tracking-tight leading-tight whitespace-nowrap ${titleClass} ${
            darkText ? 'text-[#0F294A]' : 'text-white'
          }`}
        >
          UJIAN CERDAS
        </span>
        {showSubtitle && (
          <span
            className={`block text-xs leading-tight whitespace-nowrap ${
              darkText ? 'text-slate-500' : 'text-blue-200'
            }`}
          >
            Sistem Ujian Online Sekolah
          </span>
        )}
      </div>
    </div>
  );
};
