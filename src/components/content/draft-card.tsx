"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EyeOff, PenLine, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge, Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/overlays";
import { CATEGORY_LABEL } from "@/lib/constants";
import type { PostCategory } from "@/lib/db/types";
import { relativeTime } from "@/lib/utils";
import { deleteDraftAction, publishDraftAction } from "@/server/actions/posts";

export interface DraftItem {
  id: string;
  body: string;
  isAnonymous: boolean;
  category: string | null;
  updatedAt: string;
  channelLabel: string | null;
  canPublish: boolean;
}

export function DraftCard({ draft }: { draft: DraftItem }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function publish() {
    const formData = new FormData();
    formData.set("draftId", draft.id);
    startTransition(async () => {
      const result = await publishDraftAction(formData);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(draft.isAnonymous ? "Posted anonymously." : "Posted.");
      router.push(`/p/${result.data!.postId}`);
    });
  }

  function discard() {
    startTransition(async () => {
      const result = await deleteDraftAction(draft.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Draft discarded.");
      router.refresh();
    });
  }

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {draft.isAnonymous ? (
          <Badge variant="neutral" size="sm">
            <EyeOff className="size-2.5" /> Anonymous
          </Badge>
        ) : (
          <Badge variant="subtle" size="sm">
            Public
          </Badge>
        )}
        {draft.category ? (
          <Badge variant="neutral" size="sm">
            {CATEGORY_LABEL[draft.category as PostCategory] ?? draft.category}
          </Badge>
        ) : null}
        <span>{draft.channelLabel ?? "No community chosen"}</span>
        <span className="ml-auto">Saved {relativeTime(draft.updatedAt)}</span>
      </div>

      <p className="mt-3 line-clamp-4 whitespace-pre-wrap break-words text-[0.9375rem] leading-relaxed">
        {draft.body.trim() || <span className="italic text-muted-foreground">Empty draft</span>}
      </p>

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <ConfirmDialog
          trigger={
            <Button variant="ghost" size="sm" disabled={isPending}>
              <Trash2 className="size-3.5" /> Discard
            </Button>
          }
          title="Discard this draft?"
          description="The text will be permanently deleted."
          confirmLabel="Discard"
          onConfirm={discard}
          loading={isPending}
        />
        <Button asChild variant="outline" size="sm">
          <Link href={`/compose?draft=${draft.id}`}>
            <PenLine className="size-3.5" /> Continue editing
          </Link>
        </Button>
        {draft.canPublish ? (
          <Button size="sm" onClick={publish} loading={isPending}>
            <Send className="size-3.5" /> Publish
          </Button>
        ) : null}
      </div>
    </Card>
  );
}
