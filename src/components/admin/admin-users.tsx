"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Ban, Search, ShieldCheck, UserCheck } from "lucide-react";
import { toast } from "sonner";

import { Avatar, Badge, Card, EmptyState } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/fields";
import { ConfirmDialog, Dialog, DialogContent } from "@/components/ui/overlays";
import { relativeTime } from "@/lib/utils";
import { reinstateUserAction, setUserRoleAction, suspendUserAction } from "@/server/actions/admin";
import type { AdminUser } from "@/server/services/admin-queries";

type Role = AdminUser["role"];

export function AdminUsers({ users, query, currentUserId }: { users: AdminUser[]; query: string; currentUserId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [term, setTerm] = useState(query);

  function search(event: React.FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", "users");
    if (term.trim()) params.set("q", term.trim());
    else params.delete("q");
    router.push(`/admin?${params.toString()}`);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={search} className="flex gap-2" role="search">
        <Input
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Search by username or name…"
          aria-label="Search users"
        />
        <Button type="submit" variant="outline">
          <Search /> Search
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        {query
          ? `Results for “${query}”. Private or suspended accounts appear only on an exact username match.`
          : "Showing suspended accounts first, then the most recently active."}
      </p>

      {users.length === 0 ? (
        <EmptyState icon={Search} title="No accounts found" description="Try the exact username without the @." />
      ) : (
        <Card className="divide-y divide-border/60 overflow-hidden p-0">
          {users.map((user) => (
            <UserRow key={user.id} user={user} isSelf={user.id === currentUserId} />
          ))}
        </Card>
      )}
    </div>
  );
}

function UserRow({ user, isSelf }: { user: AdminUser; isSelf: boolean }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [reason, setReason] = useState("");

  function run(action: () => Promise<{ ok: boolean; error?: string; message?: string }>, after?: () => void) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error ?? "Something went wrong.");
        return;
      }
      toast.success(result.message ?? "Saved.");
      after?.();
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3 p-4">
      <Avatar src={user.avatar_url} name={user.display_name} seed={user.id} size="md" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
          <Link href={`/u/${user.username}`} className="truncate hover:underline">
            {user.display_name}
          </Link>
          <span className="text-xs font-normal text-muted-foreground">@{user.username}</span>
          {user.role !== "user" ? (
            <Badge variant="subtle" size="sm">
              <ShieldCheck /> {user.role}
            </Badge>
          ) : null}
          {user.is_suspended ? (
            <Badge variant="danger" size="sm">
              Suspended
            </Badge>
          ) : null}
          {!user.onboarding_completed ? (
            <Badge variant="neutral" size="sm">
              Onboarding
            </Badge>
          ) : null}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Joined {relativeTime(user.created_at)} · active {relativeTime(user.last_active_at)}
          {user.is_suspended && user.suspended_reason ? ` · ${user.suspended_reason}` : ""}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          aria-label={`Role for @${user.username}`}
          value={user.role}
          disabled={isSelf || isPending}
          onChange={(event) => {
            const role = event.target.value as Role;
            run(() => setUserRoleAction(user.id, role));
          }}
          className="h-8 w-32 text-xs"
        >
          <option value="user">User</option>
          <option value="moderator">Moderator</option>
          <option value="admin">Admin</option>
        </NativeSelect>

        {user.is_suspended ? (
          <ConfirmDialog
            trigger={
              <Button variant="outline" size="sm" disabled={isPending}>
                <UserCheck /> Reinstate
              </Button>
            }
            title={`Reinstate @${user.username}?`}
            description="They will be able to sign in, post and comment again. This is written to the moderation log."
            confirmLabel="Reinstate"
            tone="primary"
            loading={isPending}
            onConfirm={() => run(() => reinstateUserAction(user.id))}
          />
        ) : (
          <Button variant="outline" size="sm" disabled={isSelf || isPending} onClick={() => setSuspendOpen(true)}>
            <Ban /> Suspend
          </Button>
        )}
      </div>

      <Dialog open={suspendOpen} onOpenChange={setSuspendOpen}>
        <DialogContent
          title={`Suspend @${user.username}`}
          description="Suspended accounts cannot post or comment. The reason is recorded in the moderation log."
        >
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              run(() => suspendUserAction(user.id, reason), () => {
                setSuspendOpen(false);
                setReason("");
              });
            }}
          >
            <Input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Reason, e.g. repeated harassment in comments"
              aria-label="Suspension reason"
              maxLength={300}
              required
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setSuspendOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" size="sm" loading={isPending} disabled={reason.trim().length < 3}>
                Suspend account
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
