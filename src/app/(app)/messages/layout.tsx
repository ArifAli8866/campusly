import type { Metadata } from "next";

import { BRAND } from "@/components/brand";
import { MessagesFrame } from "@/components/messages/messages-frame";
import { requireOnboarded } from "@/server/auth/context";
import { getDmInbox } from "@/server/services/queries";

export const metadata: Metadata = {
  title: `Messages — ${BRAND.name}`,
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function MessagesLayout({ children }: { children: React.ReactNode }) {
  const context = await requireOnboarded("/messages");
  const conversations = await getDmInbox({ db: context.db, userId: context.id });

  return <MessagesFrame initial={conversations}>{children}</MessagesFrame>;
}
