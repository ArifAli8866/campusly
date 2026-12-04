import type { Metadata } from "next";
import Link from "next/link";
import { Compass, Flame, Layers, Sparkles } from "lucide-react";

import { Composer, type ComposerChannel } from "@/components/content/composer";
import { FeedView } from "@/components/content/feed-view";
import { EmptyState } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { FEED_PAGE_SIZE } from "@/lib/constants";
import { compactNumber } from "@/lib/utils";
import { requireOnboarded } from "@/server/auth/context";
import {
  getFeed,
  getMentionMaps,
  getMyChannels,
  getRecommendedChannels,
  getTrendingTopics,
  getWeeklyHighlights,
} from "@/server/services/queries";

export const metadata: Metadata = {
  title: "Home",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const context = await requireOnboarded("/home");
  const scope = { db: context.db, userId: context.id };

  const [myChannels, firstPage, highlights, topics, recommended] = await Promise.all([
    getMyChannels(scope, 60),
    getFeed(scope, { sort: "latest", limit: FEED_PAGE_SIZE, followingOnly: true }),
    getWeeklyHighlights(scope, 3),
    getTrendingTopics(scope, { limit: 8, days: 30 }),
    getRecommendedChannels(scope, 4),
  ]);

  const mentionMaps = await getMentionMaps(scope, { postIds: firstPage.map((post) => post.id) });

  const composerChannels: ComposerChannel[] = myChannels.map((channel) => ({
    id: channel.channel_id,
    slug: channel.channel_slug,
    name: channel.university_abbreviation ?? channel.university_name,
    label: `${channel.university_abbreviation ?? channel.university_name} · ${channel.campus_name.replace(/ Campus$/, "")}`,
  }));

  const joinedAny = composerChannels.length > 0;

  const firstName = context.profile.displayName.split(" ")[0];

  return (
    <div className="mx-auto w-full max-w-[68rem] px-4 py-6 sm:px-6 lg:py-8">
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
        {/* ---------------------------------------------------------- main column */}
        <div className="mx-auto w-full min-w-0 max-w-[42rem] space-y-5">
          <header>
            <h1 className="text-heading">Hello, {firstName}</h1>
            <p className="mt-1 text-[0.9375rem] text-muted-foreground">
              The latest from the communities you&rsquo;ve joined.
            </p>
          </header>

          {joinedAny ? (
            <Composer
              collapsible
              channels={composerChannels}
              defaultChannelId={composerChannels[0]!.id}
              currentUser={{
                displayName: context.profile.displayName,
                username: context.profile.username,
                avatarUrl: context.profile.avatarUrl,
              }}
            />
          ) : (
            <EmptyState
              icon={Layers}
              title="You have not joined a community yet"
              description="Join your campus community to see its posts here and to publish your first post."
              action={
                <Button asChild>
                  <Link href="/explore">
                    <Compass /> Find my campus
                  </Link>
                </Button>
              }
            />
          )}

          {joinedAny ? (
            <FeedView
              query={{ sort: "following", channelId: undefined }}
              initialPosts={firstPage}
              initialHasMore={firstPage.length === FEED_PAGE_SIZE}
              mentions={mentionMaps.flat}
              emptyTitle="Your communities are quiet right now"
              emptyDescription="No posts in the communities you have joined yet. Be the first to write something."
            />
          ) : null}
        </div>

        {/* -------------------------------------------------------------- sidebar */}
        <aside className="hidden xl:block">
          <div className="sticky top-8 space-y-4">
            {myChannels.length > 0 ? (
              <section className="rounded-3xl bg-mint p-5 text-ink-950">
                <h2 className="eyebrow">Your communities</h2>
                <ul className="mt-3 space-y-1">
                  {myChannels.slice(0, 5).map((channel) => (
                    <li key={channel.channel_id}>
                      <Link
                        href={`/channels/${channel.channel_slug}`}
                        className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-sm transition-colors duration-200 hover:bg-white/50"
                      >
                        <span className="truncate font-medium">
                          {channel.university_abbreviation ?? channel.university_name}
                        </span>
                        <span className="shrink-0 truncate text-[0.8125rem] text-ink-950/60">
                          {channel.campus_name.replace(/ Campus$/, "")}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link href="/joined" className="mt-3 inline-block text-[0.8125rem] font-medium underline-offset-4 hover:underline">
                  See all
                </Link>
              </section>
            ) : null}

            {topics.length > 0 ? (
              <section className="surface p-5">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Flame className="size-4" aria-hidden />
                  Trending topics
                </h2>
                <ul className="mt-3 space-y-0.5">
                  {topics.slice(0, 6).map((topic) => (
                    <li key={topic.topic}>
                      <Link
                        href={`/search?q=${encodeURIComponent(topic.topic)}&scope=posts`}
                        className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-sm transition-colors duration-200 hover:bg-muted"
                      >
                        <span className="truncate">{topic.topic}</span>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                          {compactNumber(topic.post_count)} posts
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {highlights.length > 0 ? (
              <section className="surface p-5">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Sparkles className="size-4" aria-hidden />
                  Highlights this week
                </h2>
                <ul className="mt-3 space-y-3.5">
                  {highlights.map((post) => (
                    <li key={post.id}>
                      <Link href={`/p/${post.id}`} className="group block">
                        <span className="line-clamp-2 font-serif text-[1.0625rem] leading-snug group-hover:underline">
                          {post.body}
                        </span>
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {compactNumber(post.like_count)} likes · {compactNumber(post.comment_count)} comments
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {recommended.length > 0 ? (
              <section className="surface p-5">
                <h2 className="text-sm font-semibold">Communities you might like</h2>
                <ul className="mt-3 space-y-3">
                  {recommended.map((channel) => (
                    <li key={channel.channel_id}>
                      <Link href={`/channels/${channel.channel_slug}`} className="group block">
                        <span className="block truncate text-sm font-medium group-hover:underline">
                          {channel.university_name}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {channel.campus_name} · {compactNumber(channel.member_count)} members
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <Button asChild variant="subtle" size="sm" className="mt-4 w-full">
                  <Link href="/explore">Browse all communities</Link>
                </Button>
              </section>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
