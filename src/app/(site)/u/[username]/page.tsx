import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Calendar,
  EyeOff,
  GraduationCap,
  Lock,
  MessageSquare,
} from "lucide-react";

import { BRAND } from "@/components/brand";
import { PostCard } from "@/components/content/post-card";
import { Avatar, Badge, EmptyState } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { compactNumber } from "@/lib/utils";
import {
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

  const displayedPosts = activeTab === "confessions" ? confessions : posts;
  const mentionMaps = await getMentionMaps(scope, { postIds: displayedPosts.map((p) => p.id) });

  const tints = ["bg-sky", "bg-periwinkle", "bg-mint", "bg-butter", "bg-peach", "bg-rose"] as const;
  const tint = tints[[...profile.username].reduce((sum, char) => sum + char.charCodeAt(0), 0) % tints.length]!;
  const tabClass = (active: boolean) =>
    `flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-1 pb-3 text-[0.9375rem] transition-colors duration-200 ${
      active
        ? "border-foreground font-semibold text-foreground"
        : "border-transparent text-muted-foreground hover:text-foreground"
    }`;

  return (
    <div className="mx-auto w-full max-w-[44rem] px-4 py-4 sm:px-6 lg:py-8">
      {/* ------------------------------------------------------------ header */}
      <div className="animate-rise">
        <div className={`panel grain h-36 sm:h-48 ${tint}`}>
          {profile.banner_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.banner_url} alt="" className="size-full object-cover" />
          ) : null}
        </div>

        <div className="px-2 sm:px-4">
          <div className="-mt-12 flex items-end justify-between gap-3 sm:-mt-14">
            <Avatar
              src={profile.avatar_url}
              name={profile.display_name}
              size="xl"
              className="relative size-24 text-2xl ring-4 ring-background sm:size-28"
            />

            {isOwner ? (
              <Button asChild variant="outline">
                <Link href="/settings/profile">Edit profile</Link>
              </Button>
            ) : null}
          </div>

          <h1 className="text-title mt-4">{profile.display_name}</h1>
          <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">@{profile.username}</p>

          {profile.bio ? <p className="mt-4 max-w-xl text-[1.0625rem] leading-relaxed">{profile.bio}</p> : null}

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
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

            {profile.department || profile.degree_program ? (
              <span>{profile.degree_program || profile.department}</span>
            ) : null}

            {profile.graduation_year ? (
              <span className="flex items-center gap-1.5">
                <Calendar className="size-4" aria-hidden /> Class of {profile.graduation_year}
              </span>
            ) : null}
          </div>

          {profile.interests && profile.interests.length > 0 ? (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {profile.interests.map((interest) => (
                <Badge key={interest} variant="neutral" size="lg" className="border-transparent">
                  {interest}
                </Badge>
              ))}
            </div>
          ) : null}

          <dl className="mt-6 flex gap-8">
            <div>
              <dd className="font-serif text-3xl leading-none tracking-[-0.02em]">
                {compactNumber(profile.public_post_count)}
              </dd>
              <dt className="mt-1 text-[0.8125rem] text-muted-foreground">Public posts</dt>
            </div>
            <div>
              <dd className="font-serif text-3xl leading-none tracking-[-0.02em]">
                {compactNumber(profile.channels_joined)}
              </dd>
              <dt className="mt-1 text-[0.8125rem] text-muted-foreground">Communities</dt>
            </div>
          </dl>
        </div>
      </div>

      {/* -------------------------------------------------------------- tabs */}
      <div className="mt-8">
        <div className="no-scrollbar flex items-center gap-6 overflow-x-auto border-b border-border px-2 sm:px-4">
          <Link href={`/u/${profile.username}?tab=posts`} className={tabClass(activeTab === "posts")}>
            <MessageSquare className="size-4" aria-hidden />
            Posts
          </Link>

          {isOwner ? (
            <Link href={`/u/${profile.username}?tab=confessions`} className={tabClass(activeTab === "confessions")}>
              <EyeOff className="size-4" aria-hidden />
              My anonymous posts
              <Badge variant="neutral" size="sm">
                Only you
              </Badge>
            </Link>
          ) : null}
        </div>

        {/* Tab Description note */}
        {activeTab === "confessions" ? (
          <div className="mt-4 flex items-center gap-2.5 rounded-2xl bg-butter px-4 py-3 text-[0.8125rem] text-ink-950">
            <Lock className="size-4 shrink-0" />
            <span>
              This list is private to you. Other students cannot see this tab or trace these confessions to your profile.
            </span>
          </div>
        ) : null}

        {/* Feed */}
        <div className="mt-6 space-y-4">
          {displayedPosts.length > 0 ? (
            displayedPosts.map((post) => (
              <PostCard key={post.id} post={post} mentions={mentionMaps.flat} />
            ))
          ) : (
            <>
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
                      <Link href="/compose">Share a post</Link>
                    </Button>
                  ) : undefined
                }
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
