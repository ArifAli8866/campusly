"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ICONS, type NavItem } from "@/components/layout/nav-config";
import { cn } from "@/lib/utils";

/** The signed-in sidebar's list of destinations. */
export function SidebarNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Primary">
      <ul className="space-y-0.5">
        {items.map((item) => {
          const active = item.matchNested ? pathname.startsWith(item.href) : pathname === item.href;
          const Icon = ICONS[item.icon];

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex items-center gap-3.5 rounded-full px-4 py-2.5 text-[0.9375rem] transition-[background-color,color,box-shadow] duration-200",
                  active
                    ? "bg-card font-semibold text-foreground shadow-[var(--shadow-soft)] ring-1 ring-border"
                    : "text-foreground/70 hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon
                  className="size-[1.25rem] shrink-0 transition-transform duration-300 group-hover:scale-110"
                  strokeWidth={active ? 2.2 : 1.8}
                  aria-hidden
                />
                <span className="truncate">{item.label}</span>
                {item.badge && item.badge > 0 ? (
                  <span
                    className="ml-auto flex min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[0.6875rem] font-semibold leading-5 text-white"
                    aria-label={`${item.badge} unread`}
                  >
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
