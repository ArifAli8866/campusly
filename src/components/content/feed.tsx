"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, MessageSquareDashed } from "lucide-react";

import { PostCard } from "@/components/content/post-card";
import { Button } from "@/components/ui/button";
import { EmptyState, PostCardSkeleton } from "@/components/ui/primitives";
import type { PostView } from "@/lib/db/types";

export interface FeedFetcher {
  (
    cursor: { createdAt: string; id: string; offset: number } | null,
  ): Promise<{ posts: PostView[]; hasMore: boolean }>;
}

/**
 * Infinite feed with a stable cursor.
 *
 * Pagination is keyset-based on (created_at, id) for "latest", so inserting new
 * posts while a student scrolls cannot cause a duplicate or a skipped page — an
 * OFFSET-based feed has exactly that bug under load.
 */
export function Feed({
  initialPosts,
  initialHasMore,
  fetchMore,
  emptyTitle = "Nothing here yet",
  emptyDescription = "When students post in this community, you will see it here.",
  mentions,
  hideChannel = false,
}: {
  initialPosts: PostView[];
  initialHasMore: boolean;
  fetchMore: FeedFetcher;
  emptyTitle?: string;
  emptyDescription?: string;
  mentions?: Record<string, string>;
  hideChannel?: boolean;
}) {
  const [posts, setPosts] = useState(initialPosts);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const sentinel = useRef<HTMLDivElement | null>(null);

  // Reset when the server sends a fresh first page (filter change, refresh).
  useEffect(() => {
    setPosts(initialPosts);
    setHasMore(initialHasMore);
  }, [initialPosts, initialHasMore]);

  const loadMore = useCallback(async () => {
    if (loading || !hasMore || failed || posts.length === 0) return;
    setLoading(true);
    try {
      const last = posts[posts.length - 1]!;
      // `offset` drives the ranked sorts (trending / most liked), which cannot
      // use a created_at cursor; "latest" uses the keyset cursor.
      const result = await fetchMore({ createdAt: last.created_at, id: last.id, offset: posts.length });
      const seen = new Set(posts.map((post) => post.id));
      const fresh = result.posts.filter((post) => !seen.has(post.id));
      setPosts((current) => [...current, ...fresh]);
      // A page with nothing new means we have caught up — stop, rather than
      // letting the scroll sentinel request the same page forever.
      setHasMore(result.hasMore && fresh.length > 0);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [failed, fetchMore, hasMore, loading, posts]);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasMore || failed) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void loadMore();
      },
      { rootMargin: "600px 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [failed, hasMore, loadMore]);

  function handleDeleted(postId: string) {
    setPosts((current) => current.filter((post) => post.id !== postId));
  }

  if (posts.length === 0) {
    return <EmptyState icon={MessageSquareDashed} title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="space-y-3">
      {/* One continuous timeline: posts are rows in a single sheet. */}
      <div className="surface divide-y divide-border overflow-hidden">
        {posts.map((post) => (
          <PostCard key={post.id} post={post} mentions={mentions} hideChannel={hideChannel} onDeleted={handleDeleted} flat />
        ))}
      </div>

      {loading ? <PostCardSkeleton /> : null}

      {/* Sentinel: also the accessible affordance for keyboard users. */}
      <div ref={sentinel} aria-hidden className="h-px" />

      {failed ? (
        <div className="flex flex-col items-center gap-2 py-3 text-center">
          <p className="text-xs text-muted-foreground">Could not load more posts. Check your connection.</p>
          <Button variant="outline" size="sm" onClick={() => setFailed(false)}>
            Try again
          </Button>
        </div>
      ) : hasMore ? (
        <div className="flex justify-center py-2">
          <Button variant="outline" size="sm" onClick={loadMore} loading={loading} loadingLabel="Loading…">
            <Loader2 className={loading ? "animate-spin" : ""} /> Load more
          </Button>
        </div>
      ) : (
        <p className="py-4 text-center text-xs text-muted-foreground">You have reached the end of this feed.</p>
      )}
    </div>
  );
}
