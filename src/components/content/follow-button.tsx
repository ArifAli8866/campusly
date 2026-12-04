"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button, type ButtonProps } from "@/components/ui/button";
import { useViewerId } from "@/components/viewer-context";
import { cn } from "@/lib/utils";
import { toggleFollowAction } from "@/server/actions/social";

/**
 * Follow / unfollow.
 *
 * Optimistic: the button flips at once and is reconciled with the server's
 * answer. The primary key on (follower, followee) makes a double tap harmless.
 * It renders nothing for your own profile.
 */
export function FollowButton({
  userId,
  username,
  isFollowing,
  followsYou = false,
  size = "md",
  className,
}: {
  userId: string;
  username: string;
  isFollowing: boolean;
  /** Shows "Follow back" instead of "Follow". */
  followsYou?: boolean;
  size?: ButtonProps["size"];
  className?: string;
}) {
  const router = useRouter();
  const viewerId = useViewerId();
  const [following, setFollowing] = useState(isFollowing);
  const [isPending, startTransition] = useTransition();

  if (viewerId === userId) return null;

  if (!viewerId) {
    return (
      <Button asChild size={size} className={className}>
        <Link href={`/login?next=/u/${username}`}>Follow</Link>
      </Button>
    );
  }

  function toggle() {
    const next = !following;
    setFollowing(next);

    startTransition(async () => {
      const result = await toggleFollowAction(userId);
      if (!result.ok) {
        setFollowing(!next);
        toast.error(result.error);
        return;
      }
      setFollowing(result.data?.following ?? next);
      router.refresh();
    });
  }

  return (
    <Button
      type="button"
      variant={following ? "outline" : "primary"}
      size={size}
      onClick={toggle}
      disabled={isPending}
      aria-pressed={following}
      aria-label={following ? `Unfollow @${username}` : `Follow @${username}`}
      className={cn("group/follow min-w-[6.25rem]", following && "hover:border-danger/40 hover:bg-danger-subtle hover:text-danger", className)}
    >
      {following ? (
        <>
          <span className="group-hover/follow:hidden">Following</span>
          <span className="hidden group-hover/follow:inline">Unfollow</span>
        </>
      ) : followsYou ? (
        "Follow back"
      ) : (
        "Follow"
      )}
    </Button>
  );
}
