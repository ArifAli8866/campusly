import { MessagesSquare } from "lucide-react";

import { NewMessageButton } from "@/components/messages/new-message";

export const dynamic = "force-dynamic";

/** Desktop only: what sits beside the inbox before a thread is opened. */
export default function MessagesIndexPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-sky text-ink-950">
        <MessagesSquare className="size-6" aria-hidden />
      </span>
      <h2 className="font-serif text-2xl tracking-[-0.02em]">Your messages</h2>
      <p className="max-w-sm text-sm text-muted-foreground">
        Pick a conversation, or start a new one. Only you and the other person can read what you write.
      </p>
      <NewMessageButton variant="primary" size="md" label="New message" />
    </div>
  );
}
