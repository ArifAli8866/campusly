import { NextResponse } from "next/server";

import { DM_PAGE_SIZE } from "@/lib/constants";
import { getDmPeer, getDmThread, viewerScope } from "@/server/services/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const USERNAME = /^[a-z0-9_.]{2,40}$/i;

/**
 * One thread, for the open conversation to poll.
 *
 * POST rather than GET because it can also mark the thread as read. Everything
 * goes through the dm_* database functions, which only ever answer for the
 * signed-in viewer's own conversations.
 *
 *   { with: username, before?: iso timestamp, read?: boolean }
 */
export async function POST(request: Request) {
  const input = (await request.json().catch(() => null)) as { with?: unknown; before?: unknown; read?: unknown } | null;
  const username = typeof input?.with === "string" ? input.with : "";
  const before = typeof input?.before === "string" && !Number.isNaN(Date.parse(input.before)) ? input.before : null;

  if (!USERNAME.test(username)) {
    return NextResponse.json({ error: "A valid username is required." }, { status: 400 });
  }

  try {
    const scope = await viewerScope();
    if (!scope.userId) return NextResponse.json({ error: "Sign in to read messages." }, { status: 401 });

    if (input?.read === true && !before) {
      await scope.db.rpc("dm_mark_read", { p_username: username });
    }

    const [peer, messages] = await Promise.all([
      getDmPeer(scope, username),
      getDmThread(scope, username, { before, limit: DM_PAGE_SIZE }),
    ]);

    if (!peer) return NextResponse.json({ error: "This conversation is not available." }, { status: 404 });

    return NextResponse.json({ peer, messages, hasMore: messages.length === DM_PAGE_SIZE });
  } catch {
    return NextResponse.json({ error: "Could not load messages. Please try again." }, { status: 500 });
  }
}
