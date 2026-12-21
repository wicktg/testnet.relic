import type { SVGProps } from 'react';
import type { RelicAsset } from '@shared/relic.mjs';

type IconProps = SVGProps<SVGSVGElement> & { className?: string };

export function SolSymbol({ className = 'h-4 w-4', ...rest }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...rest}>
      <path d="M5.4 7.4C5.7 7.1 6.1 6.9 6.6 6.9H19.4C19.8 6.9 20.1 7.4 19.8 7.8L17.4 10.3C17.1 10.6 16.7 10.8 16.2 10.8H3.4C3 10.8 2.7 10.3 3 9.9L5.4 7.4Z" />
      <path d="M3.4 11.4H16.2C16.7 11.4 17.1 11.6 17.4 11.9L19.8 14.4C20.1 14.8 19.8 15.3 19.4 15.3H6.6C6.1 15.3 5.7 15.1 5.4 14.8L3 12.3C2.7 11.9 3 11.4 3.4 11.4Z" opacity="0.72" />
      <path d="M5.4 15.9C5.7 15.6 6.1 15.4 6.6 15.4H19.4C19.8 15.4 20.1 15.9 19.8 16.3L17.4 18.8C17.1 19.1 16.7 19.3 16.2 19.3H3.4C3 19.3 2.7 18.8 3 18.4L5.4 15.9Z" />
    </svg>
  );
}

export function AssetSymbol({
  asset: _asset = 'SOL',
  className = 'h-4 w-4',
  ...rest
}: IconProps & { asset?: RelicAsset }) {
  return <SolSymbol className={className} {...rest} />;
}

export function RelicSendIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.5" y="2.5" width="19" height="19" rx="6.5" fill="#F2EAE1" />
      <path
        d="M7.5 16.5L16.2 7.8M16.2 7.8H9.5M16.2 7.8V14.5"
        stroke="#593A29"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RelicLockIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M8.2 10.4V8.1C8.2 5.95 9.9 4.2 12 4.2C14.1 4.2 15.8 5.95 15.8 8.1V10.4"
        stroke="#4A3022"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M6.4 9.8H17.6L19.2 12.2V18.2L17.2 20.4H6.8L4.8 18.2V12.2L6.4 9.8Z"
        fill="#593A29"
      />
      <path
        d="M6.4 9.8H12V20.4H6.8L4.8 18.2V12.2L6.4 9.8Z"
        fill="#7A543E"
        opacity="0.45"
      />
      <path
        d="M12 13L13.4 14.3L12.7 15.4V17.4H11.3V15.4L10.6 14.3L12 13Z"
        fill="#FAF8F5"
      />
    </svg>
  );
}

export function RelicUnlockIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M8.2 10.4V7.9C8.2 5.75 9.9 4 12 4C13.8 4 15.3 5.2 15.7 6.8"
        stroke="#4A3022"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M6.4 9.8H17.6L19.2 12.2V18.2L17.2 20.4H6.8L4.8 18.2V12.2L6.4 9.8Z"
        fill="#593A29"
      />
      <path
        d="M6.4 9.8H12V20.4H6.8L4.8 18.2V12.2L6.4 9.8Z"
        fill="#7A543E"
        opacity="0.45"
      />
      <path
        d="M12 13.4L13.3 14.7L12 16L10.7 14.7L12 13.4Z"
        fill="#FAF8F5"
      />
    </svg>
  );
}

export function RelicReceiveIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.5" y="2.5" width="19" height="19" rx="6.5" fill="#EFEBE6" />
      <path
        d="M16.5 7.5L7.8 16.2M7.8 16.2H14.5M7.8 16.2V9.5"
        stroke="#2C221D"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RelicCrystalNavIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2.4L18.6 8.2L17.4 17.8L11.4 21.6L5.4 16.2L6.8 6.8L12 2.4Z" fill="#593A29" />
      <path d="M12 2.4L12.6 12.2L6.8 6.8L12 2.4Z" fill="#C69D7E" opacity="0.72" />
      <path d="M12.6 12.2L18.6 8.2L17.4 17.8L11.4 21.6L12.6 12.2Z" fill="#3B2418" opacity="0.65" />
    </svg>
  );
}

