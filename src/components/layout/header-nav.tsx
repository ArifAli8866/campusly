"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import type { NavItem } from "@/components/layout/nav-config";
import { cn } from "@/lib/utils";

/**
 * Links inside the floating marketing pill.
 *
 * A plain list of links with a real active state derived from the pathname, so
 * it keeps working with the keyboard, with a screen reader, and with JS off.
 */
export function HeaderNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Primary" className="flex items-center">
      {items.map((item) => {
        const active = item.matchNested ? pathname.startsWith(item.href) : pathname === item.href;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-full px-3 py-2 text-[0.9375rem] transition-colors duration-200",
              active ? "text-foreground" : "text-foreground/75 hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
