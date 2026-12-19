'use client';

import type { CSSProperties } from 'react';
import type { RelicAsset } from '@shared/relic.mjs';

interface ObsidianRelicStoneProps {
  amount?: number;
  asset?: RelicAsset;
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

function getTierPalette(amount: number, asset: RelicAsset = 'SOL'): TierPalette {
  // Normalize to USD-equivalent visual tiers: SOL (~$100 scale) vs USDC ($1 scale)
  const usdScore = asset === 'USDC' ? amount : amount * 100;

  if (usdScore >= 250) {
    return {
      deep: '#6B4205',
      mid: '#C7891A',
      bright: '#F4C64E',
      highlight: '#FFF5C4',
      glow: 'rgba(244, 198, 78, 0.5)',
      crack: '#FFFBE0',
    };
  }
  if (usdScore >= 50) {
    return {
      deep: '#5C1120',
      mid: '#B52F45',
      bright: '#E35E73',
      highlight: '#FFD2D9',
      glow: 'rgba(227, 94, 115, 0.42)',
      crack: '#FFE8EC',
    };
  }
  if (usdScore >= 10) {
    return {
      deep: '#542B16',
      mid: '#9E5831',
      bright: '#D1895B',
      highlight: '#F8DFC9',
      glow: 'rgba(209, 137, 91, 0.4)',
      crack: '#FFF2E3',
    };
  }
  if (usdScore >= 1) {
    return {
      deep: '#3D1D8F',
      mid: '#7344DF',
      bright: '#AC88FF',
      highlight: '#EAE0FF',
      glow: 'rgba(140, 92, 245, 0.44)',
      crack: '#F6F1FF',
    };
  }
  return {
    deep: '#2E2A28',
    mid: '#5B5550',
    bright: '#98908A',
    highlight: '#E7E2DD',
    glow: 'rgba(120, 112, 106, 0.34)',
    crack: '#FAF7F4',
  };
}

const SHARDS = [
  { points: '76,48 84,42 82,56', sx: '-34px', sy: '-36px', sr: '-55deg' },
  { points: '88,44 98,52 86,58', sx: '36px', sy: '-34px', sr: '62deg' },
  { points: '54,82 64,74 62,90', sx: '-44px', sy: '-6px', sr: '-80deg' },
  { points: '98,84 110,78 104,94', sx: '46px', sy: '-4px', sr: '78deg' },
  { points: '68,108 78,102 74,116', sx: '-28px', sy: '38px', sr: '-45deg' },
  { points: '88,106 98,112 86,118', sx: '32px', sy: '36px', sr: '52deg' },
];

export function ObsidianRelicStone({
  amount = 0,
  asset = 'SOL',
  crackStage = 0,
  size = 'lg',
  shaking = false,
}: ObsidianRelicStoneProps) {
  const palette = getTierPalette(amount, asset);
  const dim = size === 'sm' ? 'h-12 w-12' : size === 'md' ? 'h-24 w-24' : 'h-40 w-40';
  const isBroken = crackStage === 3;

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${dim} ${
        shaking ? 'animate-[relicShake_340ms_cubic-bezier(0.36,0.07,0.19,0.97)]' : ''
      } ${isBroken ? 'animate-[relicBurst_520ms_cubic-bezier(0.22,1,0.36,1)]' : ''}`}
    >
      {/* Ambient crystal core aura that intensifies per crack stage */}
      <div
        className="pointer-events-none absolute inset-1 rounded-full blur-2xl transition-all duration-300"
        style={{
          background: palette.glow,
          opacity: crackStage === 0 ? 0.65 : crackStage === 1 ? 0.8 : crackStage === 2 ? 0.96 : 1,
          transform:
            crackStage === 0
              ? 'scale(0.92)'
              : crackStage === 1
                ? 'scale(1.06)'
                : crackStage === 2
                  ? 'scale(1.22)'
                  : 'scale(1.36)',
        }}
      />

      {/* Radial fracture shockwave ring on crack & shatter */}
      {crackStage >= 1 && (
        <div
          key={`ring-${crackStage}`}
          className="pointer-events-none absolute inset-3 rounded-full border transition-all duration-300"
          style={{
            borderColor: palette.highlight,
            opacity: isBroken ? 0.55 : crackStage === 2 ? 0.42 : 0.25,
            transform: isBroken ? 'scale(1.18)' : crackStage === 2 ? 'scale(1.06)' : 'scale(0.96)',
          }}
        />
      )}

      <svg
        viewBox="0 0 160 160"
        fill="none"
        className="relative z-10 h-full w-full overflow-visible"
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
          <radialGradient id={`coreBloom-${size}-${palette.deep}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
            <stop offset="45%" stopColor={palette.highlight} stopOpacity="0.85" />
            <stop offset="100%" stopColor={palette.bright} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Inner Crystal Bloom on Shatter */}
        {isBroken && (
          <circle
            cx="80"
            cy="82"
            r="38"
            fill={`url(#coreBloom-${size}-${palette.deep})`}
            style={{
              transformOrigin: '80px 82px',
              animation: 'relicHaloPulse 520ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
            }}
          />
        )}

