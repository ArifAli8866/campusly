"use client";

import { Share2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

/** Shares the current page with the system share sheet, or copies its link. */
export function ShareButton({ title, label = "Share" }: { title: string; label?: string }) {
  async function share() {
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success("Link copied.");
    } catch {
      // The student closed the share sheet; nothing to report.
    }
  }

  return (
    <Button type="button" variant="outline" size="icon" onClick={share} aria-label={label} title={label}>
      <Share2 />
    </Button>
  );
}
