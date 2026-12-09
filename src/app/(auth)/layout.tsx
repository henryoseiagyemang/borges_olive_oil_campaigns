import { BorgesLogo, OliveDivider } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";

/**
 * Sign-in and sign-up. Desktop: the Borges field on the left carries the
 * brand, the form sits calmly on the page surface. Phone: a compact yellow
 * band with the logo, then the form.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative isolate flex flex-col overflow-hidden bg-brand-yellow text-brand-ink">
        <div className="flex items-center justify-between px-5 py-5 sm:px-8 lg:px-12 lg:py-8">
          <BorgesLogo size={40} onBrand />
          <ThemeToggle className="text-brand-ink hover:bg-black/10 hover:text-brand-ink lg:hidden dark:hover:bg-black/10" />
        </div>
        <div className="hidden flex-1 flex-col justify-center gap-6 px-12 pb-40 lg:flex">
          <p className="enter max-w-md font-display text-5xl leading-[1.02] font-semibold">
            A new theme every week. Your moment, your vote.
          </p>
          <OliveDivider className="enter max-w-xs text-brand-olive [--i:1]" />
        </div>
        <div aria-hidden className="relative h-8 lg:absolute lg:inset-x-0 lg:bottom-0 lg:h-36">
          <div className="banner-arch absolute inset-x-[-12%] bottom-0 h-full bg-brand-red" />
          <div className="banner-arch absolute inset-x-[-12%] bottom-0 h-[72%] border-t-[3px] border-white/90" />
        </div>
      </aside>
      <main className="relative flex flex-1 flex-col">
        <div className="hidden justify-end px-8 py-8 lg:flex">
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-start justify-center px-5 pt-10 pb-16 sm:px-8 lg:items-center lg:pt-0">
          <div className="enter w-full max-w-sm [--i:1]">{children}</div>
        </div>
      </main>
    </div>
  );
}
