import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { PostEditForm } from "@/components/content/post-edit-form";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { requireOnboarded } from "@/server/auth/context";
import { getOwnedPost } from "@/server/services/ownership";

export const metadata: Metadata = {
  title: "Edit post",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const context = await requireOnboarded(`/p/${id}/edit`);

  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const post = await getOwnedPost(context.db, context.id, id);
  // Not found and not yours look the same, so the page never confirms that a
  // particular anonymous post exists.
  if (!post || post.deleted_at) notFound();

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-8">
      <Button asChild variant="ghost" size="sm" className="mb-4">
        <Link href={`/p/${post.id}`}>
          <ArrowLeft /> Back to post
        </Link>
      </Button>

      <PageHeader
        title="Edit post"
        description={`Posted ${post.is_anonymous ? "anonymously" : "publicly"} in ${post.channel_name}. The community and anonymity choice cannot be changed after publishing.`}
      />

      <div className="mt-5">
        <PostEditForm postId={post.id} initialBody={post.body} initialCategory={post.category ?? ""} />
      </div>
    </div>
  );
}
