import "server-only";

import type { Db } from "@/lib/db/interface";
import type { CommentView, PostView } from "@/lib/db/types";

/**
 * Ownership checks that respect the anonymity model.
 *
 * Clients have no SELECT privilege on `posts.author_id` / `comments.author_id`,
 * and Postgres requires that privilege for any WHERE clause that mentions the
 * column too — so `where author_id = me` fails with "permission denied" rather
 * than filtering. Instead we read through the sanitised RPCs, which return the
 * real `author_id` to its owner and null (or someone else's id) to everyone
 * else. `author_id === me` is therefore an exact ownership test that never
 * reveals anyone else's identity.
 */

export async function getOwnedPost(
  db: Db,
  userId: string,
  postId: string,
): Promise<(PostView & { deleted_at: string | null }) | null> {
  const rows = await db.rpc<PostView & { deleted_at: string | null }>("get_post", { p_post_id: postId });
  const post = rows[0];
  return post && post.author_id === userId ? post : null;
}

/** Look a comment up through the sanitised RPCs and return it only if `userId` wrote it. */
export async function getOwnedComment(db: Db, userId: string, commentId: string): Promise<CommentView | null> {
  const rows = await db.select<{ id: string; post_id: string; root_id: string | null; depth: number }>("comments", {
    columns: "id, post_id, root_id, depth",
    where: { id: commentId },
    limit: 1,
  });
  const row = rows[0];
  if (!row) return null;

  let found: CommentView | undefined;

  if (row.depth > 0 && row.root_id && row.root_id !== row.id) {
    const replies = await db.rpc<CommentView>("comment_replies", { p_root_id: row.root_id, p_limit: 100 });
    found = replies.find((comment) => comment.id === commentId);
  } else {
    // Top-level comments are paged 50 at a time, oldest first.
    let cursor: string | null = null;
    let cursorId: string | null = null;
    for (let page = 0; page < 40 && !found; page += 1) {
      const batch: CommentView[] = await db.rpc<CommentView>("post_comments", {
        p_post_id: row.post_id,
        p_cursor: cursor,
        p_cursor_id: cursorId,
        p_limit: 50,
      });
      found = batch.find((comment) => comment.id === commentId);
      if (batch.length < 50) break;
      const last = batch[batch.length - 1]!;
      cursor = last.created_at;
      cursorId = last.id;
    }
  }

  return found && found.author_id === userId ? found : null;
}
