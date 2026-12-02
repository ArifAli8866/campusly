import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { SettingsNav } from "@/components/settings/settings-nav";
import { requireOnboarded } from "@/server/auth/context";

export const metadata: Metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
};

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  await requireOnboarded("/settings/profile");

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:py-8">
      <PageHeader title="Settings" description="Manage your profile, account security, privacy and notifications." />
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[11rem_minmax(0,1fr)]">
        <aside className="min-w-0">
          <SettingsNav />
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
