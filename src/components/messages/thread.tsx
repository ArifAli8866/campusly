"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUp, Lock, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { clockTime, dayKey, dayLabel } from "@/components/messages/time";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/primitives";
import { DM_MAX_LENGTH } from "@/lib/constants";
import type { DmMessage, DmPeer } from "@/lib/db/types";
import { cn } from "@/lib/utils";
import { deleteMessageAction, sendMessageAction } from "@/server/actions/messages";

const POLL_MS = 4000;
/** How close to the bottom still counts as "reading the latest". */
const STICK_PX = 140;

type Message = DmMessage & { pending?: boolean };

interface ThreadPayload {
  peer: DmPeer;
  messages: DmMessage[];
  hasMore: boolean;
}

async function fetchThread(
  username: string,
  options: { before?: string; read?: boolean },
): Promise<ThreadPayload | null> {
  const response = await fetch("/api/messages", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ with: username, ...options }),
    cache: "no-store",
  });
  if (!response.ok) return null;
  return (await response.json()) as ThreadPayload;
}

/** Fold a fresh page from the server into what is on screen. */
function merge(current: Message[], incoming: DmMessage[]): Message[] {
  const fresh = new Map<string, Message>(incoming.map((message) => [message.id, message]));
  const known = new Set(current.map((message) => message.id));

  const kept: Message[] = current.map((message) => fresh.get(message.id) ?? message);
  const added = incoming.filter((message) => !known.has(message.id));
  if (added.length === 0) return kept;

  // Sent-but-unconfirmed bubbles stay last so the order never jumps.
  const settled = [...kept.filter((message) => !message.pending), ...added].sort(
    (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id),
  );
  return [...settled, ...kept.filter((message) => message.pending)];
}

/**
 * An open conversation.
 *
 * New messages arrive by polling every few seconds while the tab is visible;
 * each poll also tells the server the thread has been read. Sending is
 * optimistic: the bubble appears at once and is confirmed by the server's
 * answer, or taken back with the text restored if it was refused.
 */
