"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Card, Switch } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { INTERESTS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { updateNotificationPrefsAction, updatePrivacyAction } from "@/server/actions/profile";

type Visibility = "public" | "university" | "private";

const VISIBILITY_OPTIONS: { value: Visibility; label: string; description: string }[] = [
  { value: "public", label: "Everyone", description: "Any student on Campusly can view your profile and public posts." },
  { value: "university", label: "My university", description: "Only students at your university can view your profile." },
  { value: "private", label: "Only me", description: "Your profile is hidden. Your public posts still show your username." },
];

type DmPolicy = "everyone" | "following" | "nobody";

const DM_OPTIONS: { value: DmPolicy; label: string; description: string }[] = [
  { value: "everyone", label: "Everyone", description: "Any student can start a conversation with you." },
  { value: "following", label: "People I follow", description: "Only students you follow can start a conversation." },
  { value: "nobody", label: "No one", description: "Nobody can start a conversation. You can still write first, and they can reply." },
];

export function PrivacyForm({
  visibility,
  dmPolicy,
  interests,
}: {
  visibility: Visibility;
  dmPolicy: DmPolicy;
  interests: string[];
}) {
  const router = useRouter();
  const [value, setValue] = useState<Visibility>(visibility);
  const [messaging, setMessaging] = useState<DmPolicy>(dmPolicy);
  const [selected, setSelected] = useState<string[]>(interests);
  const [isPending, startTransition] = useTransition();

  function toggleInterest(interest: string) {
    setSelected((current) =>
      current.includes(interest) ? current.filter((item) => item !== interest) : [...current, interest].slice(0, 12),
    );
  }

  function save() {
    const formData = new FormData();
    formData.set("profileVisibility", value);
    formData.set("dmPolicy", messaging);
    formData.set("interests", JSON.stringify(selected));
    startTransition(async () => {
      const result = await updatePrivacyAction(formData);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Saved.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <Card className="p-4 sm:p-5">
        <h2 className="text-[0.9375rem] font-semibold">Who can see your profile</h2>
        <p className="mt-1 text-sm text-muted-foreground">Anonymous posts are never linked to your profile, whatever you choose here.</p>
        <div role="radiogroup" aria-label="Profile visibility" className="mt-4 space-y-2">
          {VISIBILITY_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors",
                value === option.value ? "border-accent/40 bg-accent-subtle" : "border-border hover:bg-muted/50",
              )}
            >
              <input
                type="radio"
                name="profileVisibility"
                value={option.value}
                checked={value === option.value}
                onChange={() => setValue(option.value)}
                className="mt-1 accent-[var(--color-accent)]"
              />
              <span>
                <span className="block text-[0.8125rem] font-medium">{option.label}</span>
                <span className="block text-xs text-muted-foreground">{option.description}</span>
              </span>
            </label>
          ))}
        </div>
      </Card>

      <Card className="p-4 sm:p-5">
        <h2 className="text-[0.9375rem] font-semibold">Who can message you</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          People you have blocked can never message you. Anonymous posts never lead to your inbox.
        </p>
        <div role="radiogroup" aria-label="Who can message you" className="mt-4 space-y-2">
          {DM_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors",
                messaging === option.value ? "border-accent/40 bg-accent-subtle" : "border-border hover:bg-muted/50",
              )}
            >
              <input
                type="radio"
                name="dmPolicy"
                value={option.value}
                checked={messaging === option.value}
                onChange={() => setMessaging(option.value)}
                className="mt-1 accent-[var(--color-accent)]"
              />
              <span>
                <span className="block text-[0.8125rem] font-medium">{option.label}</span>
                <span className="block text-xs text-muted-foreground">{option.description}</span>
              </span>
            </label>
          ))}
        </div>
      </Card>

      <Card className="p-4 sm:p-5">
        <h2 className="text-[0.9375rem] font-semibold">Interests</h2>
        <p className="mt-1 text-sm text-muted-foreground">Used to recommend communities. Pick up to 12.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {INTERESTS.map((interest) => {
            const active = selected.includes(interest.value);
            return (
              <button
                key={interest.value}
                type="button"
                aria-pressed={active}
                onClick={() => toggleInterest(interest.value)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  active ? "border-accent bg-accent text-accent-foreground" : "border-border hover:bg-muted",
                )}
              >
                {interest.label}
              </button>
            );
          })}
        </div>
      </Card>

      <div className="flex justify-end">
        <Button onClick={save} loading={isPending}>
          Save privacy settings
        </Button>
      </div>
    </div>
  );
}

export interface NotificationPrefs {
  mentions: boolean;
  comments: boolean;
  replies: boolean;
  likes: boolean;
  follows: boolean;
  channelActivity: boolean;
  productUpdates: boolean;
}

const PREF_LABELS: { key: keyof NotificationPrefs; label: string; description: string }[] = [
  { key: "mentions", label: "Mentions", description: "Someone @mentions you in a post or comment." },
  { key: "comments", label: "Comments", description: "Someone comments on your post." },
  { key: "replies", label: "Replies", description: "Someone replies to your comment." },
  { key: "likes", label: "Likes", description: "Someone likes your post or comment." },
  { key: "follows", label: "New followers", description: "Someone starts following you." },
  { key: "channelActivity", label: "Community activity", description: "New posts in communities you joined." },
  { key: "productUpdates", label: "Product updates", description: "Occasional news about new Campusly features." },
];

export function NotificationPrefsForm({ prefs }: { prefs: NotificationPrefs }) {
  const router = useRouter();
  const [values, setValues] = useState(prefs);
  const [isPending, startTransition] = useTransition();

  function save() {
    const formData = new FormData();
    for (const { key } of PREF_LABELS) formData.set(key, String(values[key]));
    startTransition(async () => {
      const result = await updateNotificationPrefsAction(formData);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Saved.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <Card className="divide-y divide-border/60">
        {PREF_LABELS.map(({ key, label, description }) => (
          <div key={key} className="flex items-center justify-between gap-4 p-4">
            <div>
              <p id={`pref-${key}`} className="text-[0.8125rem] font-medium">
                {label}
              </p>
              <p className="text-xs text-muted-foreground">{description}</p>
            </div>
            <Switch
              aria-labelledby={`pref-${key}`}
              checked={values[key]}
              onCheckedChange={(checked) => setValues((current) => ({ ...current, [key]: checked }))}
            />
          </div>
        ))}
      </Card>
      <div className="flex justify-end">
        <Button onClick={save} loading={isPending}>
          Save preferences
        </Button>
      </div>
    </div>
  );
}
