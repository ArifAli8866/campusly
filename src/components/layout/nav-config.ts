/**
 * Navigation is declared once, here, and consumed by the header dock, the
 * mobile sheet and the footer. Icons are referenced by *name* rather than by
 * component: a component is a function, and functions cannot cross the
 * server → client boundary — the client modules look the name up in ICONS.
 */
import {
  Bell,
  Bookmark,
  Compass,
  FileEdit,
  Home,
  Layers,
  LayoutDashboard,
  Mail,
  PenLine,
  Search,
  Settings,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";

export type NavIcon =
  | "home"
  | "compass"
  | "layers"
  | "search"
  | "bell"
  | "mail"
  | "bookmark"
  | "drafts"
  | "compose"
  | "users"
  | "shield"
  | "user"
  | "settings"
  | "admin";

export const ICONS = {
  home: Home,
  compass: Compass,
  layers: Layers,
  search: Search,
  bell: Bell,
  mail: Mail,
  bookmark: Bookmark,
  drafts: FileEdit,
  compose: PenLine,
  users: Users,
  shield: ShieldCheck,
  user: User,
  settings: Settings,
  admin: LayoutDashboard,
} as const satisfies Record<NavIcon, unknown>;

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  /** Match nested routes (`/universities/foo`) as well as the exact path. */
  matchNested?: boolean;
  /** Small count shown next to the label, e.g. unread notifications. */
  badge?: number;
}

/** The public marketing navigation, rendered inside the floating dock. */
export const PUBLIC_NAV: NavItem[] = [
  { href: "/universities", label: "Universities", icon: "compass", matchNested: true },
  { href: "/discover", label: "Students", icon: "users" },
  { href: "/#how-it-works", label: "How it works", icon: "layers" },
  { href: "/#privacy", label: "Privacy", icon: "shield" },
];

/**
 * The signed-in sidebar: everything a student uses, in one list, in the order
 * they reach for it.
 */
export function sidebarNav(user: { username: string; role: "user" | "moderator" | "admin"; unread: number; unreadMessages?: number }): NavItem[] {
  const items: NavItem[] = [
    { href: "/home", label: "Home", icon: "home" },
    { href: "/explore", label: "Explore", icon: "compass" },
    { href: "/joined", label: "Communities", icon: "layers" },
    { href: "/search", label: "Search", icon: "search" },
    { href: "/notifications", label: "Notifications", icon: "bell", badge: user.unread },
    { href: "/messages", label: "Messages", icon: "mail", matchNested: true, badge: user.unreadMessages ?? 0 },
    { href: "/saved", label: "Saved", icon: "bookmark" },
    { href: "/drafts", label: "Drafts", icon: "drafts" },
    { href: `/u/${user.username}`, label: "Profile", icon: "user" },
    { href: "/settings", label: "Settings", icon: "settings", matchNested: true },
  ];
  if (user.role !== "user") items.push({ href: "/moderation", label: "Moderation", icon: "shield", matchNested: true });
  if (user.role === "admin") items.push({ href: "/admin", label: "Admin", icon: "admin", matchNested: true });
  return items;
}

/** Signed-in primary navigation. */
export const APP_NAV: NavItem[] = [
  { href: "/home", label: "Home", icon: "home" },
  { href: "/explore", label: "Explore", icon: "compass" },
  { href: "/joined", label: "My communities", icon: "layers" },
  { href: "/search", label: "Search", icon: "search" },
];

/** Signed-in secondary navigation. */
export const ACCOUNT_NAV: NavItem[] = [
  { href: "/notifications", label: "Notifications", icon: "bell" },
  { href: "/saved", label: "Saved", icon: "bookmark" },
  { href: "/drafts", label: "Drafts", icon: "drafts" },
];

export const MODERATION_NAV: NavItem[] = [
  { href: "/moderation", label: "Moderation queue", icon: "shield", matchNested: true },
];

export const FOOTER_NAV: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Product",
    links: [
      { href: "/universities", label: "Universities" },
      { href: "/discover", label: "Discover students" },
      { href: "/#how-it-works", label: "How it works" },
      { href: "/search", label: "Search" },
    ],
  },
  {
    title: "Community",
    links: [
      { href: "/community-guidelines", label: "Community guidelines" },
      { href: "/report-abuse", label: "Report a problem" },
      { href: "/about", label: "About" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/privacy", label: "Privacy policy" },
      { href: "/terms", label: "Terms of service" },
    ],
  },
];
