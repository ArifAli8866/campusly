"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import {
  Bookmark,
  Building2,
  EyeOff,
  Flag,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Share2,
  ShieldAlert,
  Trash2,
  UserRoundX,
} from "lucide-react";
import { toast } from "sonner";

import { PostBody } from "@/components/content/post-body";
import { PollCard } from "@/components/content/poll-card";
import { useIsOwner } from "@/components/viewer-context";
import { ReportDialog } from "@/components/content/report-dialog";
import { Avatar, Badge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import {
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { CATEGORY_LABEL } from "@/lib/constants";
import type { PostView } from "@/lib/db/types";
import { cn, compactNumber, relativeTime } from "@/lib/utils";
import { deletePostAction } from "@/server/actions/posts";
import { recordShareAction, togglePostLikeAction, toggleSavePostAction, toggleBlockUserAction } from "@/server/actions/social";

export interface PostCardProps {
  post: PostView;
  /** Handle -> username map for mentions that resolved when the post was made. */
  mentions?: Record<string, string>;
  /** Hide the channel line when the card already sits inside that channel. */
  hideChannel?: boolean;
  /** Compact density for sidebars and previews. */
  variant?: "default" | "compact";
  onDeleted?: (postId: string) => void;
  /** Shown to moderators and to the author. */
  onModerate?: (postId: string) => void;
  /** No card of its own: the post is a row inside a shared timeline surface. */
  flat?: boolean;
  className?: string;
}

export function PostCard({
  post,
  mentions,
  hideChannel = false,
  variant = "default",
  onDeleted,
  onModerate,
  flat = false,
  className,
}: PostCardProps) {
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState(post.viewer_has_saved);
  const [hidden, setHidden] = useState(false);

  /**
   * Optimistic likes are safe here because the server response is authoritative
   * and cheap: the unique index means the only two outcomes are "liked" or
   * "not liked", and the returned value overwrites our guess.
   */
  const [liked, setLiked] = useOptimistic(post.viewer_has_liked, (_state, next: boolean) => next);
  const [likeCount, setLikeCount] = useOptimistic(post.like_count, (state, delta: number) => Math.max(state + delta, 0));

  const isAnonymous = post.is_anonymous;
  const isOwner = useIsOwner(post.author_id);
  // `author_id` is null for other people's anonymous posts — by construction,
  // not by a CSS trick. There is nothing to accidentally reveal.
  const authorName = isAnonymous ? "Anonymous" : (post.author_display_name ?? "Student");
  const authorUsername = isAnonymous ? null : post.author_username;

  function handleLike() {
    const next = !liked;
    startTransition(async () => {
      setLiked(next);
      setLikeCount(next ? 1 : -1);

      const result = await togglePostLikeAction(post.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      // Reconcile with the server's answer.
      if (result.data && result.data.liked !== next) setLiked(result.data.liked);
    });
  }

  function handleSave() {
    startTransition(async () => {
      const result = await toggleSavePostAction(post.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSaved(Boolean(result.data?.saved));
      toast.success(result.message ?? "Saved.");
    });
  }

  async function handleShare() {
    const url = `${window.location.origin}/p/${post.id}`;
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: "Campusly confession", url });
        await recordShareAction(post.id, "native");
        return;
      }
      await navigator.clipboard.writeText(url);
      await recordShareAction(post.id, "copy_link");
      toast.success("Link copied. Anonymous posts stay anonymous in the preview.");
    } catch {
      toast.error("Could not copy the link.");
    }
  }

  function handleDelete() {
    startTransition(async () => {
      const result = await deletePostAction(post.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setHidden(true);
      onDeleted?.(post.id);
      toast.success(result.message ?? "Post deleted.");
    });
  }

  function handleBlock() {
    if (!post.author_id) return;
    startTransition(async () => {
      const result = await toggleBlockUserAction(post.author_id!);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setHidden(true);
      toast.success(result.message ?? "Blocked.");
    });
  }

  if (hidden) return null;

  const removed = post.moderation_status !== "published";

  const actionClass =
    "group/action inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[0.8125rem] tabular-nums text-muted-foreground transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-[1.125rem] [&_svg]:transition-transform [&_svg]:duration-200 active:[&_svg]:scale-90";

  return (
    <article
      className={cn(
        "animate-rise flex gap-3",
        flat ? "px-4 py-4 transition-colors duration-200 hover:bg-muted/30 sm:px-5" : "surface",
        !flat && (variant === "compact" ? "p-4" : "p-4 sm:p-5"),
        removed && !flat && "border-dashed",
        className,
      )}
    >
      {/* ---------------------------------------------------- avatar rail */}
      {authorUsername ? (
        <Link href={`/u/${authorUsername}`} className="shrink-0 self-start" tabIndex={-1} aria-hidden>
          <Avatar src={authorAvatar(post)} name={authorName} seed={post.id} size="md" />
        </Link>
      ) : (
        <Avatar src={null} name={authorName} anonymous seed={post.id} size="md" className="self-start" />
      )}

      <div className="min-w-0 flex-1">
        {/* -------------------------------------------------- header */}
        <header className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[0.9375rem] leading-tight">
              {authorUsername ? (
                <Link href={`/u/${authorUsername}`} className="font-semibold hover:underline">
                  {authorName}
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 font-semibold">
                  <EyeOff className="size-3.5 text-muted-foreground" aria-hidden />
                  Anonymous
                </span>
              )}

              {authorUsername ? <span className="text-muted-foreground">@{authorUsername}</span> : null}

              {isOwner ? (
                <Badge variant="neutral" size="sm">
                  You
                </Badge>
              ) : null}

              <span className="whitespace-nowrap text-muted-foreground">
                <span aria-hidden>· </span>
                {/* Relative time can tick over between the server render and hydration. */}
                <time dateTime={post.created_at} suppressHydrationWarning>
                  {relativeTime(post.created_at)}
                </time>
              </span>
              {post.edited_at ? <span className="text-muted-foreground">(edited)</span> : null}
            </div>

            {!hideChannel || post.category ? (
              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[0.8125rem] text-muted-foreground">
                {!hideChannel ? (
                  <>
                    <Building2 className="size-3.5" aria-hidden />
                    <Link href={`/channels/${post.channel_slug}`} className="hover:text-foreground hover:underline">
                      {post.university_abbreviation ?? post.university_name}
                      {post.campus_name ? ` · ${post.campus_name.replace(/ Campus$/, "")}` : ""}
                    </Link>
                  </>
                ) : null}
                {post.category ? (
                  <Badge variant="neutral" size="sm" className="border-transparent">
                    {CATEGORY_LABEL[post.category]}
                  </Badge>
                ) : null}
              </div>
            ) : null}
          </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Post options">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {post.viewer_can_manage ? (
              <>
                {/* Only the author may edit; moderators can remove but never rewrite. */}
                {isOwner ? (
                  <DropdownMenuItem asChild>
                    <Link href={`/p/${post.id}/edit`}>
                      <Pencil /> Edit post
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                <ConfirmDialog
                  trigger={
                    <DropdownMenuItem destructive onSelect={(event) => event.preventDefault()}>
                      <Trash2 /> {isOwner ? "Delete post" : "Remove post (moderator)"}
                    </DropdownMenuItem>
                  }
                  title={isOwner ? "Delete this post?" : "Remove this post as a moderator?"}
                  description="It will be removed from every feed. Moderation history is retained for safety."
                  confirmLabel="Delete"
                  loading={isPending}
                  onConfirm={handleDelete}
                />
                <DropdownMenuSeparator />
              </>
            ) : null}

            {!isAnonymous && post.author_id && !isOwner ? (
              <ConfirmDialog
                trigger={
                  <DropdownMenuItem destructive onSelect={(event) => event.preventDefault()}>
                    <UserRoundX /> Block @{post.author_username}
                  </DropdownMenuItem>
                }
                title={`Block @${post.author_username}?`}
                description="You will no longer see each other's posts or comments."
                confirmLabel="Block"
                onConfirm={handleBlock}
              />
            ) : null}

            <ReportDialog
              targetType="post"
              targetId={post.id}
              trigger={
                <DropdownMenuItem onSelect={(event) => event.preventDefault()}>
                  <Flag /> Report post
                </DropdownMenuItem>
              }
            />

            {onModerate && post.viewer_can_manage ? (
              <DropdownMenuItem onSelect={() => onModerate(post.id)}>
                <ShieldAlert /> Moderation details
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
        </header>

        {/* -------------------------------------------------- body */}
        {removed ? (
          <div className="mt-3 rounded-xl border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            This post is {post.moderation_status === "hidden" ? "hidden pending review" : "no longer visible"}.
            {isOwner ? " Only you and moderators can see it." : post.viewer_can_manage ? " Only moderators can see it." : ""}
          </div>
        ) : null}

        <div className="mt-2">
          <PostBody body={post.body} resolved={mentions} />
        </div>

        {post.media_path ? (
          <div className="mt-3 overflow-hidden rounded-2xl border border-border bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.media_path}
              alt="Attached image"
              width={post.media_width ?? undefined}
              height={post.media_height ?? undefined}
              loading="lazy"
              decoding="async"
              className="max-h-[28rem] w-full object-cover"
            />
          </div>
        ) : null}

        {post.poll ? <PollCard postId={post.id} poll={post.poll} /> : null}

        {/* -------------------------------------------------- actions */}
        <footer className="-ml-2.5 mt-2 flex max-w-md items-center justify-between">
          <Link
            href={`/p/${post.id}#comments`}
            aria-label={`${post.comment_count} comments`}
            className={cn(actionClass, "hover:bg-info-subtle hover:text-info")}
          >
            <MessageCircle aria-hidden />
            {compactNumber(post.comment_count)}
          </Link>

          <button
            type="button"
            onClick={handleLike}
            aria-pressed={liked}
            aria-label={liked ? `Unlike. ${likeCount} likes` : `Like. ${likeCount} likes`}
            className={cn(actionClass, "hover:bg-danger-subtle hover:text-danger", liked && "text-danger")}
          >
            <HeartIcon filled={liked} />
            {compactNumber(likeCount)}
          </button>

          <button
            type="button"
            onClick={handleShare}
            aria-label="Share this post"
            className={cn(actionClass, "hover:bg-success-subtle hover:text-success")}
          >
            <Share2 aria-hidden />
            <span className="hidden sm:inline">Share</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            aria-pressed={saved}
            aria-label={saved ? "Remove from saved" : "Save privately"}
            className={cn(actionClass, "hover:bg-warning-subtle hover:text-warning", saved && "text-warning")}
          >
            <Bookmark className={cn(saved && "fill-current")} aria-hidden />
            <span className="hidden sm:inline">{saved ? "Saved" : "Save"}</span>
          </button>
        </footer>
      </div>
    </article>
  );
}

/**
 * Anonymous posts must not even hint at an avatar. `author_avatar_url` arrives
 * null from the database, and we pass `anonymous` so the fallback renders the
 * neutral mark regardless.
 */
function authorAvatar(post: PostView): string | null {
  return post.is_anonymous ? null : post.author_avatar_url;
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={filled ? "animate-pop" : undefined}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l8.84 8.84 8.84-8.84a5.5 5.5 0 0 0 0-7.78Z" />
    </svg>
  );
}
