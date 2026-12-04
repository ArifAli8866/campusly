import Link from "next/link";
import { PenLine } from "lucide-react";

import { BRAND, BrandLockup } from "@/components/brand";
import { AccountMenu } from "@/components/layout/account-menu";
import { MobileComposeBar } from "@/components/layout/mobile-compose-bar";
import { sidebarNav } from "@/components/layout/nav-config";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { SiteFooter } from "@/components/layout/site-footer";
import { AppTopBar, MarketingHeader, MinimalHeader } from "@/components/layout/site-header";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button } from "@/components/ui/button";
import { ViewerProvider } from "@/components/viewer-context";
import { getCurrentContext } from "@/server/auth/context";
import { getDmUnreadCount, getMyChannels } from "@/server/services/queries";

/**
 * The one frame around every page.
 *
 *   signed out            → floating marketing pill + footer
 *   signed in, setting up → logo only, so onboarding has no dead-end links
 *   signed in             → the social layout: a sidebar on desktop, a slim top
 *                           bar and a tab bar on phones
 *
 * Public pages (a university, a post, a profile) use the same component, so a
 * signed-in student never drops back into the marketing site while browsing.
 */
export async function Shell({ children }: { children: React.ReactNode }) {
  const context = await getCurrentContext();

  if (!context) {
    return (
      <ViewerProvider userId={null}>
        <div className="flex min-h-dvh flex-col">
          <MarketingHeader />
          <main id="main" className="flex-1 pt-[5.5rem] sm:pt-24">
            {children}
          </main>
          <SiteFooter />
        </div>
      </ViewerProvider>
    );
  }

  const user = {
    displayName: context.profile.displayName,
    username: context.profile.username,
    avatarUrl: context.profile.avatarUrl,
    role: context.role,
  };

  if (!context.profile.onboardingCompleted) {
    return (
      <ViewerProvider userId={context.id}>
        <div className="flex min-h-dvh flex-col">
          <MinimalHeader user={user} />
          <main id="main" className="flex-1">
            {children}
          </main>
        </div>
      </ViewerProvider>
    );
  }

  // "Write a post" without a community is a dead end, so the phone tab bar
  // points at Explore in that case instead of pretending it can post.
  const scope = { db: context.db, userId: context.id };
  const [channels, unreadMessages] = await Promise.all([getMyChannels(scope, 1), getDmUnreadCount(scope)]);
  const items = sidebarNav({
    username: user.username,
    role: user.role,
    unread: context.unreadCount,
    unreadMessages,
  });

  return (
    <ViewerProvider userId={context.id}>
      <div className="mx-auto flex min-h-dvh w-full max-w-[88rem]">
        <aside className="sticky top-0 hidden h-dvh w-[17.5rem] shrink-0 flex-col gap-6 overflow-y-auto px-4 py-6 lg:flex">
          <Link href="/home" aria-label={`${BRAND.name} home`} className="px-4">
            <BrandLockup markClassName="size-8" />
          </Link>

          <SidebarNav items={items} />

          <Button asChild size="lg" className="mx-1 h-12">
            <Link href="/compose">
              <PenLine />
              Write a post
            </Link>
          </Button>

          <div className="mt-auto space-y-3">
            <AccountMenu user={user} variant="row" />
            <div className="flex items-center justify-between gap-2 px-4 text-xs text-muted-foreground">
              <span className="flex flex-wrap gap-x-3 gap-y-1">
                <Link href="/community-guidelines" className="hover:text-foreground">
                  Guidelines
                </Link>
                <Link href="/privacy" className="hover:text-foreground">
                  Privacy
                </Link>
                <Link href="/terms" className="hover:text-foreground">
                  Terms
                </Link>
              </span>
              <ThemeToggle />
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col lg:border-l lg:border-border/70">
          <AppTopBar user={user} unread={context.unreadCount} unreadMessages={unreadMessages} />
          <main id="main" className="flex-1 pb-24 lg:pb-10">
            {children}
          </main>
        </div>

        <MobileComposeBar hasChannels={channels.length > 0} unread={context.unreadCount} />
      </div>
    </ViewerProvider>
  );
}
