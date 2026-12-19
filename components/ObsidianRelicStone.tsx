'use client';

interface ObsidianRelicStoneProps {
  amountEth: number;
  crackStage?: 0 | 1 | 2 | 3;
  size?: 'sm' | 'md' | 'lg';
  shaking?: boolean;
}

interface TierPalette {
  deep: string;
  mid: string;
  bright: string;
  highlight: string;
  glow: string;
  crack: string;
}

function getTierPalette(amountEth: number): TierPalette {
  if (amountEth >= 0.25) {
    return {
      deep: '#6B4205',
      mid: '#C7891A',
      bright: '#F4C64E',
      highlight: '#FFF5C4',
      glow: 'rgba(244, 198, 78, 0.45)',
      crack: '#FFF8D6',
    };
  }
  if (amountEth >= 0.05) {
    return {
      deep: '#5C1120',
      mid: '#B52F45',
      bright: '#E35E73',
      highlight: '#FFD2D9',
      glow: 'rgba(227, 94, 115, 0.38)',
      crack: '#FFE5EA',
    };
  }
  if (amountEth >= 0.01) {
    return {
      deep: '#542B16',
      mid: '#9E5831',
      bright: '#D1895B',
      highlight: '#F8DFC9',
      glow: 'rgba(209, 137, 91, 0.36)',
      crack: '#FFF0DF',
    };
  }
  if (amountEth >= 0.001) {
    return {
      deep: '#3D1D8F',
      mid: '#7344DF',
      bright: '#AC88FF',
      highlight: '#EAE0FF',
      glow: 'rgba(140, 92, 245, 0.40)',
      crack: '#F4EEFF',
    };
  }
  return {
    deep: '#2E2A28',
    mid: '#5B5550',
    bright: '#98908A',
    highlight: '#E7E2DD',
    glow: 'rgba(120, 112, 106, 0.30)',
    crack: '#FAF7F4',
  };
}

export function ObsidianRelicStone({
  amountEth,
  crackStage = 0,
  size = 'lg',
  shaking = false,
}: ObsidianRelicStoneProps) {
  const palette = getTierPalette(amountEth);
  const dim = size === 'sm' ? 'h-12 w-12' : size === 'md' ? 'h-24 w-24' : 'h-40 w-40';
  const isBroken = crackStage === 3;

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${dim} ${
        shaking ? 'animate-[relicShake_320ms_ease-in-out]' : ''
      } ${isBroken ? 'animate-[relicBurst_480ms_cubic-bezier(0.22,1,0.36,1)]' : ''}`}
    >
      {/* Ambient crystal glow */}
      <div
        className="pointer-events-none absolute inset-2 rounded-full blur-2xl transition-all duration-300"
        style={{
          background: palette.glow,
          transform: crackStage >= 2 ? 'scale(1.25)' : 'scale(0.95)',
        }}
      />

      <svg
        viewBox="0 0 160 160"
        fill="none"
        className="relative z-10 h-full w-full drop-shadow-[0_14px_24px_rgba(20,16,14,0.22)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`facetTop-${size}-${palette.deep}`} x1="28" y1="12" x2="96" y2="110" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.highlight} />
            <stop offset="100%" stopColor={palette.bright} />
          </linearGradient>
          <linearGradient id={`facetRight-${size}-${palette.deep}`} x1="86" y1="10" x2="136" y2="140" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.bright} />
            <stop offset="100%" stopColor={palette.mid} />
          </linearGradient>
          <linearGradient id={`facetBase-${size}-${palette.deep}`} x1="24" y1="68" x2="122" y2="148" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.mid} />
            <stop offset="100%" stopColor={palette.deep} />
          </linearGradient>
        </defs>

        {/* Left Split Half */}
        <g
          style={{
            transform: isBroken ? 'translate(-12px, -6px) rotate(-9deg)' : 'none',
            transformOrigin: '60px 90px',
            transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Upper Left Highlight Facet (Obsidian-inspired crystal shape) */}
          <path
            d="M84 10L40 34L28 74L60 98L82 54L84 10Z"
            fill={`url(#facetTop-${size}-${palette.deep})`}
          />
          {/* Lower Left Deep Facet */}
          <path
            d="M28 74L18 106L46 140L60 98L28 74Z"
            fill={`url(#facetBase-${size}-${palette.deep})`}
          />
        </g>

        {/* Right Split Half */}
        <g
          style={{
            transform: isBroken ? 'translate(13px, 5px) rotate(10deg)' : 'none',
            transformOrigin: '100px 90px',
            transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Right Mid-Bright Curved Facet */}
          <path
            d="M84 10L116 42L138 96L108 144L60 98L82 54L84 10Z"
            fill={`url(#facetRight-${size}-${palette.deep})`}
          />
          {/* Bottom Core Facet */}
          <path
            d="M60 98L108 144L46 140L60 98Z"
            fill={palette.deep}
          />
          {/* Fine Stone Ridges & Specular Edge */}
          <path
            d="M84 10L82 54L60 98L108 144"
            stroke={palette.highlight}
            strokeWidth="1.4"
            strokeOpacity="0.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M28 74L60 98"
            stroke={palette.highlight}
            strokeWidth="1.2"
            strokeOpacity="0.45"
            strokeLinecap="round"
          />
          <path
            d="M46 46C55 41 64 38 72 34"
            stroke={palette.highlight}
            strokeWidth="1.1"
            strokeOpacity="0.35"
            strokeLinecap="round"
          />
          <path
            d="M92 66C101 76 112 91 119 104"
            stroke={palette.deep}
            strokeWidth="1.2"
            strokeOpacity="0.22"
            strokeLinecap="round"
          />
        </g>

        {/* Crack Stage 1 */}
        {crackStage >= 1 && !isBroken && (
          <path
            d="M78 36L70 58L82 72L66 94"
            stroke={palette.crack}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Crack Stage 2 */}
        {crackStage >= 2 && !isBroken && (
          <>
            <path
              d="M70 58L46 72L38 86"
              stroke={palette.crack}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M82 72L108 82L122 98"
              stroke={palette.crack}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M66 94L62 122L72 136"
              stroke={palette.crack}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {/* Shatter Core Light on Open */}
        {isBroken && (
          <circle cx="80" cy="84" r="18" fill={palette.highlight} opacity="0.88" />
        )}
      </svg>
    </div>
  );
}
