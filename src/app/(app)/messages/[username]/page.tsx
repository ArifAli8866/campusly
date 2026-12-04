import { notFound } from "next/navigation";

import { Thread } from "@/components/messages/thread";
import { DM_PAGE_SIZE } from "@/lib/constants";
import { requireOnboarded } from "@/server/auth/context";
import { getDmPeer, getDmThread } from "@/server/services/queries";

export const dynamic = "force-dynamic";

export default async function ThreadPage({ params }: { params: Promise<{ username: string }> }) {
  const { username: raw } = await params;
  const username = decodeURIComponent(raw).replace(/^@/, "").toLowerCase();

  const context = await requireOnboarded(`/messages/${username}`);
  const scope = { db: context.db, userId: context.id };

  const [peer, messages] = await Promise.all([
    getDmPeer(scope, username),
    getDmThread(scope, username, { limit: DM_PAGE_SIZE }),
  ]);

  // Unknown, suspended, blocked — or your own username.
  if (!peer) notFound();

  // Keyed by the peer so moving between threads starts from a clean slate.
  return <Thread key={peer.id} peer={peer} initialMessages={messages} initialHasMore={messages.length === DM_PAGE_SIZE} />;
}
