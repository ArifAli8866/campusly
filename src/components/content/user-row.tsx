import Link from "next/link";

import { FollowButton } from "@/components/content/follow-button";
import { RemoveFollowerButton } from "@/components/content/remove-follower-button";
import { Avatar } from "@/components/ui/primitives";
import type { FollowUser } from "@/lib/db/types";

/** A person in a list: avatar, name, where they study, and a Follow button. */
export function UserRow({
  user,
  compact = false,
  removable = false,
}: {
  user: FollowUser;
  compact?: boolean;
  /** On your own followers list: offer to remove this person as a follower. */
  removable?: boolean;
}) {
  const place = [user.university_abbreviation, user.campus_name?.replace(/ Campus$/, "")].filter(Boolean).join(" · ");

  return (
    <div className={compact ? "flex items-center gap-3" : "flex items-start gap-3 px-4 py-4 sm:px-5"}>
      <Link href={`/u/${user.username}`} className="shrink-0" tabIndex={-1} aria-hidden>
        <Avatar src={user.avatar_url} name={user.display_name} size={compact ? "sm" : "md"} className={compact ? "size-9" : undefined} />
      </Link>

      <div className="min-w-0 flex-1">
        <Link href={`/u/${user.username}`} className="block truncate text-[0.9375rem] font-semibold leading-tight hover:underline">
          {user.display_name}
        </Link>
        <p className="truncate text-[0.8125rem] text-muted-foreground">
          @{user.username}
          {!compact && place ? ` · ${place}` : ""}
        </p>
        {!compact && user.bio ? <p className="mt-1.5 line-clamp-2 text-[0.9375rem] leading-snug">{user.bio}</p> : null}
      </div>

      <FollowButton
        userId={user.id}
        username={user.username}
        isFollowing={Boolean(user.viewer_is_following)}
        size="sm"
        className="shrink-0"
      />
      {removable && !user.is_viewer ? <RemoveFollowerButton userId={user.id} username={user.username} /> : null}
    </div>
  );
}
