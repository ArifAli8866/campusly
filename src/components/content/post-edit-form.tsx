"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field, InlineAlert, NativeSelect, Textarea } from "@/components/ui/fields";
import { Card } from "@/components/ui/primitives";
import { POST_CATEGORIES, POST_MAX_LENGTH } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { updatePostAction } from "@/server/actions/posts";

export function PostEditForm({
  postId,
  initialBody,
  initialCategory,
}: {
  postId: string;
  initialBody: string;
  initialCategory: string;
}) {
  const router = useRouter();
  const [body, setBody] = useState(initialBody);
  const [category, setCategory] = useState(initialCategory);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const remaining = POST_MAX_LENGTH - body.length;
  const unchanged = body === initialBody && category === initialCategory;

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const formData = new FormData();
    formData.set("postId", postId);
    formData.set("body", body);
    formData.set("category", category);

    startTransition(async () => {
      const result = await updatePostAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(result.message ?? "Post updated.");
      router.push(`/p/${postId}`);
      router.refresh();
    });
  }

  return (
    <Card className="p-4 sm:p-5">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Category" htmlFor="edit-category" optional>
          <NativeSelect id="edit-category" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">No category</option>
            {POST_CATEGORIES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <Field label="Post" htmlFor="edit-body">
          <Textarea
            id="edit-body"
            value={body}
            onChange={(event) => setBody(event.target.value.slice(0, POST_MAX_LENGTH))}
            rows={8}
            maxLength={POST_MAX_LENGTH}
            className="min-h-[10rem] resize-y"
            required
          />
        </Field>
        <p className={cn("text-right text-xs", remaining < 100 ? "text-warning" : "text-muted-foreground")}>
          {remaining} characters left
        </p>

        {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => router.back()} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={isPending} disabled={unchanged || body.trim().length < 2}>
            Save changes
          </Button>
        </div>
      </form>
    </Card>
  );
}
