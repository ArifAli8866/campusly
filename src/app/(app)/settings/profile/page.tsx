import { ProfileSettingsForm } from "@/components/settings/profile-form";
import type { ProfileRow, UniversityChoice } from "@/lib/db/types";
import { requireOnboarded } from "@/server/auth/context";
import { getUniversityChoices } from "@/server/services/queries";

export const dynamic = "force-dynamic";

export default async function ProfileSettingsPage() {
  const context = await requireOnboarded("/settings/profile");
  const scope = { db: context.db, userId: context.id };

  const [profiles, universities] = await Promise.all([
    context.db.select<ProfileRow>("profiles", { where: { id: context.id }, limit: 1 }),
    getUniversityChoices(scope, undefined, 50),
  ]);
  const profile = profiles[0]!;

  // The choices RPC is capped, so make sure the student's own university is
  // always selectable even when it is not in the first page.
  let choices: UniversityChoice[] = universities;
  if (profile.university_id && !universities.some((u) => u.id === profile.university_id)) {
    const own = await context.db.select<UniversityChoice>("universities", {
      columns: "id, name, abbreviation, slug, city, province",
      where: { id: profile.university_id },
      limit: 1,
    });
    if (own[0]) choices = [{ ...own[0], campus_count: 0 }, ...universities];
  }

  return (
    <ProfileSettingsForm
      universities={choices}
      profile={{
        displayName: profile.display_name,
        username: profile.username,
        bio: profile.bio ?? "",
        avatarUrl: profile.avatar_url,
        bannerUrl: profile.banner_url,
        universityId: profile.university_id ?? "",
        campusId: profile.campus_id ?? "",
        degreeProgram: profile.degree_program ?? "",
        department: profile.department ?? "",
        semester: profile.semester ?? "",
        graduationYear: profile.graduation_year ? String(profile.graduation_year) : "",
        country: profile.country || "Pakistan",
        usernameChangedAt: profile.username_changed_at,
      }}
    />
  );
}
