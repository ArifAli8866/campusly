import Link from "next/link";

import { cn } from "@/lib/utils";

export interface FeedTab {
  key: string;
  label: string;
  href: string;
  note?: string;
}

/**
 * The tab strip at the top of a timeline. Plain links, so the active tab is
 * part of the URL and survives a refresh or a shared link.
 */
export function FeedTabs({ tabs, active, className }: { tabs: FeedTab[]; active: string; className?: string }) {
  return (
    <nav
      aria-label="Feed"
      className={cn(
        "sticky top-14 z-30 -mx-4 border-b border-border bg-background/85 px-4 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:top-0",
        className,
      )}
    >
      <ul className="no-scrollbar flex overflow-x-auto">
        {tabs.map((tab) => {
          const isActive = tab.key === active;
          return (
            <li key={tab.key} className="flex-1">
              <Link
                href={tab.href}
                scroll={false}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative flex h-13 items-center justify-center gap-2 whitespace-nowrap px-4 text-[0.9375rem] transition-colors duration-200",
                  isActive ? "font-semibold text-foreground" : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                )}
              >
                {tab.label}
                {tab.note ? (
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[0.6875rem] font-medium text-muted-foreground">
                    {tab.note}
                  </span>
                ) : null}
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-x-1/2 bottom-0 h-[3px] w-14 -translate-x-1/2 rounded-full bg-foreground transition-opacity duration-200",
                    isActive ? "opacity-100" : "opacity-0",
                  )}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
