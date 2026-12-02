"use client";

import { useState, useTransition } from "react";
import { Bell, BellOff } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { toggleChannelMuteAction } from "@/server/actions/social";

export function MuteButton({ channelId, initialMuted }: { channelId: string; initialMuted: boolean }) {
  const [muted, setMuted] = useState(initialMuted);
  const [isPending, startTransition] = useTransition();

  function toggle() {
    startTransition(async () => {
      const result = await toggleChannelMuteAction(channelId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setMuted(result.data?.muted ?? !muted);
      if (result.message) toast.success(result.message);
    });
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={toggle}
      disabled={isPending}
      aria-pressed={muted}
      aria-label={muted ? "Unmute community notifications" : "Mute community notifications"}
      title={muted ? "Unmute" : "Mute"}
    >
      {muted ? <BellOff className="size-3.5" /> : <Bell className="size-3.5" />}
    </Button>
  );
}
