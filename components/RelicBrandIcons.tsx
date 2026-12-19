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

export function UsdcSymbol({ className = 'h-4 w-4', ...rest }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.14" />
      <circle cx="12" cy="12" r="9.2" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M12 6.8V17.2M14.3 9.5C14.3 8.5 13.3 7.8 12 7.8C10.7 7.8 9.8 8.5 9.8 9.4C9.8 10.4 10.7 10.9 12 11.2C13.3 11.5 14.4 12.1 14.4 13.2C14.4 14.2 13.4 15 12 15C10.6 15 9.7 14.3 9.7 13.3"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function AssetSymbol({
  asset = 'SOL',
  className = 'h-4 w-4',
  ...rest
}: IconProps & { asset?: RelicAsset }) {
  return asset === 'USDC' ? (
    <UsdcSymbol className={className} {...rest} />
  ) : (
    <SolSymbol className={className} {...rest} />
  );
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
        d="M7.8 10.2V8.2C7.8 5.88 9.68 4 12 4C14.32 4 16.2 5.88 16.2 8.2V10.2"
        stroke="#593A29"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <rect x="5.2" y="9.8" width="13.6" height="10.4" rx="3.4" fill="#593A29" />
      <circle cx="12" cy="14.6" r="1.5" fill="#F5EDE4" />
      <rect x="11.2" y="15.2" width="1.6" height="2.4" rx="0.8" fill="#F5EDE4" />
    </svg>
  );
}

export function RelicUnlockIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M7.8 10.2V8C7.8 5.68 9.68 3.8 12 3.8C13.9 3.8 15.5 5.05 16 6.8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <rect x="5.2" y="9.8" width="13.6" height="10.4" rx="3.4" fill="currentColor" />
      <circle cx="12" cy="14.9" r="1.6" fill="#FAF8F5" />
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