        {/* Left Split Half */}
        <g
          style={{
            transform: isBroken
              ? 'translate(-16px, -6px) rotate(-13deg)'
              : crackStage === 2
                ? 'translate(-2px, -1px) rotate(-1.5deg)'
                : 'none',
            transformOrigin: '60px 90px',
            transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <path
            d="M84 10L40 34L28 74L60 98L82 54L84 10Z"
            fill={`url(#facetTop-${size}-${palette.deep})`}
          />
          <path
            d="M28 74L18 106L46 140L60 98L28 74Z"
            fill={`url(#facetBase-${size}-${palette.deep})`}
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
        </g>

        {/* Right Split Half */}
        <g
          style={{
            transform: isBroken
              ? 'translate(16px, 4px) rotate(13deg)'
              : crackStage === 2
                ? 'translate(2px, 1px) rotate(1.5deg)'
                : 'none',
            transformOrigin: '100px 90px',
            transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <path
            d="M84 10L116 42L138 96L108 144L60 98L82 54L84 10Z"
            fill={`url(#facetRight-${size}-${palette.deep})`}
          />
          <path
            d="M84 10L82 54L60 98L108 144"
            stroke={palette.highlight}
            strokeWidth="1.4"
            strokeOpacity="0.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M92 66C101 76 112 91 119 104"
            stroke={palette.deep}
            strokeWidth="1.2"
            strokeOpacity="0.22"
            strokeLinecap="round"
          />
        </g>

        {/* Bottom Base Wedge drops gently on shatter */}
        <g
          style={{
            transform: isBroken ? 'translate(0px, 12px) scale(0.95)' : 'none',
            transformOrigin: '76px 128px',
            transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <path d="M60 98L108 144L46 140L60 98Z" fill={palette.deep} />
        </g>

        {/* Crack Stage 1: Primary Glowing Fissure */}
        {crackStage >= 1 && !isBroken && (
          <g style={{ animation: 'relicCrackFlash 280ms ease-out forwards' }}>
            <path
              d="M80 28L72 52L84 68L68 92L73 110"
              stroke={palette.highlight}
              strokeWidth="4.4"
              strokeOpacity="0.32"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M80 28L72 52L84 68L68 92L73 110"
              stroke={palette.crack}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Crack Stage 2: Deep Branching Crystal Fractures */}
        {crackStage >= 2 && !isBroken && (
          <g style={{ animation: 'relicCrackFlash 280ms ease-out forwards' }}>
            <path
              d="M72 52L48 68L36 86M84 68L110 78L124 98M68 92L46 116L38 130M73 110L88 128L96 140"
              stroke={palette.highlight}
              strokeWidth="4.2"
              strokeOpacity="0.32"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M72 52L48 68L36 86M84 68L110 78L124 98M68 92L46 116L38 130M73 110L88 128L96 140"
              stroke={palette.crack}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Flying Crystal Shards on Stage 3 Shatter */}
        {isBroken &&
          SHARDS.map((shard, idx) => (
            <polygon
              key={idx}
              points={shard.points}
              fill={idx % 2 === 0 ? palette.highlight : palette.bright}
              style={
                {
                  '--sx': shard.sx,
                  '--sy': shard.sy,
                  '--sr': shard.sr,
                  transformOrigin: '80px 80px',
                  animation: `relicShardOut 620ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 24}ms forwards`,
                } as CSSProperties
              }
            />
          ))}
      </svg>
    </div>
  );
}