export function RelicGearIcon({ className = 'h-4.5 w-4.5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M10.4 3.2H13.6L14.2 5.4C14.8 5.6 15.4 5.9 15.9 6.3L18 5.5L19.6 8.3L17.9 9.8C18 10.5 18 11.2 17.9 11.9L19.6 13.4L18 16.2L15.9 15.4C15.4 15.8 14.8 16.1 14.2 16.3L13.6 18.5H10.4L9.8 16.3C9.2 16.1 8.6 15.8 8.1 15.4L6 16.2L4.4 13.4L6.1 11.9C6 11.2 6 10.5 6.1 9.8L4.4 8.3L6 5.5L8.1 6.3C8.6 5.9 9.2 5.6 9.8 5.4L10.4 3.2Z"
        transform="translate(0 1.2)"
        fill="#4A3022"
      />
      <circle cx="12" cy="12" r="3" fill="#FAF8F5" />
    </svg>
  );
}

export function RelicBellSolidIcon({ className = 'h-4.5 w-4.5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3.8C8.9 3.8 6.5 6.2 6.5 9.3V13.2L4.8 16C4.5 16.5 4.85 17.1 5.45 17.1H18.55C19.15 17.1 19.5 16.5 19.2 16L17.5 13.2V9.3C17.5 6.2 15.1 3.8 12 3.8Z"
        fill="#4A3022"
      />
      <path
        d="M9.8 18.6C10.25 19.65 11.05 20.2 12 20.2C12.95 20.2 13.75 19.65 14.2 18.6H9.8Z"
        fill="#7A543E"
      />
    </svg>
  );
}

