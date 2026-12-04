"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import {
  Bookmark,
  ChevronsUpDown,
  FileEdit,
  Layers,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  User,
} from "lucide-react";
import { toast } from "sonner";

import { Avatar } from "@/components/ui/primitives";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { signOutAction } from "@/server/actions/auth";

export interface AccountMenuUser {
  displayName: string;
  username: string;
  avatarUrl: string | null;
  role: "user" | "moderator" | "admin";
}

/**
 * The account menu.
 *
 * `avatar` is the small round trigger for the phone top bar; `row` is the
 * name-and-handle card at the foot of the desktop sidebar.
 */
export function AccountMenu({ user, variant = "avatar" }: { user: AccountMenuUser; variant?: "avatar" | "row" }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function signOut() {
    startTransition(async () => {
      const result = await signOutAction();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      router.push("/");
      router.refresh();
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === "row" ? (
          <button
            type="button"
            aria-label="Account menu"
            className="flex w-full cursor-pointer items-center gap-3 rounded-full p-2 pr-4 text-left transition-colors duration-200 hover:bg-muted"
          >
            <Avatar src={user.avatarUrl} name={user.displayName} size="md" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{user.displayName}</span>
              <span className="block truncate text-[0.8125rem] text-muted-foreground">@{user.username}</span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            aria-label="Account menu"
            className="ml-1 cursor-pointer rounded-full transition-opacity hover:opacity-80"
          >
            <Avatar src={user.avatarUrl} name={user.displayName} size="sm" />
          </button>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent align={variant === "row" ? "start" : "end"} side={variant === "row" ? "top" : "bottom"} className="w-60">
        <DropdownMenuLabel className="normal-case tracking-normal">
          <span className="block truncate text-[0.8125rem] font-medium text-foreground">{user.displayName}</span>
          <span className="block truncate text-xs font-normal text-muted-foreground">@{user.username}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link href={`/u/${user.username}`}>
            <User /> My profile
          </Link>
        </DropdownMenuItem>
        {variant === "avatar" ? (
          <>
            <DropdownMenuItem asChild>
              <Link href="/joined">
                <Layers /> My communities
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/saved">
                <Bookmark /> Saved
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/drafts">
                <FileEdit /> Drafts
              </Link>
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuItem asChild>
          <Link href="/settings/profile">
            <Settings /> Settings
          </Link>
        </DropdownMenuItem>
        {user.role !== "user" ? (
          <DropdownMenuItem asChild>
            <Link href="/moderation">
              <ShieldCheck /> Moderation queue
            </Link>
          </DropdownMenuItem>
        ) : null}
        {user.role === "admin" ? (
          <DropdownMenuItem asChild>
            <Link href="/admin">
              <LayoutDashboard /> Admin dashboard
            </Link>
          </DropdownMenuItem>
        ) : null}

        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={signOut} disabled={isPending} className="text-danger focus:bg-danger-subtle focus:text-danger">
          <LogOut /> {isPending ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
