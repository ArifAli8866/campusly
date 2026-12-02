import "server-only";

import type { AppRole } from "@/lib/db/types";
import type { Db } from "@/lib/db/interface";

/**
 * Read helpers for the administrator dashboard.
 *
 * Every function takes the admin's own RLS-scoped handle (never the service
 * handle): the policies in migration 0003 already let `is_admin()` read every
 * university, campus, channel, profile and role row, so nothing here needs to
 * bypass row-level security.
 */

export interface AdminUniversity {
  id: string;
  slug: string;
  name: string;
  abbreviation: string | null;
  description: string | null;
  city: string | null;
  province: string | null;
  institution_type: "public" | "private" | "semi_government" | "military" | "unknown";
  status: "active" | "pending_review" | "merged" | "archived";
  is_featured: boolean;
  is_active: boolean;
  logo_url: string | null;
  banner_url: string | null;
}

export interface AdminCampus {
  id: string;
  university_id: string;
  name: string;
  slug: string;
  city: string | null;
  province: string | null;
  is_main: boolean;
  is_active: boolean;
  channel: { id: string; slug: string; name: string; is_active: boolean } | null;
}

export interface AdminUser {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  is_suspended: boolean;
  suspended_reason: string | null;
  onboarding_completed: boolean;
  created_at: string;
  last_active_at: string;
  role: AppRole;
}

const UNIVERSITY_COLUMNS =
  "id, slug, name, abbreviation, description, city, province, institution_type, status, is_featured, is_active, logo_url, banner_url";

export async function getAdminUniversities(db: Db): Promise<AdminUniversity[]> {
  return db.select<AdminUniversity>("universities", {
    columns: UNIVERSITY_COLUMNS,
    order: { name: "asc" },
    limit: 2000,
  });
}

export async function getAdminCampuses(db: Db, universityId: string): Promise<AdminCampus[]> {
  const [campuses, channels] = await Promise.all([
    db.select<Omit<AdminCampus, "channel">>("campuses", {
      columns: "id, university_id, name, slug, city, province, is_main, is_active",
      where: { university_id: universityId },
      order: { is_main: "desc", name: "asc" },
      limit: 500,
    }),
    db.select<{ id: string; slug: string; name: string; is_active: boolean; campus_id: string }>("channels", {
      columns: "id, slug, name, is_active, campus_id",
      where: { university_id: universityId },
      limit: 500,
    }),
  ]);

  const byCampus = new Map(channels.map((channel) => [channel.campus_id, channel]));
  return campuses.map((campus) => {
    const channel = byCampus.get(campus.id);
    return {
      ...campus,
      channel: channel ? { id: channel.id, slug: channel.slug, name: channel.name, is_active: channel.is_active } : null,
    };
  });
}

const PROFILE_COLUMNS =
  "id, username, display_name, avatar_url, is_suspended, suspended_reason, onboarding_completed, created_at, last_active_at";

type ProfileSlice = Omit<AdminUser, "role">;

/**
 * Find accounts for the admin user table.
 *
 * The Db contract has no `ilike`, so a free-text query goes through the
 * `discover_users` RPC (fuzzy, but it hides private/suspended/un-onboarded
 * accounts) and is topped up with an exact username match, which reaches every
 * account. With no query, the most recently active accounts are listed, plus
 * every suspended account so restrictions are always reviewable.
 */
export async function searchAdminUsers(db: Db, query: string | undefined): Promise<AdminUser[]> {
  const term = (query ?? "").trim().replace(/^@/, "").toLowerCase();
  let profiles: ProfileSlice[];

  if (term) {
    const [fuzzy, exact] = await Promise.all([
      db.rpc<{ id: string }>("discover_users", { p_query: term, p_limit: 40 }).catch(() => []),
      db.select<ProfileSlice>("profiles", { columns: PROFILE_COLUMNS, where: { username: term }, limit: 1 }),
    ]);
    const ids = Array.from(new Set([...exact.map((row) => row.id), ...fuzzy.map((row) => row.id)]));
    profiles = ids.length
      ? await db.select<ProfileSlice>("profiles", { columns: PROFILE_COLUMNS, where: { id: ids }, limit: ids.length })
      : [];
  } else {
    const [recent, suspended] = await Promise.all([
      db.select<ProfileSlice>("profiles", { columns: PROFILE_COLUMNS, order: { last_active_at: "desc" }, limit: 30 }),
      db.select<ProfileSlice>("profiles", {
        columns: PROFILE_COLUMNS,
        where: { is_suspended: true },
        order: { last_active_at: "desc" },
        limit: 30,
      }),
    ]);
    const seen = new Set<string>();
    profiles = [...suspended, ...recent].filter((row) => (seen.has(row.id) ? false : (seen.add(row.id), true)));
  }

  if (profiles.length === 0) return [];

  const roles = await db.select<{ user_id: string; role: AppRole }>("user_roles", {
    columns: "user_id, role",
    where: { user_id: profiles.map((row) => row.id) },
    limit: profiles.length,
  });
  const roleOf = new Map(roles.map((row) => [row.user_id, row.role]));

  return profiles
    .map((row) => ({
      ...row,
      // PGlite hands back Date objects; PostgREST hands back strings.
      created_at: new Date(row.created_at).toISOString(),
      last_active_at: new Date(row.last_active_at).toISOString(),
      role: roleOf.get(row.id) ?? ("user" as AppRole),
    }))
    .sort((a, b) => b.last_active_at.localeCompare(a.last_active_at));
}
