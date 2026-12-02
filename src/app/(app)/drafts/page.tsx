import type { Metadata } from "next";
import Link from "next/link";
import { FileEdit, PenLine } from "lucide-react";

import { BRAND } from "@/components/brand";
import { DraftCard, type DraftItem } from "@/components/content/draft-card";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/primitives";
import { PageHeader } from "@/components/layout/page-header";
import { requireOnboarded } from "@/server/auth/context";
import { getMyChannels } from "@/server/services/queries";

export const metadata: Metadata = {
  title: `Drafts — ${BRAND.name}`,
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

interface DraftRow {
  id: string;
  channel_id: string | null;
  body: string;
  is_anonymous: boolean;
  category: string | null;
  updated_at: string;
}

export default async function DraftsPage() {
  const context = await requireOnboarded("/drafts");

  const [drafts, channels] = await Promise.all([
    context.db.select<DraftRow>("drafts", {
      columns: "id, channel_id, body, is_anonymous, category, updated_at",
      where: { user_id: context.id },
      order: { updated_at: "desc" },
      limit: 50,
    }),
    getMyChannels({ db: context.db, userId: context.id }, 60),
  ]);

  const labelFor = new Map(
    channels.map((channel) => [
      channel.channel_id,
      `${channel.university_abbreviation ?? channel.university_name} · ${channel.campus_name.replace(/ Campus$/, "")}`,
    ]),
  );

  const items: DraftItem[] = drafts.map((draft) => ({
    id: draft.id,
    body: draft.body,
    isAnonymous: draft.is_anonymous,
    category: draft.category,
    updatedAt: draft.updated_at,
    channelLabel: draft.channel_id ? (labelFor.get(draft.channel_id) ?? null) : null,
    // Only drafts aimed at a community the student still belongs to can be
    // published in one tap; the rest open in the composer to pick one.
    canPublish: Boolean(draft.channel_id && labelFor.has(draft.channel_id) && draft.body.trim().length >= 2),
  }));

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-8">
      <PageHeader
        title="Drafts"
        description="Unfinished posts saved privately to your account. Nobody else can see them."
        actions={
          <Button asChild size="sm">
            <Link href="/compose">
              <PenLine /> New post
            </Link>
          </Button>
        }
      />

      <div className="mt-6 space-y-3">
        {items.length > 0 ? (
          items.map((draft) => <DraftCard key={draft.id} draft={draft} />)
        ) : (
          <Card className="p-10 text-center">
            <EmptyState
              icon={FileEdit}
              title="No drafts"
              description="Use “Save draft” in the composer to keep a post for later. If publishing ever fails, we save your text here automatically."
              action={
                <Button asChild>
                  <Link href="/compose">
                    <PenLine /> Write something
                  </Link>
                </Button>
              }
            />
          </Card>
        )}
      </div>
    </div>
  );
}
