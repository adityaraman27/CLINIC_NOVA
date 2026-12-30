import { Link } from 'react-router-dom';

interface BrandMarkProps {
  to?: string;
  subtitle?: string;
}

export function BrandMark({ to = '/', subtitle }: BrandMarkProps) {
  return (
    <Link to={to} className="flex items-center gap-2.5 shrink-0">
      <div className="w-9 h-9 rounded bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
        <span className="material-symbols-outlined text-[20px]">local_hospital</span>
      </div>
      <div className="min-w-0">
        <span className="font-headline text-title-lg text-light-on-surface block leading-tight whitespace-nowrap">
          ClinicNova
        </span>
        {subtitle && (
          <span className="font-label text-label-sm text-light-on-surface-variant block leading-tight whitespace-nowrap">
            {subtitle}
          </span>
        )}
      </div>
    </Link>
  );
}