export function RelicShieldSolidIcon({ className = 'h-4.5 w-4.5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2.8L19.4 6V11.8C19.4 16.4 16.25 20.15 12 21.6C7.75 20.15 4.6 16.4 4.6 11.8V6L12 2.8Z"
        fill="#593A29"
      />
      <path
        d="M9.1 12.1L11.1 14.1L15.1 9.9"
        stroke="#FAF8F5"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RelicKeySolidIcon({ className = 'h-4.5 w-4.5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="8.5" cy="12" r="4.5" fill="#593A29" />
      <circle cx="8.5" cy="12" r="1.7" fill="#FAF8F5" />
      <path
        d="M12.5 11H20.2V13.6H18.4V15.4H16.2V13.6H12.5V11Z"
        fill="#593A29"
      />
    </svg>
  );
}

export function RelicPasscodeSolidIcon({ className = 'h-4.5 w-4.5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="5.5" width="17" height="13" rx="4" fill="#4A3022" />
      <circle cx="8" cy="12" r="1.4" fill="#F3E6D8" />
      <circle cx="12" cy="12" r="1.4" fill="#F3E6D8" />
      <circle cx="16" cy="12" r="1.4" fill="#F3E6D8" />
    </svg>
  );
}

export function RelicNetworkStoneIcon({ className = 'h-4.5 w-4.5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.8" fill="#4A3022" />
      <ellipse cx="12" cy="12" rx="4" ry="8.4" stroke="#EED8B8" strokeWidth="1.5" />
      <path d="M3.6 12H20.4" stroke="#EED8B8" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="2.1" fill="#FAF8F5" />
    </svg>
  );
}

export function RelicPendingBadgeIcon({ className = 'h-4.5 w-4.5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2.6L19.6 7V17L12 21.4L4.4 17V7L12 2.6Z" fill="#593A29" />
      <path
        d="M12 7.8V12.2L15 14"
        stroke="#FAF8F5"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function UsernameVerifiedTick({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-label="Username verified">
      <path d="M10 1.5L16.5 4.8L17.8 11.4L13.4 17.2H6.6L2.2 11.4L3.5 4.8L10 1.5Z" fill="#593A29" />
      <path
        d="M6.7 10.2L9 12.5L13.6 7.8"
        stroke="#FAF8F5"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ActivityReceivedStoneIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2.6L19.6 7V17L12 21.4L4.4 17V7L12 2.6Z" fill="#2A2421" />
      <path
        d="M14.8 9.2L9.2 14.8M9.2 14.8H13.8M9.2 14.8V10.2"
        stroke="#F6EFE6"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RelicSeedPillIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="4.2" width="17" height="15.6" rx="4.2" fill="#593A29" />
      <rect x="6.5" y="7.8" width="4.8" height="2.2" rx="1.1" fill="#FAF8F5" />
      <rect x="12.7" y="7.8" width="4.8" height="2.2" rx="1.1" fill="#E8D2BC" />
      <rect x="6.5" y="11.2" width="4.8" height="2.2" rx="1.1" fill="#E8D2BC" />
      <rect x="12.7" y="11.2" width="4.8" height="2.2" rx="1.1" fill="#FAF8F5" />
      <rect x="6.5" y="14.6" width="11" height="2.2" rx="1.1" fill="#FAF8F5" opacity="0.88" />
    </svg>
  );
}

export function RelicBackArrowIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M12.4 4.6L7 10L12.4 15.4"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RelicChevronRightIcon({ className = 'h-4.5 w-4.5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="16" height="16" rx="5.5" fill="#F2EAE1" />
      <path
        d="M8.5 6.4L12.1 10L8.5 13.6"
        stroke="#593A29"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RelicChevronForwardIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M7.6 4.8L13 10L7.6 15.2"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RelicChevronDownIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M5.2 7.6L10 12.6L14.8 7.6"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RelicTrashIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M4.2 5.8H15.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M7.6 5.8V4.2C7.6 3.5 8.1 3 8.8 3H11.2C11.9 3 12.4 3.5 12.4 4.2V5.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M5.6 5.8L6.4 15.2C6.5 16.2 7.3 17 8.3 17H11.7C12.7 17 13.5 16.2 13.6 15.2L14.4 5.8"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RelicBackspaceIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M9.4 6.2H18.5C19.6 6.2 20.5 7.1 20.5 8.2V15.8C20.5 16.9 19.6 17.8 18.5 17.8H9.4C8.7 17.8 8.1 17.5 7.7 17L3.8 12L7.7 7C8.1 6.5 8.7 6.2 9.4 6.2Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M12.2 10L16 14M16 10L12.2 14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function RelicEyeOpenIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M2.5 10C4.2 6.8 6.9 5.2 10 5.2C13.1 5.2 15.8 6.8 17.5 10C15.8 13.2 13.1 14.8 10 14.8C6.9 14.8 4.2 13.2 2.5 10Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="10" cy="10" r="2.3" fill="currentColor" />
    </svg>
  );
}

export function RelicEyeClosedIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M3.2 10.6C5 13.1 7.3 14.2 10 14.2C12.7 14.2 15 13.1 16.8 10.6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M4.2 4.2L15.8 15.8"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function RelicCopyIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="7" y="7" width="9.5" height="9.5" rx="2.6" fill="currentColor" />
      <path
        d="M12.5 4.8V4.4C12.5 3.6 11.9 3 11.1 3H4.4C3.6 3 3 3.6 3 4.4V11.1C3 11.9 3.6 12.5 4.4 12.5H4.8"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function RelicCheckIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M4.6 10.4L8.3 14.1L15.4 6.2"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RelicCloseIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M5.4 5.4L14.6 14.6M14.6 5.4L5.4 14.6"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function RelicConfirmedSealIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M14 2.4L23.6 7.8L24.8 18.8L14 25.6L3.2 18.8L4.4 7.8L14 2.4Z" fill="#593A29" />
      <path d="M14 2.4L14 14L4.4 7.8L14 2.4Z" fill="#8C624A" opacity="0.55" />
      <path d="M14 14L24.8 18.8L14 25.6L14 14Z" fill="#3B2418" opacity="0.65" />
      <path
        d="M9.6 14.3L12.6 17.3L18.8 10.9"
        stroke="#FAF8F5"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RelicExternalArrowIcon({ className = 'h-3 w-3' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4.5 11.5L11.5 4.5M11.5 4.5H6.2M11.5 4.5V9.8"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RelicFingerprintIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3.2C7.4 3.2 3.8 6.8 3.8 11.4V14.2"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path
        d="M20.2 14.2V11.4C20.2 8.1 18.3 5.2 15.5 3.9"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path
        d="M6.8 17.5V11.6C6.8 8.7 9.1 6.4 12 6.4C14.9 6.4 17.2 8.7 17.2 11.6V16.2"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M9.6 19.6V11.8C9.6 10.4 10.7 9.3 12 9.3C13.3 9.3 14.4 10.4 14.4 11.8V14.8C14.4 16.7 13.7 18.5 12.6 20"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M12 12.2V16.4"
        stroke="#7A543E"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ActivitySentStoneIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2.6L19.6 7V17L12 21.4L4.4 17V7L12 2.6Z" fill="#6E4B37" />
      <path
        d="M9.2 14.8L14.8 9.2M14.8 9.2H10.2M14.8 9.2V13.8"
        stroke="#FAF8F5"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ActivityVaultStoneIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2.6L19.6 7V17L12 21.4L4.4 17V7L12 2.6Z" fill="#3D2A20" />
      <rect x="8.5" y="10.8" width="7" height="5.2" rx="1.5" fill="#EED8B8" />
      <path
        d="M10 10.8V9.2C10 8.1 10.9 7.2 12 7.2C13.1 7.2 14 8.1 14 9.2V10.8"
        stroke="#EED8B8"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function RelicTokenCoinIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="#472D1F" />
      <circle cx="12" cy="12" r="7.4" stroke="#EED8B8" strokeWidth="1.2" strokeOpacity="0.65" />
      <path d="M12 6.6L16 10.2L15.1 15.6L12 17.6L8.9 15.6L8 10.2L12 6.6Z" fill="#EED8B8" />
      <path d="M12 6.6L12.3 12.1L8 10.2L12 6.6Z" fill="#FAF8F5" opacity="0.7" />
      <path d="M12.3 12.1L16 10.2L15.1 15.6L12 17.6L12.3 12.1Z" fill="#A67C60" opacity="0.85" />
    </svg>
  );
}

export function RelicFairLaunchIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2.5L19.6 5.9V11.8C19.6 16.5 16.4 20.3 12 21.8C7.6 20.3 4.4 16.5 4.4 11.8V5.9L12 2.5Z" fill="#593A29" />
      <circle cx="9.2" cy="11.5" r="1.4" fill="#EED8B8" />
      <circle cx="14.8" cy="11.5" r="1.4" fill="#EED8B8" />
      <path d="M8.5 15.6L15.5 8.6" stroke="#FAF8F5" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function RelicBurnFlameIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12.6 2.8C13.2 6.4 16.8 8.3 17.5 12.2C18 15.8 15.5 19.6 12 20.6C8.3 19.6 6.2 16.2 6.6 12.6C7 9.6 8.8 7.8 9.6 6.2C9.8 8.3 10.9 9.5 11.9 9.6C11.1 7.3 11.5 4.7 12.6 2.8Z"
        fill="#593A29"
      />
      <path
        d="M12 11.4C13.7 13 14.4 14.8 13.9 16.6C13.5 18 12.8 18.9 12 19.4C10.7 18.7 9.9 17.3 10 15.5C10.1 13.9 10.9 12.5 12 11.4Z"
        fill="#EED8B8"
      />
    </svg>
  );
}

