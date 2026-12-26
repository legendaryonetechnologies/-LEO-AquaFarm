import { useState } from 'react';
import { Waves } from 'lucide-react';

interface BrandLogoProps {
  logoUrl: string;
  productName?: string;
  compact?: boolean;
  darkSurface?: boolean;
}

export function BrandLogo({ logoUrl, productName = 'LEO AquaFarm', compact = false, darkSurface = false }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
            darkSurface ? 'bg-seagreen-500/20 text-seagreen-300 border border-seagreen-400/30' : 'bg-lagoon-900 text-seagreen-300'
          }`}
        >
          <Waves className="h-5 w-5" />
        </div>
        {!compact && (
          <div className="min-w-0">
            <div className={`truncate text-sm font-bold tracking-tight ${darkSurface ? 'text-white' : 'text-lagoon-950 dark:text-white'}`}>
              {productName}
            </div>
            <div className={`truncate text-[11px] ${darkSurface ? 'text-lagoon-200' : 'text-slate-500 dark:text-slate-400'}`}>
              Legendary One
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1 shadow-sm ring-1 ring-slate-200/60">
        <img
          src={logoUrl}
          alt="Legendary One logo"
          className="h-full w-full object-contain"
          onError={() => setImgFailed(true)}
        />
      </div>
      {!compact && (
        <div className="min-w-0">
          <div className={`truncate text-sm font-bold tracking-tight ${darkSurface ? 'text-white' : 'text-lagoon-950 dark:text-white'}`}>
            {productName}
          </div>
          <div className={`truncate text-[11px] ${darkSurface ? 'text-lagoon-200' : 'text-slate-500 dark:text-slate-400'}`}>
            Powered by Legendary One
          </div>
        </div>
      )}
    </div>
  );
}
