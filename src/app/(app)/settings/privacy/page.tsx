import { PrivacyForm } from "@/components/settings/preference-forms";
import { requireOnboarded } from "@/server/auth/context";

export const dynamic = "force-dynamic";

export default async function PrivacySettingsPage() {
  const context = await requireOnboarded("/settings/privacy");
  return <PrivacyForm
      visibility={context.profile.profileVisibility}
      dmPolicy={context.profile.dmPolicy}
      interests={context.profile.interests} />;
}
