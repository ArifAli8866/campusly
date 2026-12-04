"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { UserMinus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/overlays";
import { removeFollowerAction } from "@/server/actions/social";

/**
 * Removes one of your own followers. They are not told, and they can follow
 * again later — blocking is the tool for stopping that.
 */
export function RemoveFollowerButton({ userId, username }: { userId: string; username: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function remove() {
    startTransition(async () => {
      const result = await removeFollowerAction(userId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`@${username} no longer follows you.`);
      router.refresh();
    });
  }

  return (
    <ConfirmDialog
      trigger={
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={isPending}
          aria-label={`Remove @${username} from your followers`}
          title="Remove follower"
          className="shrink-0 hover:bg-danger-subtle hover:text-danger"
        >
          <UserMinus />
        </Button>
      }
      title={`Remove @${username} as a follower?`}
      description="They will stop seeing your public posts in their Following feed. They won't be notified, and they can follow you again."
      confirmLabel="Remove"
      loading={isPending}
      onConfirm={remove}
    />
  );
}
