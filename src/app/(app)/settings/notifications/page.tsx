import { NotificationPrefsForm } from "@/components/settings/preference-forms";
import { requireOnboarded } from "@/server/auth/context";

export const dynamic = "force-dynamic";

interface PrefsRow {
  mentions: boolean;
  comments: boolean;
  replies: boolean;
  likes: boolean;
  follows: boolean;
  channel_activity: boolean;
  product_updates: boolean;
}

export default async function NotificationSettingsPage() {
  const context = await requireOnboarded("/settings/notifications");
  const row = await context.db.selectOne<PrefsRow>("notification_preferences", {
    columns: "mentions, comments, replies, likes, follows, channel_activity, product_updates",
    where: { user_id: context.id },
  });

  return (
    <NotificationPrefsForm
      prefs={{
        mentions: row?.mentions ?? true,
        comments: row?.comments ?? true,
        replies: row?.replies ?? true,
        likes: row?.likes ?? true,
        follows: row?.follows ?? true,
        channelActivity: row?.channel_activity ?? false,
        productUpdates: row?.product_updates ?? true,
      }}
    />
  );
}
