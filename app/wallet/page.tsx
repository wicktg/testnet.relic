import { MobileWalletExperience } from '@/components/MobileWalletExperience';
import { WalletAccessRestricted } from '@/components/WalletAccessRestricted';
import { isWalletAccessEnabled } from '@/lib/wallet-access';

export const dynamic = 'force-dynamic';

export default function WalletPage() {
  if (!isWalletAccessEnabled()) {
    return <WalletAccessRestricted />;
  }
  return <MobileWalletExperience />;
}
