"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Eye, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

import { Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Field, Input, InlineAlert, Textarea } from "@/components/ui/fields";
import { deanonymisePostAction } from "@/server/actions/admin";

/** Accepts a raw post id or any Campusly post URL (/p/<id> or /post/<id>). */
function extractPostId(value: string): string {
  const match = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(value);
  return match ? match[1]!.toLowerCase() : value.trim();
}

export function AdminDeanonymise() {
  const [isPending, startTransition] = useTransition();
  const [post, setPost] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<{ username: string; displayName: string; postId: string } | null>(null);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setRevealed(null);

    const postId = extractPostId(post);
    const formData = new FormData();
    formData.set("postId", postId);
    formData.set("reason", reason);

    startTransition(async () => {
      const result = await deanonymisePostAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(result.message ?? "Identity disclosed.");
      setRevealed({ ...result.data!, postId });
      setReason("");
    });
  }

  return (
    <Card className="max-w-2xl space-y-4 p-5">
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden />
        <div>
          <h2 className="text-[0.9375rem] font-semibold">Reveal the author of an anonymous post</h2>
          <p className="mt-1 text-[0.8125rem] text-muted-foreground">
            Only for credible threats, doxxing or legal requests. The database writes your account, the time and your reason
            to an immutable audit log before returning anything.
          </p>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <Field label="Post link or ID" htmlFor="deanon-post" hint="Paste the post URL, e.g. /p/…">
          <Input id="deanon-post" value={post} onChange={(event) => setPost(event.target.value)} required autoComplete="off" />
        </Field>
        <Field label="Reason for disclosure" htmlFor="deanon-reason" hint="At least 10 characters. This is permanent.">
          <Textarea
            id="deanon-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            minLength={10}
            maxLength={500}
            rows={3}
            required
          />
        </Field>
        {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
        <div className="flex justify-end">
          <Button type="submit" variant="danger" size="sm" loading={isPending} disabled={reason.trim().length < 10 || !post.trim()}>
            <Eye /> Reveal author
          </Button>
        </div>
      </form>

      {revealed ? (
        <InlineAlert tone="warning" title="Author disclosed — logged to the audit trail">
          <p>
            <Link href={`/p/${revealed.postId}`} className="underline underline-offset-2">
              This post
            </Link>{" "}
            was written by <strong>{revealed.displayName}</strong>{" "}
            <Link href={`/u/${revealed.username}`} className="underline underline-offset-2">
              @{revealed.username}
            </Link>
            . Handle this information under the community guidelines; do not share it beyond the case.
          </p>
        </InlineAlert>
      ) : null}
    </Card>
  );
}
