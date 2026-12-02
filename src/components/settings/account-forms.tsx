"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Field, InlineAlert, Input } from "@/components/ui/fields";
import { ConfirmDialog } from "@/components/ui/overlays";
import { deleteAccountAction, updatePasswordAction } from "@/server/actions/account";

export function PasswordForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await updatePasswordAction(password);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setPassword("");
      setConfirm("");
      toast.success(result.message ?? "Password updated.");
    });
  }

  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-[0.9375rem] font-semibold">Change password</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Use at least 8 characters. If you signed up with Google, this adds a password to your account.
      </p>
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="New password" htmlFor="newPassword">
            <Input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
            />
          </Field>
          <Field label="Confirm new password" htmlFor="confirmPassword">
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              minLength={8}
              required
            />
          </Field>
        </div>
        {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
        <div className="flex justify-end">
          <Button type="submit" loading={isPending}>
            Update password
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function CloseAccountForm({ username }: { username: string }) {
  const router = useRouter();
  const [confirmation, setConfirmation] = useState("");
  const [isPending, startTransition] = useTransition();
  const matches = confirmation.trim().toLowerCase() === username;

  function closeAccount() {
    startTransition(async () => {
      const result = await deleteAccountAction(confirmation);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Your account has been closed.");
      router.push("/");
      router.refresh();
    });
  }

  return (
    <Card className="border-danger/30 p-4 sm:p-5">
      <h2 className="text-[0.9375rem] font-semibold text-danger">Close account</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Your profile is anonymised and you will no longer be able to sign in or post. Posts and comments you made stay
        visible without your name so conversations others replied to still make sense. This cannot be undone.
      </p>
      <div className="mt-4 space-y-3">
        <Field label={`Type your username (${username}) to confirm`} htmlFor="closeConfirm">
          <Input
            id="closeConfirm"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="off"
          />
        </Field>
        <div className="flex justify-end">
          <ConfirmDialog
            trigger={
              <Button type="button" variant="danger" disabled={!matches || isPending}>
                Close my account
              </Button>
            }
            title="Close your account?"
            description="You will be signed out immediately and cannot reopen this account."
            confirmLabel="Close account"
            onConfirm={closeAccount}
            loading={isPending}
          />
        </div>
      </div>
    </Card>
  );
}
