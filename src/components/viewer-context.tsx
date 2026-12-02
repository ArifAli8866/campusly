"use client";

import { createContext, useContext } from "react";

/**
 * The signed-in viewer's id, for UI decisions such as "is this my post?".
 *
 * `viewer_can_manage` from the feed RPCs is true for the author *and* for every
 * moderator, so it cannot answer ownership on its own. Comparing the row's
 * `author_id` with this id can: the RPCs only return an anonymous post's
 * author_id to its author, and public posts carry their real author_id.
 *
 * This is presentation only — every write is still authorised server-side.
 */
const ViewerContext = createContext<string | null>(null);

export function ViewerProvider({ userId, children }: { userId: string | null; children: React.ReactNode }) {
  return <ViewerContext.Provider value={userId}>{children}</ViewerContext.Provider>;
}

export function useViewerId(): string | null {
  return useContext(ViewerContext);
}

/** True when the signed-in viewer wrote the content with this author id. */
export function useIsOwner(authorId: string | null | undefined): boolean {
  const viewerId = useViewerId();
  return Boolean(viewerId && authorId && viewerId === authorId);
}
