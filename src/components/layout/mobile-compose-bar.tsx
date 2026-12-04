"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Compass, Home, Layers, PenLine } from "lucide-react";

import { cn } from "@/lib/utils";

const TABS = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/joined", label: "Joined", icon: Layers },
  { href: "/notifications", label: "Alerts", icon: Bell },
] as const;

/**
 * Floating tab bar for phones and tablets.
 *
 * Four destinations are one tap away and the centre action opens the composer.
 * Every control lands on a real route; when the student has not joined a
 * community yet the centre action leads to Explore instead of a dead end.
 */
export function MobileComposeBar({ hasChannels, unread = 0 }: { hasChannels: boolean; unread?: number }) {
  const pathname = usePathname();

  // An open conversation needs the bottom of the screen for its own composer.
  if (pathname.startsWith("/messages/")) return null;

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      <ul className="dock mx-auto flex max-w-md items-center justify-between rounded-full px-2 py-1.5">
        {TABS.slice(0, 2).map((tab) => (
          <BarLink key={tab.href} {...tab} active={pathname.startsWith(tab.href)} />
        ))}

        <li className="px-1">
          <Link
            href={hasChannels ? "/compose" : "/explore"}
            aria-label={hasChannels ? "Write a post" : "Join a community before posting"}
            title={hasChannels ? "Write a post" : "Join a community before posting"}
            className={cn(
              "flex size-12 items-center justify-center rounded-full transition-transform duration-200 active:scale-95",
              hasChannels ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
            )}
          >
            <PenLine className="size-5" />
          </Link>
        </li>

        {TABS.slice(2).map((tab) => (
          <BarLink
            key={tab.href}
            {...tab}
            active={pathname.startsWith(tab.href)}
            badge={tab.href === "/notifications" ? unread : 0}
          />
        ))}
      </ul>
    </nav>
  );
}

function BarLink({
  href,
  label,
  icon: Icon,
  active,
  badge = 0,
}: {
  href: string;
  label: string;
  icon: typeof Home;
  active: boolean;
  badge?: number;
}) {
  return (
    <li className="flex-1">
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative flex flex-col items-center gap-0.5 rounded-full py-1.5 text-[0.625rem] font-medium transition-colors duration-200",
          active ? "text-foreground" : "text-muted-foreground",
        )}
      >
        <span className="relative">
          <Icon className="size-5" strokeWidth={active ? 2.3 : 1.8} aria-hidden />
          {badge > 0 ? (
            <span className="absolute -right-1.5 -top-1 size-2 rounded-full bg-danger ring-2 ring-card" aria-hidden />
          ) : null}
        </span>
        {label}
      </Link>
    </li>
  );
}
