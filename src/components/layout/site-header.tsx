import Link from "next/link";
import { Bell, Mail, Search } from "lucide-react";

import { BRAND, BrandLockup } from "@/components/brand";
import { AccountMenu, type AccountMenuUser } from "@/components/layout/account-menu";
import { HeaderNav } from "@/components/layout/header-nav";
import { MobileMenu } from "@/components/layout/mobile-menu";
import { PUBLIC_NAV } from "@/components/layout/nav-config";
import { Button } from "@/components/ui/button";

/**
 * Signed-out header: one white pill floating over the page.
 *
 * It is `fixed`, so a page may let its hero slide underneath it; the shell adds
 * the top padding that every other page needs.
 */
export function MarketingHeader() {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-3 z-40 px-3 sm:top-4 sm:px-4">
      <div className="dock pointer-events-auto mx-auto flex h-14 w-full max-w-[58rem] items-center gap-2 rounded-full pl-5 pr-2">
        <Link href="/" aria-label={`${BRAND.name} home`} className="mr-auto flex items-center md:mr-6">
          <BrandLockup markClassName="size-7" />
        </Link>

        <div className="hidden md:mr-auto md:block">
          <HeaderNav items={PUBLIC_NAV} />
        </div>

        <Link
          href="/login"
          className="hidden rounded-full px-3 py-2 text-[0.9375rem] text-foreground/75 transition-colors hover:text-foreground sm:block"
        >
          Log in
        </Link>
        <Button asChild>
          <Link href="/signup">Join free</Link>
        </Button>

        <MobileMenu signedIn={false} navItems={PUBLIC_NAV} accountItems={[]} user={null} />
      </div>
    </header>
  );
}

/** Signed in, small screens: a slim bar. The sidebar replaces it on desktop. */
export function AppTopBar({
  user,
  unread,
  unreadMessages = 0,
}: {
  user: AccountMenuUser;
  unread: number;
  unreadMessages?: number;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-xl lg:hidden">
      <div className="flex h-14 items-center gap-1 px-4">
        <Link href="/home" aria-label={`${BRAND.name} home`} className="mr-auto flex items-center">
          <BrandLockup markClassName="size-7" />
        </Link>

        <Button asChild variant="ghost" size="icon" aria-label="Search">
          <Link href="/search">
            <Search />
          </Link>
        </Button>

        <Button asChild variant="ghost" size="icon" className="relative" aria-label="Messages">
          <Link href="/messages">
            <Mail />
            {unreadMessages > 0 ? (
              <span
                className="absolute right-1.5 top-1.5 flex min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[0.625rem] font-semibold leading-4 text-accent-foreground"
                aria-label={`${unreadMessages} unread conversations`}
              >
                {unreadMessages > 99 ? "99+" : unreadMessages}
              </span>
            ) : null}
          </Link>
        </Button>

        <Button asChild variant="ghost" size="icon" className="relative" aria-label="Notifications">
          <Link href="/notifications">
            <Bell />
            {unread > 0 ? (
              <span
                className="absolute right-1.5 top-1.5 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[0.625rem] font-semibold leading-4 text-white"
                aria-label={`${unread} unread notifications`}
              >
                {unread > 99 ? "99+" : unread}
              </span>
            ) : null}
          </Link>
        </Button>

        <AccountMenu user={user} />
      </div>
    </header>
  );
}

/** Signed in but still setting up: just the logo and a way out. */
export function MinimalHeader({ user }: { user: AccountMenuUser }) {
  return (
    <header className="sticky top-0 z-40 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4">
        <BrandLockup markClassName="size-7" />
        <AccountMenu user={user} />
      </div>
    </header>
  );
}
