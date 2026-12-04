"use server";

import { DM_MAX_LENGTH, RATE_LIMITS } from "@/lib/constants";
import { DatabaseError } from "@/lib/db/interface";
import { requireUser } from "@/server/auth/context";
import { assertRateLimit } from "@/server/lib/rate-limit";
import { fail, ok, okWith, runAction, type ActionResult } from "@/server/lib/results";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Send a direct message.
 *
 * The database decides whether it is allowed — the recipient's "who can
 * message me" setting, blocks and suspensions all live in `dm_send` — so there
 * is no way to reach someone's inbox by calling this with a crafted id.
 */
export async function sendMessageAction(
  recipientId: string,
  body: string,
): Promise<ActionResult<{ id: string; body: string; created_at: string }>> {
  return runAction(async () => {
    const context = await requireUser();
    if (!UUID.test(recipientId)) return fail("We could not find that person.");

    const text = String(body ?? "").trim();
    if (!text) return fail("Write a message first.");
    if (text.length > DM_MAX_LENGTH) return fail(`Messages can be up to ${DM_MAX_LENGTH} characters.`);

    await assertRateLimit(context.db, "dm", RATE_LIMITS.dm);

    try {
      const rows = await context.db.rpc<{ id: string; body: string; created_at: string }>("dm_send", {
        p_recipient: recipientId,
        p_body: text,
      });
      if (!rows[0]) return fail("Your message could not be sent. Please try again.");
      const sent = rows[0];
      // The local database returns a Date here; the thread expects a string.
      return okWith({
        id: sent.id,
        body: sent.body,
        created_at: typeof sent.created_at === "string" ? sent.created_at : new Date(sent.created_at).toISOString(),
      });
    } catch (error) {
      if (error instanceof DatabaseError && /dm_not_allowed/.test(error.message)) {
        return fail("You can't message this person.");
      }
      throw error;
    }
  });
}

/** Take back one of your own messages. The other person sees "Message deleted". */
export async function deleteMessageAction(messageId: string): Promise<ActionResult> {
  return runAction(async () => {
    const context = await requireUser();
    if (!UUID.test(messageId)) return fail("That message is no longer available.");
    const rows = await context.db.rpc<{ dm_delete_message: boolean }>("dm_delete_message", { p_message_id: messageId });
    if (!rows[0]?.dm_delete_message) return fail("That message is no longer available.");
    return ok();
  });
}
