import { Navbar } from '@/components/Navbar';
import { HeroSection } from '@/components/HeroSection';
import { HowItWorksSection } from '@/components/HowItWorksSection';
import { SimulatorSection } from '@/components/SimulatorSection';
import { ArchitectureHorizonSection } from '@/components/ArchitectureHorizonSection';
import { ClosingShowcaseSection } from '@/components/ClosingShowcaseSection';
import { Footer } from '@/components/Footer';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#faf8f5]">
      <Navbar />
      <main>
        <HeroSection />
        <HowItWorksSection />
        <SimulatorSection />
        <ArchitectureHorizonSection />
        <ClosingShowcaseSection />
      </main>
      <Footer />
    </div>
  );
}
