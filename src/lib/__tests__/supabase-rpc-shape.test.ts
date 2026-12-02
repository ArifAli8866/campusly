import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

import { createSupabaseDb } from "@/lib/db/supabase-db";

/**
 * PostgREST returns scalar functions (jsonb/boolean/integer) as a bare value,
 * while the local adapter yields `[{ <fn>: value }]`. Callers are written for
 * the local shape, so the Supabase adapter must normalise — otherwise every
 * community page 404s in production (channel_overview reads undefined).
 */
function fakeClient(data: unknown): SupabaseClient {
  return { rpc: async () => ({ data, error: null }) } as unknown as SupabaseClient;
}

describe("supabase adapter rpc() result shape", () => {
  it("wraps a scalar jsonb result under the function name", async () => {
    const db = createSupabaseDb(fakeClient({ id: "c1", slug: "nust-h12" }), { actorId: null });
    const rows = await db.rpc<{ channel_overview: { slug: string } }>("channel_overview", { p_slug: "nust-h12" });
    expect(rows[0]?.channel_overview?.slug).toBe("nust-h12");
  });

  it("wraps boolean and integer scalars, including false and 0", async () => {
    const limited = await createSupabaseDb(fakeClient(false), { actorId: "u" }).rpc<{ rate_limit_check: boolean }>(
      "rate_limit_check",
    );
    expect(limited[0]?.rate_limit_check).toBe(false);

    const unread = await createSupabaseDb(fakeClient(0), { actorId: "u" }).rpc<{ unread_notification_count: number }>(
      "unread_notification_count",
    );
    expect(unread[0]?.unread_notification_count).toBe(0);
  });

  it("maps a null scalar to a null field rather than a missing row", async () => {
    const rows = await createSupabaseDb(fakeClient(null), { actorId: null }).rpc<{ channel_overview: unknown }>(
      "channel_overview",
    );
    expect(rows[0]?.channel_overview ?? null).toBeNull();
  });

  it("passes set-returning results through unchanged", async () => {
    const data = [{ id: "p1" }, { id: "p2" }];
    const rows = await createSupabaseDb(fakeClient(data), { actorId: null }).rpc<{ id: string }>("feed_posts");
    expect(rows).toEqual(data);
  });
});
