import { useState } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  className?: string;
  rounded?: 'full' | 'md';
  tone?: 'blue' | 'teal';
}

export function Avatar({
  src,
  name,
  className = 'w-9 h-9',
  rounded = 'full',
  tone = 'blue',
}: AvatarProps) {
  const [failed, setFailed] = useState(false);

  const initials = name
    .replace(/^Dr\.\s*/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const roundClass = rounded === 'full' ? 'rounded-full' : 'rounded-md';
  const toneClass =
    tone === 'teal'
      ? 'bg-light-secondary-container text-light-on-secondary-container'
      : 'bg-light-primary-container text-light-on-primary-container';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} ${roundClass} object-cover shrink-0`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${className} ${roundClass} ${toneClass} flex items-center justify-center font-label text-label-lg font-semibold shrink-0 select-none`}
    >
      {initials || 'CN'}
    </div>
  );
}
