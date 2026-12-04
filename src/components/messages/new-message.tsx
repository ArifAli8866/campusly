"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Search, SquarePen } from "lucide-react";

import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/overlays";
import { Avatar } from "@/components/ui/primitives";
import type { DmContact } from "@/lib/db/types";

/**
 * Start a conversation.
 *
 * With an empty search it lists the people you follow or who follow you; typing
 * searches everyone who accepts your messages. Choosing someone opens the
 * thread — nothing is created until the first message is sent.
 */
export function NewMessageButton({
  variant = "ghost",
  size = "icon",
  label,
}: {
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  /** Show a text label instead of just the icon. */
  label?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [contacts, setContacts] = useState<DmContact[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        try {
          const response = await fetch(`/api/messages/contacts?q=${encodeURIComponent(query.trim())}`, {
            signal: controller.signal,
          });
          if (!response.ok) throw new Error("failed");
          const data = (await response.json()) as { contacts: DmContact[] };
          setContacts(data.contacts);
          setFailed(false);
        } catch (error) {
          if ((error as Error).name !== "AbortError") setFailed(true);
        }
      },
      query ? 220 : 0,
    );
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [open, query]);

  const searching = query.trim().length >= 2;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setQuery("");
          setContacts(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant={variant} size={label ? size : "icon"} aria-label={label ? undefined : "New message"}>
          <SquarePen />
          {label}
        </Button>
      </DialogTrigger>

      <DialogContent title="New message" description="Search for a student by name or username.">
        <label className="flex h-11 items-center gap-2.5 rounded-full border border-border-strong/70 bg-background px-4 focus-within:ring-2 focus-within:ring-ring">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search people"
            aria-label="Search people"
            maxLength={40}
            className="h-full w-full bg-transparent text-[0.9375rem] outline-none placeholder:text-muted-foreground"
          />
        </label>

        <div className="mt-3 min-h-40" aria-live="polite">
          {failed ? (
            <p className="px-1 py-6 text-center text-sm text-muted-foreground">
              Could not load people. Please try again.
            </p>
          ) : contacts === null ? (
            <p className="px-1 py-6 text-center text-sm text-muted-foreground">Loading…</p>
          ) : contacts.length === 0 ? (
            <p className="px-1 py-6 text-center text-sm text-muted-foreground">
              {searching
                ? "Nobody matches that search, or they are not accepting messages."
                : "Follow some students and they will show up here. You can also search by name."}
            </p>
          ) : (
            <>
              {!searching ? <p className="eyebrow px-1 pb-1.5">People you know</p> : null}
              <ul>
                {contacts.map((contact) => (
                  <li key={contact.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        router.push(`/messages/${contact.username}`);
                      }}
                      className="flex w-full cursor-pointer items-center gap-3 rounded-2xl px-2 py-2 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                    >
                      <Avatar src={contact.avatar_url} name={contact.display_name} />
                      <span className="min-w-0">
                        <span className="block truncate text-[0.9375rem] font-semibold leading-tight">
                          {contact.display_name}
                        </span>
                        <span className="block truncate text-[0.8125rem] text-muted-foreground">
                          @{contact.username}
                          {contact.university_abbreviation ? ` · ${contact.university_abbreviation}` : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
