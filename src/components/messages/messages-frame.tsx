"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Mail } from "lucide-react";

import { NewMessageButton } from "@/components/messages/new-message";
import { inboxTime } from "@/components/messages/time";
import { Avatar } from "@/components/ui/primitives";
import type { DmConversation } from "@/lib/db/types";
import { cn } from "@/lib/utils";

const INBOX_POLL_MS = 8000;

/**
 * The two-pane messages layout.
 *
 * Desktop shows the inbox beside the open thread. On a phone there is room for
 * one at a time: the inbox at /messages, the thread at /messages/<username>.
 *
 * The inbox keeps itself fresh — it re-reads when you move between threads and
 * every few seconds while the tab is visible — so unread dots and previews stay
 * right without a full page reload.
 */
export function MessagesFrame({ initial, children }: { initial: DmConversation[]; children: React.ReactNode }) {
  const pathname = usePathname();
  const inThread = pathname !== "/messages";
  const activeUsername = inThread ? decodeURIComponent(pathname.split("/")[2] ?? "") : null;

  const [conversations, setConversations] = useState(initial);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/messages/inbox", {
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = (await response.json()) as {
        conversations: DmConversation[];
      };
      setConversations(data.conversations);
    } catch {
      // Offline or mid-navigation: keep what we have and try again next tick.
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(refresh, 600);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, INBOX_POLL_MS);
    const onSent = () => void refresh();
    window.addEventListener("campusly:dm-changed", onSent);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("campusly:dm-changed", onSent);
    };
  }, [refresh, pathname]);

  return (
    <div className="-mb-24 flex h-[calc(100dvh-3.5rem)] lg:-mb-10 lg:h-dvh">
      <section
        aria-label="Conversations"
        className={cn(
          "w-full shrink-0 flex-col border-border/70 md:flex md:w-[20rem] md:border-r xl:w-[22.5rem]",
          inThread ? "hidden" : "flex",
        )}
      >
        <header className="flex h-16 shrink-0 items-center justify-between gap-2 px-4 sm:px-5">
          <h1 className="font-serif text-[1.625rem] leading-none tracking-[-0.02em]">Messages</h1>
          <NewMessageButton />
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-28 lg:pb-4">
          {conversations.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-periwinkle text-ink-950">
                <Mail className="size-5" aria-hidden />
              </span>
              <p className="font-serif text-xl tracking-[-0.02em]">No messages yet</p>
              <p className="max-w-xs text-sm text-muted-foreground">
                Say hello to a classmate. Messages are private between the two of you.
              </p>
              <NewMessageButton variant="primary" size="md" label="New message" />
            </div>
          ) : (
            <ul className="space-y-0.5">
              {conversations.map((conversation) => {
                const active = conversation.peer_username === activeUsername;
                // The open thread is being read right now, so its dot is stale.
                const unread = active ? 0 : conversation.unread_count;
                return (
                  <li key={conversation.conversation_id}>
                    <Link
                      href={`/messages/${conversation.peer_username}`}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors duration-200",
                        active ? "bg-card shadow-[var(--shadow-soft)] ring-1 ring-border" : "hover:bg-muted",
                      )}
                    >
                      <Avatar
                        src={conversation.peer_avatar_url}
                        name={conversation.peer_display_name}
                        className="size-12 text-sm"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span
                            className={cn(
                              "truncate text-[0.9375rem] leading-tight",
                              unread > 0 ? "font-bold" : "font-semibold",
                            )}
                          >
                            {conversation.peer_display_name}
                          </span>
                          <time
                            dateTime={conversation.last_at}
                            suppressHydrationWarning
                            className={cn(
                              "shrink-0 text-xs",
                              unread > 0 ? "font-semibold text-accent" : "text-muted-foreground",
                            )}
                          >
                            {inboxTime(conversation.last_at)}
                          </time>
                        </span>
                        <span className="mt-0.5 flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              "truncate text-[0.8125rem]",
                              unread > 0 ? "font-medium text-foreground" : "text-muted-foreground",
                              conversation.last_deleted && "pr-1 italic",
                            )}
                          >
                            {conversation.last_from_viewer ? "You: " : ""}
                            {conversation.last_deleted ? "Message deleted" : conversation.last_body}
                          </span>
                          {unread > 0 ? (
                            <span
                              className="flex min-w-5 shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-[0.6875rem] font-semibold leading-5 text-accent-foreground"
                              aria-label={`${unread} unread`}
                            >
                              {unread > 99 ? "99+" : unread}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <section className={cn("min-w-0 flex-1 flex-col md:flex", inThread ? "flex" : "hidden")}>{children}</section>
    </div>
  );
}
