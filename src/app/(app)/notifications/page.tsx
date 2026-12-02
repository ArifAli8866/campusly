import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CheckCheck, Settings } from "lucide-react";

import { BRAND } from "@/components/brand";
import { Card, EmptyState } from "@/components/ui/primitives";
import { NotificationItem } from "@/components/content/notification-item";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { requireOnboarded } from "@/server/auth/context";
import { getNotifications } from "@/server/services/queries";
import { markAllNotificationsReadAction } from "@/server/actions/social";

export const metadata: Metadata = {
  title: `Notifications — ${BRAND.name}`,
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const context = await requireOnboarded("/notifications");
  const scope = { db: context.db, userId: context.id };

  const notifications = await getNotifications(scope, 40);
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  async function handleMarkAllRead() {
    "use server";
    await markAllNotificationsReadAction();
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeader
          title="Notifications"
          description={
            unreadCount > 0
              ? `You have ${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}.`
              : "All caught up. You have no unread notifications."
          }
        />

        <div className="flex items-center gap-2">
          {unreadCount > 0 ? (
            <form action={handleMarkAllRead}>
              <Button type="submit" variant="outline" size="sm" className="gap-1.5">
                <CheckCheck className="size-3.5" /> Mark all as read
              </Button>
            </form>
          ) : null}
          <Button asChild variant="ghost" size="sm" aria-label="Notification settings">
            <Link href="/settings/notifications">
              <Settings className="size-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      <div className="mt-6">
        {notifications.length > 0 ? (
          <div className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
            {notifications.map((n) => (
              <NotificationItem key={n.id} notification={n} />
            ))}
          </div>
        ) : (
          <Card className="p-10 text-center">
            <EmptyState
              icon={Bell}
              title="No notifications yet"
              description="When someone likes, comments, or mentions you on campus discussions, you'll see alerts here."
            />
          </Card>
        )}
      </div>
    </div>
  );
}
