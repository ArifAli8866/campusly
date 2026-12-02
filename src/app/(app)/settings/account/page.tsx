import { CloseAccountForm, PasswordForm } from "@/components/settings/account-forms";
import { Card } from "@/components/ui/primitives";
import { requireOnboarded } from "@/server/auth/context";

export const dynamic = "force-dynamic";

export default async function AccountSettingsPage() {
  const context = await requireOnboarded("/settings/account");

  return (
    <div className="space-y-5">
      <Card className="p-4 sm:p-5">
        <h2 className="text-[0.9375rem] font-semibold">Sign-in email</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {context.email ?? "No email on file."} — only you can see this. It is never shown on your profile or posts.
        </p>
      </Card>
      <PasswordForm />
      <CloseAccountForm username={context.profile.username} />
    </div>
  );
}
