import { Navbar } from '@/components/Navbar';
import { HeroSection } from '@/components/HeroSection';
import { HowItWorksSection } from '@/components/HowItWorksSection';
import { ArchitectureHorizonSection } from '@/components/ArchitectureHorizonSection';
import { RelicTokenSection } from '@/components/RelicTokenSection';
import { ClosingShowcaseSection } from '@/components/ClosingShowcaseSection';
import { Footer } from '@/components/Footer';
import { ComingSoonPopup } from '@/components/OpenWalletAction';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#faf8f5]">
      <ComingSoonPopup />
      <Navbar />
      <main>
        <HeroSection />
        <HowItWorksSection />
        <ArchitectureHorizonSection />
        <RelicTokenSection />
        <ClosingShowcaseSection />
      </main>
      <Footer />
    </div>
  );
}
