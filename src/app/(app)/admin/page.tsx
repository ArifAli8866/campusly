import type { Metadata } from "next";
import Link from "next/link";
import { Building2, EyeOff, Flag, LayoutDashboard, ShieldCheck, Users } from "lucide-react";

import { BRAND } from "@/components/brand";
import { AdminCatalogue } from "@/components/admin/admin-catalogue";
import { AdminDeanonymise } from "@/components/admin/admin-deanonymise";
import { AdminUsers } from "@/components/admin/admin-users";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlays";
import { compactNumber } from "@/lib/utils";
import { requireAdmin } from "@/server/auth/context";
import { getAdminCampuses, getAdminUniversities, searchAdminUsers } from "@/server/services/admin-queries";
import { getPlatformStats } from "@/server/services/queries";

export const metadata: Metadata = {
  title: `Admin — ${BRAND.name}`,
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const TABS = ["overview", "users", "catalogue", "safety"] as const;
type Tab = (typeof TABS)[number];

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string; uni?: string }>;
}) {
  const params = await searchParams;
  const context = await requireAdmin();
  const scope = { db: context.db, userId: context.id };

  const tab: Tab = (TABS as readonly string[]).includes(params.tab ?? "") ? (params.tab as Tab) : "overview";
  const query = (params.q ?? "").slice(0, 60);

  const [stats, universities, users] = await Promise.all([
    getPlatformStats(scope).catch(() => null),
    getAdminUniversities(context.db),
    searchAdminUsers(context.db, query),
  ]);

  const selectedUniversityId = universities.some((u) => u.id === params.uni) ? params.uni! : null;
  const campuses = selectedUniversityId ? await getAdminCampuses(context.db, selectedUniversityId) : [];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8">
      <PageHeader
        title="Admin dashboard"
        description="Manage accounts, roles and the university catalogue. Every action here is recorded in the audit log."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/moderation">
              <Flag /> Moderation queue
            </Link>
          </Button>
        }
      />

      <Tabs defaultValue={tab} className="mt-6">
        <TabsList>
          <TabsTrigger value="overview">
            <LayoutDashboard className="size-3.5" aria-hidden /> Overview
          </TabsTrigger>
          <TabsTrigger value="users">
            <Users className="size-3.5" aria-hidden /> Users
          </TabsTrigger>
          <TabsTrigger value="catalogue">
            <Building2 className="size-3.5" aria-hidden /> Universities
          </TabsTrigger>
          <TabsTrigger value="safety">
            <EyeOff className="size-3.5" aria-hidden /> Anonymity
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-5">
          {stats ? <StatsGrid stats={stats} /> : (
            <Card className="p-6 text-sm text-muted-foreground">Platform statistics are unavailable right now.</Card>
          )}
        </TabsContent>

        <TabsContent value="users" className="mt-5">
          <AdminUsers users={users} query={query} currentUserId={context.id} />
        </TabsContent>

        <TabsContent value="catalogue" className="mt-5">
          <AdminCatalogue universities={universities} selectedUniversityId={selectedUniversityId} campuses={campuses} />
        </TabsContent>

        <TabsContent value="safety" className="mt-5">
          <AdminDeanonymise />
        </TabsContent>
      </Tabs>

      <p className="mt-8 flex items-center gap-1.5 text-xs text-muted-foreground">
        <ShieldCheck className="size-3" aria-hidden /> Your administrator role is re-checked against the database on every action.
      </p>
    </div>
  );
}

function StatsGrid({ stats }: { stats: NonNullable<Awaited<ReturnType<typeof getPlatformStats>>> }) {
  const groups: { title: string; items: [string, number][] }[] = [
    {
      title: "Students",
      items: [
        ["Total accounts", stats.total_users],
        ["Onboarded", stats.onboarded_users],
        ["New (7 days)", stats.new_users_7d],
        ["Active (7 days)", stats.active_users_7d],
        ["Active (30 days)", stats.active_users_30d],
        ["Suspended", stats.suspended_users],
        ["Moderators", stats.moderators],
      ],
    },
    {
      title: "Content",
      items: [
        ["Posts", stats.posts_total],
        ["Posts (7 days)", stats.posts_7d],
        ["Anonymous posts", stats.posts_anonymous],
        ["Hidden posts", stats.posts_hidden],
        ["Comments", stats.comments_total],
        ["Likes", stats.likes_total],
      ],
    },
    {
      title: "Catalogue & safety",
      items: [
        ["Universities", stats.universities],
        ["Pending review", stats.universities_pending],
        ["Campuses", stats.campuses],
        ["Communities", stats.channels],
        ["Memberships", stats.memberships],
        ["Open reports", stats.reports_open],
        ["In review", stats.reports_in_review],
        ["Resolved (7 days)", stats.reports_resolved_7d],
      ],
    },
  ];

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <section key={group.title}>
          <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.title}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {group.items.map(([label, value]) => (
              <Card key={label} className="p-4">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{compactNumber(Number(value ?? 0))}</p>
              </Card>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
