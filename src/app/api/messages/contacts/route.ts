import { NextResponse } from "next/server";

import { getDmContacts, viewerScope } from "@/server/services/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** People the viewer can start a conversation with, optionally filtered. */
export async function GET(request: Request) {
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 40);

  try {
    const scope = await viewerScope();
    if (!scope.userId) return NextResponse.json({ error: "Sign in to send messages." }, { status: 401 });
    return NextResponse.json({ contacts: await getDmContacts(scope, query.length >= 2 ? query : null) });
  } catch {
    return NextResponse.json({ error: "Could not load people. Please try again." }, { status: 500 });
  }
}
