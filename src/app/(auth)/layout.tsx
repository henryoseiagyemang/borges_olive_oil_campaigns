import { BorgesLogo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-brand-yellow">
      <div aria-hidden className="banner-arch absolute inset-x-[-15%] bottom-0 h-1/3 bg-brand-red" />
      <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-6">
        <BorgesLogo size={40} onBrand />
        <ThemeToggle className="text-brand-ink hover:bg-black/10 hover:text-brand-ink dark:hover:bg-black/10" />
      </header>
      <main className="relative flex flex-1 items-start justify-center px-4 pt-4 pb-16 sm:pt-10">
        <div className="w-full max-w-md rounded-2xl border border-black/5 bg-card p-6 shadow-xl shadow-black/10 sm:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
