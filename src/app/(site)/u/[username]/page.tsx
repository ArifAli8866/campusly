import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BookOpen,
  Calendar,
  EyeOff,
  GraduationCap,
  Lock,
  Mail,
  MessageSquare,
} from "lucide-react";

import { BRAND } from "@/components/brand";
import { FeedTabs } from "@/components/content/feed-tabs";
import { FollowButton } from "@/components/content/follow-button";
import { PostCard } from "@/components/content/post-card";
import { ShareButton } from "@/components/content/share-button";
import { Avatar, EmptyState } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { compactNumber, pastelFrom } from "@/lib/utils";
import {
  getDmPeer,
  getMentionMaps,
  getMyConfessions,
  getProfilePosts,
  getPublicProfile,
  viewerScope,
} from "@/server/services/queries";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const scope = await viewerScope();
  const profile = await getPublicProfile(scope, username);

  if (!profile) {
    return { title: `Student Not Found — ${BRAND.name}` };
  }

  return {
    title: `${profile.display_name} (@${profile.username}) — ${BRAND.name}`,
    description: profile.bio || `Student at ${profile.university_name ?? "Campusly"}.`,
  };
}

export default async function UserProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ tab?: "posts" | "confessions" }>;
}) {
  const { username } = await params;
  const { tab = "posts" } = await searchParams;
  const scope = await viewerScope();

  const profile = await getPublicProfile(scope, username);
  if (!profile || profile.is_suspended) {
    notFound();
  }

  const isOwner = profile.viewer_is_owner;
  const activeTab = isOwner && tab === "confessions" ? "confessions" : "posts";

  const [posts, confessions] = await Promise.all([
    activeTab === "posts" ? getProfilePosts(scope, profile.id, { limit: 20 }) : [],
    isOwner && activeTab === "confessions" ? getMyConfessions(scope, { limit: 20 }) : [],
  ]);

  // The Message button only appears when a message would actually be accepted.
  const canMessage = !isOwner && scope.userId ? Boolean((await getDmPeer(scope, profile.username))?.can_message) : false;

  const displayedPosts = activeTab === "confessions" ? confessions : posts;
  const mentionMaps = await getMentionMaps(scope, { postIds: displayedPosts.map((p) => p.id) });

  const joined = new Date(profile.created_at).toLocaleDateString("en", { month: "long", year: "numeric" });
  const study = profile.degree_program || profile.department;

  return (
    <div className="mx-auto w-full max-w-[42rem] px-4 pb-6 sm:px-6 lg:pt-6">
      {/* ------------------------------------------------------------ header */}
      <section className="animate-rise surface mt-4 overflow-hidden lg:mt-0">
        <div className={`grain relative isolate h-32 sm:h-44 ${pastelFrom(profile.username)}`}>
          {profile.banner_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.banner_url} alt="" className="size-full object-cover" />
          ) : null}
        </div>

        <div className="px-4 pb-5 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <Avatar
              src={profile.avatar_url}
              name={profile.display_name}
              size="xl"
              className="relative -mt-12 size-24 text-2xl ring-4 ring-card sm:-mt-14 sm:size-28"
            />

            <div className="flex items-center gap-2 pt-3">
              <ShareButton title={`${profile.display_name} on ${BRAND.name}`} label="Share profile" />
              {isOwner ? (
                <Button asChild variant="outline">
                  <Link href="/settings/profile">Edit profile</Link>
                </Button>
              ) : (
                <>
                  {canMessage ? (
                    <Button asChild variant="outline" size="icon" aria-label={`Message ${profile.display_name}`}>
                      <Link href={`/messages/${profile.username}`}>
                        <Mail />
                      </Link>
                    </Button>
                  ) : null}
                  <FollowButton
                    userId={profile.id}
                    username={profile.username}
                    isFollowing={profile.viewer_is_following}
                    followsYou={profile.viewer_is_followed_by}
                  />
                </>
              )}
            </div>
          </div>

          <h1 className="mt-3 text-[1.375rem] font-bold leading-tight tracking-[-0.02em]">{profile.display_name}</h1>
          <p className="flex flex-wrap items-center gap-2 text-[0.9375rem] text-muted-foreground">
            @{profile.username}
            {profile.viewer_is_followed_by ? (
              <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium">Follows you</span>
            ) : null}
          </p>

          {profile.bio ? <p className="mt-3 text-[0.9375rem] leading-relaxed">{profile.bio}</p> : null}

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.875rem] text-muted-foreground">
            {profile.university_name ? (
              <span className="flex items-center gap-1.5">
                <GraduationCap className="size-4" aria-hidden />
                {profile.university_slug ? (
                  <Link href={`/universities/${profile.university_slug}`} className="text-foreground hover:underline">
                    {profile.university_abbreviation ?? profile.university_name}
                  </Link>
                ) : (
                  <span className="text-foreground">{profile.university_abbreviation ?? profile.university_name}</span>
                )}
                {profile.campus_name ? ` · ${profile.campus_name.replace(/ Campus$/, "")}` : ""}
              </span>
            ) : null}

            {study ? (
              <span className="flex items-center gap-1.5">
                <BookOpen className="size-4" aria-hidden /> {study}
                {profile.graduation_year ? ` ’${String(profile.graduation_year).slice(-2)}` : ""}
              </span>
            ) : null}

            <span className="flex items-center gap-1.5">
              <Calendar className="size-4" aria-hidden /> Joined {joined}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[0.9375rem]">
            <Link href={`/u/${profile.username}/following`} className="hover:underline">
              <strong className="font-bold">{compactNumber(profile.following_count)}</strong>{" "}
              <span className="text-muted-foreground">Following</span>
            </Link>
            <Link href={`/u/${profile.username}/followers`} className="hover:underline">
              <strong className="font-bold">{compactNumber(profile.follower_count)}</strong>{" "}
              <span className="text-muted-foreground">{profile.follower_count === 1 ? "Follower" : "Followers"}</span>
            </Link>
            <span>
              <strong className="font-bold">{compactNumber(profile.public_post_count)}</strong>{" "}
              <span className="text-muted-foreground">{profile.public_post_count === 1 ? "Post" : "Posts"}</span>
            </span>
            <span>
              <strong className="font-bold">{compactNumber(profile.channels_joined)}</strong>{" "}
              <span className="text-muted-foreground">{profile.channels_joined === 1 ? "Community" : "Communities"}</span>
            </span>
          </div>

          {profile.interests && profile.interests.length > 0 ? (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {profile.interests.map((interest) => (
                <Link
                  key={interest}
                  href={`/search?q=${encodeURIComponent(interest)}&scope=posts`}
                  className="rounded-full bg-muted px-3 py-1 text-[0.8125rem] transition-colors duration-200 hover:bg-border"
                >
                  #{interest}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* -------------------------------------------------------------- tabs */}
      <FeedTabs
        active={activeTab}
        tabs={[
          { key: "posts", label: "Posts", href: `/u/${profile.username}` },
          ...(isOwner
            ? [
                { key: "confessions", label: "Anonymous", href: `/u/${profile.username}?tab=confessions`, note: "Only you" },
                { key: "saved", label: "Saved", href: "/saved" },
              ]
            : []),
        ]}
      />

      {activeTab === "confessions" ? (
        <div className="mt-4 flex items-center gap-2.5 rounded-2xl bg-butter px-4 py-3 text-[0.8125rem] text-ink-950">
          <Lock className="size-4 shrink-0" aria-hidden />
          <span>Only you can see this list. Other students cannot trace these posts to your profile.</span>
        </div>
      ) : null}

      {/* ---------------------------------------------------------- timeline */}
      <div className="mt-4">
        {displayedPosts.length > 0 ? (
          <div className="surface divide-y divide-border overflow-hidden">
            {displayedPosts.map((post) => (
              <PostCard key={post.id} post={post} mentions={mentionMaps.flat} flat />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={activeTab === "confessions" ? EyeOff : MessageSquare}
            title={activeTab === "confessions" ? "No anonymous posts yet" : "No public posts yet"}
            description={
              activeTab === "confessions"
                ? "Posts you share anonymously are listed here, privately, for your reference."
                : `${profile.display_name} hasn't posted anything publicly yet.`
            }
            action={
              isOwner ? (
                <Button asChild size="sm">
                  <Link href="/compose">Write a post</Link>
                </Button>
              ) : undefined
            }
          />
        )}
      </div>
    </div>
  );
}
