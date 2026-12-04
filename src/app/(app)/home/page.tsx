import type { Metadata } from "next";
import Link from "next/link";
import { Compass, Flame, Layers, Plus, Sparkles } from "lucide-react";

import { Composer, type ComposerChannel } from "@/components/content/composer";
import { FeedTabs } from "@/components/content/feed-tabs";
import { FeedView } from "@/components/content/feed-view";
import { UserRow } from "@/components/content/user-row";
import { EmptyState } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { FEED_PAGE_SIZE } from "@/lib/constants";
import { cn, compactNumber, pastelFrom } from "@/lib/utils";
import { requireOnboarded } from "@/server/auth/context";
import {
  getFeed,
  getMentionMaps,
  getMyChannels,
  getRecommendedChannels,
  getSuggestedFollows,
  getTrendingTopics,
  getWeeklyHighlights,
} from "@/server/services/queries";

export const metadata: Metadata = {
  title: "Home",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const TABS = {
  following: { sort: "following", empty: "Your communities are quiet right now", hint: "Nothing yet from the communities you joined or the people you follow. Be the first to write something." },
  trending: { sort: "trending", empty: "Nothing is trending yet", hint: "Posts appear here as students like and comment on them." },
  latest: { sort: "latest", empty: "No posts yet", hint: "New posts from every campus appear here." },
} as const;

export default async function HomePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const context = await requireOnboarded("/home");
  const { tab: requestedTab } = await searchParams;
  const tab = requestedTab && requestedTab in TABS ? (requestedTab as keyof typeof TABS) : "following";
  const scope = { db: context.db, userId: context.id };

  const [myChannels, firstPage, highlights, topics, recommended, suggestions] = await Promise.all([
    getMyChannels(scope, 60),
    getFeed(scope, {
      sort: tab === "following" ? "latest" : TABS[tab].sort,
      limit: FEED_PAGE_SIZE,
      followingOnly: tab === "following",
    }),
    getWeeklyHighlights(scope, 3),
    getTrendingTopics(scope, { limit: 8, days: 30 }),
    getRecommendedChannels(scope, 4),
    getSuggestedFollows(scope, 4),
  ]);

  const mentionMaps = await getMentionMaps(scope, { postIds: firstPage.map((post) => post.id) });

  const composerChannels: ComposerChannel[] = myChannels.map((channel) => ({
    id: channel.channel_id,
    slug: channel.channel_slug,
    name: channel.university_abbreviation ?? channel.university_name,
    label: `${channel.university_abbreviation ?? channel.university_name} · ${channel.campus_name.replace(/ Campus$/, "")}`,
  }));

  const joinedAny = composerChannels.length > 0;

  return (
    <div className="mx-auto w-full max-w-[68rem] px-4 pb-6 sm:px-6">
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
        {/* ---------------------------------------------------------- main column */}
        <div className="mx-auto w-full min-w-0 max-w-[42rem] space-y-4">
          <h1 className="sr-only">Home</h1>

          <FeedTabs
            active={tab}
            className="!mt-0"
            tabs={[
              { key: "following", label: "Following", href: "/home" },
              { key: "trending", label: "Trending", href: "/home?tab=trending" },
              { key: "latest", label: "Latest", href: "/home?tab=latest" },
            ]}
          />

          {/* Communities, as a row of bubbles */}
          <ul className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-1 pt-1 sm:mx-0 sm:px-1">
            <li className="w-[4.5rem] shrink-0">
              <Link href="/explore" className="group flex flex-col items-center gap-1.5 text-center">
                <span className="flex size-16 items-center justify-center rounded-full border border-dashed border-border-strong text-muted-foreground transition-colors duration-200 group-hover:border-foreground group-hover:text-foreground">
                  <Plus className="size-6" strokeWidth={1.6} aria-hidden />
                </span>
                <span className="w-full truncate text-xs text-muted-foreground">Discover</span>
              </Link>
            </li>
            {myChannels.slice(0, 12).map((channel) => {
              const short = channel.university_abbreviation ?? channel.university_name;
              return (
                <li key={channel.channel_id} className="w-[4.5rem] shrink-0">
                  <Link href={`/channels/${channel.channel_slug}`} className="group flex flex-col items-center gap-1.5 text-center">
                    <span
                      className={cn(
                        "flex size-16 items-center justify-center overflow-hidden rounded-full ring-2 ring-offset-2 ring-offset-background transition-transform duration-300 ease-out group-hover:scale-105",
                        channel.week_post_count > 0 ? "ring-foreground" : "ring-border-strong",
                        pastelFrom(channel.channel_slug),
                      )}
                    >
                      {channel.university_logo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={channel.university_logo_url} alt="" className="size-full bg-white object-contain p-2" />
                      ) : (
                        <span className="font-serif text-sm text-ink-950">{short.replace(/[^A-Za-z]/g, "").slice(0, 4)}</span>
                      )}
                    </span>
                    <span className="w-full truncate text-xs">{channel.campus_name.replace(/ Campus$/, "")}</span>
                  </Link>
                </li>
              );
            })}
          </ul>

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
          ) : null}

          {!joinedAny && tab === "following" && firstPage.length === 0 ? (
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
          ) : (
            <FeedView
              query={{ sort: TABS[tab].sort, channelId: undefined }}
              initialPosts={firstPage}
              initialHasMore={firstPage.length === FEED_PAGE_SIZE}
              mentions={mentionMaps.flat}
              emptyTitle={TABS[tab].empty}
              emptyDescription={TABS[tab].hint}
            />
          )}
        </div>

        {/* -------------------------------------------------------------- sidebar */}
        <aside className="hidden xl:block">
          <div className="sticky top-6 space-y-4 pt-6">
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

            {suggestions.length > 0 ? (
              <section className="surface p-5">
                <h2 className="text-sm font-semibold">Who to follow</h2>
                <ul className="mt-4 space-y-3.5">
                  {suggestions.map((person) => (
                    <li key={person.id}>
                      <UserRow user={person} compact />
                    </li>
                  ))}
                </ul>
                <Link href="/discover" className="mt-4 inline-block text-[0.8125rem] font-medium text-accent hover:underline">
                  Show more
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