export function RelicAirdropRewardIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 3.2L17.6 8.2L16.3 14.8L12 17.6L7.7 14.8L6.4 8.2L12 3.2Z" fill="#7A543E" />
      <path d="M12 3.2L12.3 10.4L6.4 8.2L12 3.2Z" fill="#EED8B8" opacity="0.65" />
      <path d="M6.4 17.8H17.6M8.8 20.6H15.2" stroke="#593A29" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function RelicScamAlertIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 3L20.8 18.6H3.2L12 3Z" fill="#472D1F" stroke="#EED8B8" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M12 9.2V13.4" stroke="#FAF8F5" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="16" r="1.15" fill="#EED8B8" />
    </svg>
  );
}

export function RelicSealedVaultEmblem({ className = 'h-7 w-7' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect x="2.5" y="2.5" width="27" height="27" rx="8.5" fill="#211814" stroke="#A67C60" strokeWidth="1.2" />
      <path d="M16 7.5L22.6 12.2L21.2 21.8L16 25.2L10.8 21.8L9.4 12.2L16 7.5Z" fill="#593A29" />
      <path d="M16 7.5L16.3 16.4L9.4 12.2L16 7.5Z" fill="#EED8B8" opacity="0.65" />
      <circle cx="16" cy="16.2" r="2.2" fill="#FAF8F5" />
      <path d="M16 17.6V20.6" stroke="#FAF8F5" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
