import Link from "next/link";

import { BRAND, BrandLockup } from "@/components/brand";
import { FOOTER_NAV } from "@/components/layout/nav-config";
import { ThemeToggle } from "@/components/layout/theme-toggle";

/** Signed-out footer: quiet, on the same paper as the page. */
export function SiteFooter() {
  return (
    <footer className="mt-10 border-t border-border">
      <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <BrandLockup />
            <p className="mt-4 max-w-xs font-serif text-xl italic leading-snug text-foreground/80">
              {BRAND.tagline}
            </p>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
              An independent student platform. Not affiliated with, or endorsed by, any university.
            </p>
          </div>

          {FOOTER_NAV.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <p className="eyebrow">{group.title}</p>
              <ul className="mt-4 space-y-2.5">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-[0.9375rem] text-foreground/75 transition-colors hover:text-foreground"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-12 flex items-center justify-between gap-4 border-t border-border pt-6">
          <p className="text-sm text-muted-foreground">
            © {new Date().getFullYear()} {BRAND.name}. Made for students.
          </p>
          <ThemeToggle />
        </div>
      </div>
    </footer>
  );
}
