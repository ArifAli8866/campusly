import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Lock, Users } from "lucide-react";

import { BRAND } from "@/components/brand";
import { FeedTabs } from "@/components/content/feed-tabs";
import { UserRow } from "@/components/content/user-row";
import { EmptyState } from "@/components/ui/primitives";
import { getFollowList, getPublicProfile, viewerScope } from "@/server/services/queries";

export const dynamic = "force-dynamic";

type Kind = "followers" | "following";

function parseKind(value: string): Kind | null {
  return value === "followers" || value === "following" ? value : null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string; list: string }>;
}): Promise<Metadata> {
  const { username, list } = await params;
  const kind = parseKind(list);
  return {
    title: kind ? `${kind === "followers" ? "Followers of" : "Followed by"} @${username} — ${BRAND.name}` : BRAND.name,
    robots: { index: false, follow: false },
  };
}

export default async function FollowListPage({
  params,
}: {
  params: Promise<{ username: string; list: string }>;
}) {
  const { username, list } = await params;
  const kind = parseKind(list);
  if (!kind) notFound();

  const scope = await viewerScope();
  const profile = await getPublicProfile(scope, username);
  if (!profile || profile.is_suspended) notFound();

  // A private profile shares its lists only with its owner.
  const hidden = profile.profile_visibility === "private" && !profile.viewer_is_owner;
  const people = hidden ? [] : await getFollowList(scope, profile.username, kind, { limit: 100 });

  return (
    <div className="mx-auto w-full max-w-[42rem] px-4 pb-6 sm:px-6">
      <header className="flex items-center gap-3 py-4">
        <Link
          href={`/u/${profile.username}`}
          aria-label="Back to profile"
          className="flex size-9 shrink-0 items-center justify-center rounded-full transition-colors duration-200 hover:bg-muted"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold leading-tight tracking-[-0.02em]">{profile.display_name}</h1>
          <p className="truncate text-[0.8125rem] text-muted-foreground">@{profile.username}</p>
        </div>
      </header>

      <FeedTabs
        active={kind}
        tabs={[
          { key: "followers", label: "Followers", href: `/u/${profile.username}/followers`, note: String(profile.follower_count) },
          { key: "following", label: "Following", href: `/u/${profile.username}/following`, note: String(profile.following_count) },
        ]}
      />

      <div className="mt-4">
        {hidden ? (
          <EmptyState icon={Lock} title="This list is private" description={`@${profile.username} keeps their followers and following private.`} />
        ) : people.length > 0 ? (
          <div className="surface divide-y divide-border overflow-hidden">
            {people.map((person) => (
              <UserRow key={person.id} user={person} removable={profile.viewer_is_owner && kind === "followers"} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Users}
            title={kind === "followers" ? "No followers yet" : "Not following anyone yet"}
            description={
              kind === "followers"
                ? "When someone follows this profile, they will show up here."
                : "People this profile follows will show up here."
            }
          />
        )}
      </div>
    </div>
  );
}
