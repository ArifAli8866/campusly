import { NextResponse } from "next/server";

import { getDmInbox, viewerScope } from "@/server/services/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in viewer's conversations, for the inbox to refresh itself. */
export async function GET() {
  try {
    const scope = await viewerScope();
    if (!scope.userId) return NextResponse.json({ error: "Sign in to read messages." }, { status: 401 });
    return NextResponse.json({ conversations: await getDmInbox(scope) });
  } catch {
    return NextResponse.json({ error: "Could not load messages. Please try again." }, { status: 500 });
  }
}