export function Thread({
  peer: initialPeer,
  initialMessages,
  initialHasMore,
}: {
  peer: DmPeer;
  initialMessages: DmMessage[];
  initialHasMore: boolean;
}) {
  const router = useRouter();
  const username = initialPeer.username;

  const [peer, setPeer] = useState(initialPeer);
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [draft, setDraft] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  const anchor = useRef<number | null>(null);

  /* ----------------------------------------------------------- scrolling */

  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node) return;
    if (anchor.current !== null) {
      // Earlier messages were added above: keep the reader where they were.
      node.scrollTop = node.scrollHeight - anchor.current;
      anchor.current = null;
    } else if (stick.current) {
      node.scrollTop = node.scrollHeight;
    }
  }, [messages]);

  function onScroll() {
    const node = scroller.current;
    if (!node) return;
    stick.current = node.scrollHeight - node.scrollTop - node.clientHeight < STICK_PX;
  }

  /* -------------------------------------------------------------- polling */

  const poll = useCallback(async () => {
    const data = await fetchThread(username, { read: true }).catch(() => null);
    if (!data) return;
    setPeer(data.peer);
    setMessages((current) => merge(current, data.messages));
  }, [username]);

  useEffect(() => {
    // Opening the thread reads it: refresh the unread badges once.
    void poll().then(() => {
      window.dispatchEvent(new Event("campusly:dm-changed"));
      router.refresh();
    });

    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void poll();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void poll();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [poll, router]);

  async function loadEarlier() {
    const oldest = messages[0];
    if (!oldest || loadingEarlier) return;
    setLoadingEarlier(true);
    const data = await fetchThread(username, {
      before: oldest.created_at,
    }).catch(() => null);
    setLoadingEarlier(false);
    if (!data) {
      toast.error("Could not load earlier messages.");
      return;
    }
    const node = scroller.current;
    anchor.current = node ? node.scrollHeight - node.scrollTop : null;
    setHasMore(data.hasMore);
    setMessages((current) => {
      const known = new Set(current.map((message) => message.id));
      return [...data.messages.filter((message) => !known.has(message.id)), ...current];
    });
  }

  /* -------------------------------------------------------------- sending */

  function resize() {
    const node = input.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 144)}px`;
  }

  useEffect(resize, [draft]);

  async function send() {
    const text = draft.trim();
    if (!text || !peer.can_message) return;

    const tempId = `pending-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    stick.current = true;
    setDraft("");
    setMessages((current) => [
      ...current,
      {
        id: tempId,
        from_viewer: true,
        body: text,
        is_deleted: false,
        created_at: new Date().toISOString(),
        pending: true,
      },
    ]);

    const result = await sendMessageAction(peer.id, text);

    if (!result.ok || !result.data) {
      setMessages((current) => current.filter((message) => message.id !== tempId));
      setDraft((current) => current || text);
      toast.error(result.ok ? "Your message could not be sent." : result.error);
      void poll();
      return;
    }

    const sent = result.data;
    setMessages((current) => {
      const withoutTemp = current.filter((message) => message.id !== tempId);
      // A poll may already have brought the confirmed message in.
      if (withoutTemp.some((message) => message.id === sent.id)) return withoutTemp;
      return merge(withoutTemp, [
        {
          id: sent.id,
          from_viewer: true,
          body: sent.body,
          is_deleted: false,
          created_at: sent.created_at,
        },
      ]);
    });
    window.dispatchEvent(new Event("campusly:dm-changed"));
  }

  async function remove(id: string) {
    setSelected(null);
    const before = messages;
    setMessages((current) =>
      current.map((message) => (message.id === id ? { ...message, body: null, is_deleted: true } : message)),
    );
    const result = await deleteMessageAction(id);
    if (!result.ok) {
      setMessages(before);
      toast.error(result.error);
      return;
    }
    window.dispatchEvent(new Event("campusly:dm-changed"));
  }

  /* --------------------------------------------------------------- render */

  const lastOwn = [...messages].reverse().find((message) => message.from_viewer && !message.is_deleted);
  const lastMessage = messages[messages.length - 1];
  const seen =
    lastOwn && !lastOwn.pending && peer.peer_read_at
      ? Date.parse(peer.peer_read_at) >= Date.parse(lastOwn.created_at)
      : false;

  return (
    <>
      <header className="flex h-16 shrink-0 items-center gap-2 border-b border-border/70 px-2 sm:px-4">
        <Button asChild variant="ghost" size="icon" className="md:hidden" aria-label="Back to messages">
          <Link href="/messages">
            <ArrowLeft />
          </Link>
        </Button>
        <Link href={`/u/${peer.username}`} className="group flex min-w-0 items-center gap-3 rounded-full py-1 pr-3">
          <Avatar src={peer.avatar_url} name={peer.display_name} />
          <span className="min-w-0">
            <span className="block truncate text-[0.9375rem] font-semibold leading-tight group-hover:underline">
              {peer.display_name}
            </span>
            <span className="block truncate text-[0.8125rem] text-muted-foreground">
              @{peer.username}
              {peer.university_abbreviation ? ` · ${peer.university_abbreviation}` : ""}
            </span>
          </span>
        </Link>
      </header>

      <div
        ref={scroller}
        onScroll={onScroll}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5"
        role="log"
        aria-label={`Conversation with ${peer.display_name}`}
        aria-live="polite"
      >
        <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col justify-end">
          {hasMore ? (
            <div className="flex justify-center pb-4">
              <Button variant="subtle" size="sm" onClick={loadEarlier} loading={loadingEarlier}>
                Load earlier messages
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 pb-8 pt-6 text-center">
              <Avatar src={peer.avatar_url} name={peer.display_name} size="xl" />
              <p className="font-serif text-xl tracking-[-0.02em]">{peer.display_name}</p>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Lock className="size-3" aria-hidden />
                Only the two of you can read this conversation.
              </p>
            </div>
          )}

          {messages.map((message, index) => {
            const previous = messages[index - 1];
            const next = messages[index + 1];
            const newDay = !previous || dayKey(previous.created_at) !== dayKey(message.created_at);
            const joinsPrevious = !newDay && previous?.from_viewer === message.from_viewer;
            const joinsNext =
              next &&
              next.from_viewer === message.from_viewer &&
              dayKey(next.created_at) === dayKey(message.created_at);
            const own = message.from_viewer;
            const isSelected = selected === message.id;

            return (
              <div key={message.id}>
                {newDay ? (
                  <p className="py-3 text-center text-xs font-medium text-muted-foreground" suppressHydrationWarning>
                    {dayLabel(message.created_at)}
                  </p>
                ) : null}

                <div className={cn("flex", own ? "justify-end" : "justify-start", joinsPrevious ? "mt-0.5" : "mt-3")}>
                  <button
                    type="button"
                    onClick={() => setSelected(isSelected ? null : message.id)}
                    aria-expanded={isSelected}
                    aria-label={`${own ? "You" : peer.display_name}: ${message.is_deleted ? "Message deleted" : message.body}`}
                    className={cn(
                      "max-w-[82%] cursor-pointer whitespace-pre-wrap break-words rounded-3xl px-4 py-2 text-left text-[0.9375rem] leading-snug transition-opacity sm:max-w-[70%]",
                      own ? "bg-primary text-primary-foreground" : "bg-card text-foreground ring-1 ring-border",
                      own && joinsPrevious && "rounded-tr-lg",
                      own && joinsNext && "rounded-br-lg",
                      !own && joinsPrevious && "rounded-tl-lg",
                      !own && joinsNext && "rounded-bl-lg",
                      message.is_deleted && "bg-transparent italic text-muted-foreground ring-1 ring-border",
                      message.pending && "opacity-60",
                    )}
                  >
                    {message.is_deleted ? "Message deleted" : message.body}
                  </button>
                </div>

                {isSelected ? (
                  <div
                    className={cn(
                      "mt-1 flex items-center gap-2 px-1 text-xs text-muted-foreground",
                      own && "justify-end",
                    )}
                  >
                    <time dateTime={message.created_at}>{clockTime(message.created_at)}</time>
                    {own && !message.is_deleted && !message.pending ? (
                      <button
                        type="button"
                        onClick={() => remove(message.id)}
                        className="flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 font-medium text-danger hover:bg-danger-subtle"
                      >
                        <Trash2 className="size-3" aria-hidden />
                        Delete
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {lastOwn && message.id === lastOwn.id && message.id === lastMessage?.id && !isSelected ? (
                  <p className="mt-1 px-1 text-right text-xs text-muted-foreground">
                    {message.pending ? "Sending…" : seen ? "Seen" : "Sent"}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <div className="shrink-0 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:px-5">
        <div className="mx-auto w-full max-w-2xl">
          {peer.can_message ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void send();
              }}
              className="flex items-end gap-2 rounded-[1.75rem] border border-border-strong/70 bg-card py-1.5 pl-4 pr-1.5 shadow-[var(--shadow-soft)] focus-within:ring-2 focus-within:ring-ring"
            >
              <textarea
                ref={input}
                rows={1}
                value={draft}
                maxLength={DM_MAX_LENGTH}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void send();
                  }
                }}
                placeholder={`Message ${peer.display_name.split(" ")[0]}…`}
                aria-label={`Message ${peer.display_name}`}
                className="max-h-36 min-h-9 flex-1 resize-none self-center bg-transparent py-1.5 text-[0.9375rem] leading-snug outline-none placeholder:text-muted-foreground"
              />
              <Button
                type="submit"
                size="icon"
                className="size-9 shrink-0"
                disabled={!draft.trim()}
                aria-label="Send message"
              >
                <ArrowUp />
              </Button>
            </form>
          ) : (
            <p className="rounded-2xl bg-muted px-4 py-3 text-center text-sm text-muted-foreground">
              {peer.display_name} isn&apos;t accepting messages from you right now.
            </p>
          )}
          {draft.length > DM_MAX_LENGTH - 200 ? (
            <p className="mt-1 px-4 text-right text-xs text-muted-foreground">
              {draft.length}/{DM_MAX_LENGTH}
            </p>
          ) : null}
        </div>
      </div>
    </>
  );
}
