"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AtSign, Heart, MessageCircle, MessageSquare, UserPlus, X } from "lucide-react";
import { toast } from "sonner";

import { Avatar } from "@/components/ui/primitives";
import type { NotificationView } from "@/lib/db/types";
import { cn, relativeTime } from "@/lib/utils";
import { deleteNotificationAction, markNotificationReadAction } from "@/server/actions/social";

function describe(type: string): string {
  switch (type) {
    case "mention_post":
    case "mention_comment":
      return "mentioned you";
    case "post_like":
      return "liked your post";
    case "comment_like":
      return "liked your comment";
    case "reply_to_comment":
      return "replied to your comment";
    case "comment_on_post":
      return "commented on your post";
    case "follow":
      return "started following you";
    default:
      return "shared an update";
  }
}

function TypeIcon({ type }: { type: string }) {
  if (type === "mention_post" || type === "mention_comment") return <AtSign className="size-3 text-accent" />;
  if (type === "post_like" || type === "comment_like") return <Heart className="size-3 fill-danger text-danger" />;
  if (type === "follow") return <UserPlus className="size-3 text-accent" />;
  if (type === "reply_to_comment") return <MessageSquare className="size-3 text-emerald-500" />;
  return <MessageCircle className="size-3 text-blue-500" />;
}

export function NotificationItem({ notification: n }: { notification: NotificationView }) {
  const router = useRouter();
  const [isRead, setIsRead] = useState(n.is_read);
  const [removed, setRemoved] = useState(false);
  const [, startTransition] = useTransition();

  const href = n.type === "follow" && n.actor_username ? `/u/${n.actor_username}` : n.post_id ? `/p/${n.post_id}` : n.channel_slug ? `/channels/${n.channel_slug}` : null;

  function markRead() {
    if (isRead) return;
    setIsRead(true);
    // Fire-and-forget: navigation should not wait on the write.
    void markNotificationReadAction(n.id);
  }

  function dismiss() {
    setRemoved(true);
    startTransition(async () => {
      const result = await deleteNotificationAction(n.id);
      if (!result.ok) {
        setRemoved(false);
        toast.error(result.error);
        return;
      }
      router.refresh();
    });
  }

  if (removed) return null;

  const content = (
    <>
      <div className="relative shrink-0">
        <Avatar
          src={n.actor_avatar_url}
          name={n.actor_display_name ?? "Student"}
          anonymous={!n.actor_username}
          seed={n.actor_id ?? n.id}
          size="md"
        />
        <span className="absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-full bg-card shadow-xs">
          <TypeIcon type={n.type} />
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm text-foreground">
          <strong className="font-semibold">
            {n.actor_display_name || (n.actor_username ? `@${n.actor_username}` : "Someone")}
          </strong>{" "}
          {describe(n.type)}
          {n.channel_name ? <span className="text-muted-foreground"> in {n.channel_name}</span> : null}
        </p>
        {n.comment_excerpt || n.post_excerpt ? (
          <p className="mt-1 line-clamp-2 text-xs italic text-muted-foreground">
            &ldquo;{n.comment_excerpt || n.post_excerpt}&rdquo;
          </p>
        ) : null}
        <p className="mt-1.5 text-[0.6875rem] text-muted-foreground">{relativeTime(n.created_at)}</p>
      </div>
    </>
  );

  return (
    <div className={cn("group relative flex items-start transition-colors hover:bg-muted/50", !isRead && "bg-accent-subtle/30")}>
      {href ? (
        <Link href={href} onClick={markRead} className="flex min-w-0 flex-1 items-start gap-3.5 p-4">
          {content}
        </Link>
      ) : (
        <button type="button" onClick={markRead} className="flex min-w-0 flex-1 items-start gap-3.5 p-4 text-left">
          {content}
        </button>
      )}
      <div className="flex shrink-0 items-center gap-2 py-4 pr-3">
        {!isRead ? <span className="size-2 rounded-full bg-accent" aria-label="Unread" /> : null}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss notification"
          className="rounded-md p-1 text-muted-foreground transition-opacity hover:bg-muted hover:text-foreground md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
