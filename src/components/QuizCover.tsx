import { useState } from 'react';

const COVER_IMAGE_MAP: Record<string, string> = {
  indian_history: '/src/assets/images/track_upsc_exam_1796569290508.jpg',
  upsc_track: '/src/assets/images/track_upsc_exam_1796569290508.jpg',
  science_space: '/src/assets/images/quiz_science_space_1796405615496.jpg',
  economics_finance: '/src/assets/images/track_banking_exam_1796569290190.jpg',
  banking_track: '/src/assets/images/track_banking_exam_1796569290190.jpg',
  web_engineering: '/src/assets/images/quiz_web_engineering_1796405617388.jpg',
};

export const COVER_OPTIONS = [
  { key: 'economics_finance', label: 'Banking & Finance Track Illustration' },
  { key: 'indian_history', label: 'UPSC & Governance Illustration' },
  { key: 'science_space', label: 'Orbital Astrolabe Illustration' },
  { key: 'web_engineering', label: 'Isometric Systems Illustration' },
  { key: 'motif_geo', label: 'Topographic Meridian Graphic' },
  { key: 'motif_logic', label: 'Geometric Ratio Grid Graphic' },
  { key: 'motif_general', label: 'Editorial Monograph Graphic' },
] as const;

interface QuizCoverProps {
  coverKey: string;
  title: string;
  category?: string;
  className?: string;
}

export function QuizCover({ coverKey, title, category, className = '' }: QuizCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const imageSrc = COVER_IMAGE_MAP[coverKey];

  if (imageSrc && !imgFailed) {
    return (
      <div className={`relative aspect-[4/3] w-full overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={imageSrc}
          alt={`Editorial illustration for ${title}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  // Bespoke inline SVG editorial compositions for additional quizzes & resilient fallbacks
  const variant =
    coverKey === 'motif_geo' || category === 'Geography'
      ? 'geo'
      : coverKey === 'motif_logic' || category === 'Aptitude'
      ? 'logic'
      : 'general';

  return (
    <div
      className={`relative aspect-[4/3] w-full overflow-hidden ${
        variant === 'geo'
          ? 'bg-[#0F172A]'
          : variant === 'logic'
          ? 'bg-[#1E293B]'
          : 'bg-[#172554]'
      } ${className}`}
      aria-label={`Editorial geometric cover for ${title}`}
    >
      {variant === 'geo' && (
        <svg viewBox="0 0 400 300" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="geoGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#1E3A5F" />
            </linearGradient>
          </defs>
          <rect width="400" height="300" fill="url(#geoGrad)" />
          <g stroke="#60A5FA" strokeOpacity="0.22" fill="none" strokeWidth="1">
            <circle cx="200" cy="150" r="115" />
            <circle cx="200" cy="150" r="85" />
            <circle cx="200" cy="150" r="55" />
            <ellipse cx="200" cy="150" rx="115" ry="44" />
            <ellipse cx="200" cy="150" rx="52" ry="115" />
            <line x1="60" y1="150" x2="340" y2="150" />
            <line x1="200" y1="20" x2="200" y2="280" />
          </g>
          <path
            d="M40 230 Q120 175 190 205 T360 170"
            stroke="#93C5FD"
            strokeOpacity="0.6"
            strokeWidth="1.75"
            fill="none"
          />
          <path
            d="M40 250 Q140 200 220 225 T360 195"
            stroke="#38BDF8"
            strokeOpacity="0.35"
            strokeWidth="1.25"
            fill="none"
          />
          <circle cx="200" cy="150" r="4" fill="#F8FAFC" />
          <circle cx="268" cy="112" r="3" fill="#60A5FA" />
          <circle cx="132" cy="188" r="3" fill="#60A5FA" />
        </svg>
      )}

      {variant === 'logic' && (
        <svg viewBox="0 0 400 300" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <rect width="400" height="300" fill="#1E293B" />
          <g stroke="#CBD5E1" strokeOpacity="0.14" strokeWidth="1">
            {Array.from({ length: 11 }).map((_, i) => (
              <line key={`v-${i}`} x1={i * 40} y1="0" x2={i * 40} y2="300" />
            ))}
            {Array.from({ length: 8 }).map((_, i) => (
              <line key={`h-${i}`} x1="0" y1={i * 40} x2="400" y2={i * 40} />
            ))}
          </g>
          <rect
            x="96"
            y="54"
            width="120"
            height="120"
            fill="none"
            stroke="#93C5FD"
            strokeWidth="1.5"
            strokeOpacity="0.8"
          />
          <rect
            x="216"
            y="54"
            width="74"
            height="74"
            fill="#1D4ED8"
            fillOpacity="0.22"
            stroke="#60A5FA"
            strokeWidth="1.5"
          />
          <rect
            x="216"
            y="128"
            width="46"
            height="46"
            fill="none"
            stroke="#E2E8F0"
            strokeOpacity="0.55"
            strokeWidth="1.25"
          />
          <path
            d="M96 174 A120 120 0 0 1 216 54 A74 74 0 0 1 290 128 A46 46 0 0 1 244 174"
            fill="none"
            stroke="#F8FAFC"
            strokeWidth="2"
          />
          <line
            x1="96"
            y1="224"
            x2="304"
            y2="224"
            stroke="#64748B"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <circle cx="216" cy="54" r="3.5" fill="#F8FAFC" />
          <circle cx="290" cy="128" r="3.5" fill="#60A5FA" />
        </svg>
      )}

      {variant === 'general' && (
        <svg viewBox="0 0 400 300" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <rect width="400" height="300" fill="#0F172A" />
          <g stroke="#94A3B8" strokeOpacity="0.18" fill="none" strokeWidth="1">
            <rect x="44" y="38" width="312" height="224" />
            <rect x="74" y="68" width="252" height="164" />
            <line x1="44" y1="38" x2="356" y2="262" />
            <line x1="356" y1="38" x2="44" y2="262" />
          </g>
          <polygon
            points="200,72 274,150 200,228 126,150"
            fill="#1D4ED8"
            fillOpacity="0.24"
            stroke="#93C5FD"
            strokeWidth="1.75"
          />
          <circle cx="200" cy="150" r="24" fill="none" stroke="#F8FAFC" strokeWidth="1.5" />
        </svg>
      )}
    </div>
  );
}
