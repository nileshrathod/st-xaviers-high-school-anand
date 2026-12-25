import { useState } from 'react';
import { resolvePublicAssetUrl } from '../lib/assets';

interface DraftCrestProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Displays the school's institutional crest sourced from the @xaviersgamdi-anand
 * school YouTube channel, with a clean geometric SVG fallback if unavailable.
 */
export function DraftCrest({ className = '', size = 'md' }: DraftCrestProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const px = size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-16 w-16' : 'h-11 w-11';

  if (!imgFailed) {
    return (
      <img
        src={resolvePublicAssetUrl('/assets/school-media/channel-crest.jpg')}
        alt="St. Xavier's High School, Gamdi-Anand crest"
        onError={() => setImgFailed(true)}
        className={`${px} shrink-0 rounded-sm border border-line bg-white object-contain p-0.5 ${className}`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={`${px} shrink-0 ${className}`}
    >
      <path
        d="M8 7H40V25C40 34.2 32.8 40.4 24 43C15.2 40.4 8 34.2 8 25V7Z"
        className="fill-accent/10 stroke-accent"
        strokeWidth="1.75"
      />
      <path
        d="M17 17L31 31M31 17L17 31"
        className="stroke-accent"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
