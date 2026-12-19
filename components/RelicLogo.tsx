export function RelicLogo({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 128 128" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="relic-nav-crest" x1="16" y1="18" x2="108" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A67C60" />
          <stop offset="55%" stopColor="#7A543E" />
          <stop offset="100%" stopColor="#5B3C2B" />
        </linearGradient>
        <linearGradient id="relic-nav-base" x1="20" y1="36" x2="96" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4A3225" />
          <stop offset="100%" stopColor="#241711" />
        </linearGradient>
        <linearGradient id="relic-nav-hook" x1="48" y1="62" x2="104" y2="102" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6B4835" />
          <stop offset="100%" stopColor="#3B261C" />
        </linearGradient>
        <clipPath id="relic-nav-clip">
          <path
            d="M98.5 22.5 C71 21.5 40 27.5 24 44.5 C15.5 53.5 13 62.5 15.5 68.5 C18 74 26 73 29.5 76.5 C32 79 30 82.5 34.5 85 C39 87.5 37.5 92 40.5 97 C45 104.5 57.5 109.5 72.5 104.5 C83 101 92 94.5 98 86.5 C103 80 107.5 71 103 67.5 C99 64.5 91 71 81 76.5 C71.5 81.5 61 81.5 58 76.5 C54.5 71 62 61.5 71.5 56.5 C80.5 52 90 52 95.5 48 C100.5 44.5 103 28 101.5 24 C101 22.8 99.8 22.5 98.5 22.5 Z M40.5 56 C35.5 55.5 32.5 50.5 35.5 45.5 C38.5 40.5 46.5 38.5 51.5 42.5 C55 45.5 52 50 48 53 C45 55.2 42.8 56.2 40.5 56 Z"
            fillRule="evenodd"
          />
        </clipPath>
      </defs>
      <g clipPath="url(#relic-nav-clip)">
        <rect x="0" y="0" width="128" height="128" fill="url(#relic-nav-base)" />
        <path
          d="M10 18 L110 16 L108 54 C84 52 64 56 46 66 C34 72 22 72 10 68 Z"
          fill="url(#relic-nav-crest)"
        />
        <path
          d="M52 56 C66 44 86 44 108 48 L112 114 L38 114 C44 92 48 70 52 56 Z"
          fill="url(#relic-nav-hook)"
          opacity="0.92"
        />
        <path
          d="M48 64 C62 52 84 48 106 49"
          stroke="#C59D82"
          strokeOpacity="0.38"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
