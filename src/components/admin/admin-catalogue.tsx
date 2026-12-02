"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Building2, GitMerge, MapPin, Pencil, Plus, Power } from "lucide-react";
import { toast } from "sonner";

import { Badge, Card, EmptyState } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, InlineAlert, NativeSelect, Textarea } from "@/components/ui/fields";
import { ConfirmDialog, Dialog, DialogContent } from "@/components/ui/overlays";
import { mergeUniversitiesAction, setCommunityActiveAction, upsertCampusAction, upsertUniversityAction } from "@/server/actions/admin";
import type { AdminCampus, AdminUniversity } from "@/server/services/admin-queries";

type Result = { ok: boolean; error?: string; message?: string; fieldErrors?: Record<string, string[]> };

function useAction() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  function run(action: () => Promise<Result>, after?: () => void) {
    setFieldErrors({});
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        toast.error(result.error ?? "Something went wrong.");
        return;
      }
      toast.success(result.message ?? "Saved.");
      after?.();
      router.refresh();
    });
  }

  return { run, isPending, fieldErrors };
}

const INSTITUTION_TYPES = [
  ["public", "Public"],
  ["private", "Private"],
  ["semi_government", "Semi-government"],
  ["military", "Military"],
  ["unknown", "Unknown"],
] as const;

const STATUSES = [
  ["active", "Active"],
  ["pending_review", "Pending review"],
  ["merged", "Merged"],
  ["archived", "Archived"],
] as const;

/* ============================================================== universities */

export function AdminCatalogue({
  universities,
  selectedUniversityId,
  campuses,
}: {
  universities: AdminUniversity[];
  selectedUniversityId: string | null;
  campuses: AdminCampus[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<AdminUniversity | "new" | null>(null);

  const visible = useMemo(() => {
    const term = filter.trim().toLowerCase();
    if (!term) return universities;
    return universities.filter(
      (u) => u.name.toLowerCase().includes(term) || (u.abbreviation ?? "").toLowerCase().includes(term) || (u.city ?? "").toLowerCase().includes(term),
    );
  }, [filter, universities]);

  const selected = universities.find((u) => u.id === selectedUniversityId) ?? null;

  function select(id: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", "catalogue");
    params.set("uni", id);
    router.push(`/admin?${params.toString()}`, { scroll: false });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-2">
          <h2 className="text-[0.9375rem] font-semibold">Universities</h2>
          <Badge size="sm">{universities.length}</Badge>
          <Button size="sm" className="ml-auto" onClick={() => setEditing("new")}>
            <Plus /> Add
          </Button>
        </div>
        <Input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Filter by name, acronym or city…" aria-label="Filter universities" />
        <ul className="max-h-[32rem] divide-y divide-border/60 overflow-y-auto rounded-lg border border-border">
          {visible.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                onClick={() => select(u.id)}
                aria-current={u.id === selectedUniversityId ? "true" : undefined}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-[0.8125rem] hover:bg-muted/60 ${u.id === selectedUniversityId ? "bg-muted" : ""}`}
              >
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium">{u.abbreviation ?? u.name}</span>
                  {u.abbreviation ? <span className="text-muted-foreground"> · {u.name}</span> : null}
                </span>
                {u.status !== "active" ? <Badge variant="warning" size="sm">{u.status.replace("_", " ")}</Badge> : null}
                {!u.is_active ? <Badge variant="danger" size="sm">inactive</Badge> : null}
              </button>
            </li>
          ))}
          {visible.length === 0 ? <li className="px-3 py-6 text-center text-xs text-muted-foreground">No matches.</li> : null}
        </ul>
      </Card>

      <div className="space-y-5">
        {selected ? (
          <UniversityDetail key={selected.id} university={selected} campuses={campuses} onEdit={() => setEditing(selected)} />
        ) : (
          <EmptyState icon={Building2} title="Pick a university" description="Select one on the left to edit it and manage its campuses and communities." />
        )}
        <MergeUniversities universities={universities} />
      </div>

      <Dialog open={editing !== null} onOpenChange={(open) => (open ? null : setEditing(null))}>
        <DialogContent
          title={editing === "new" ? "Add a university" : "Edit university"}
          description="Changes are visible across the directory immediately."
          className="max-w-xl"
        >
          {editing ? (
            <UniversityForm key={editing === "new" ? "new" : editing.id} university={editing === "new" ? null : editing} onDone={() => setEditing(null)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function UniversityForm({ university, onDone }: { university: AdminUniversity | null; onDone: () => void }) {
  const { run, isPending, fieldErrors } = useAction();
  const [isFeatured, setIsFeatured] = useState(university?.is_featured ?? false);
  const [isActive, setIsActive] = useState(university?.is_active ?? true);

  return (
    <form
      className="space-y-3"
      action={(formData) => {
        formData.set("isFeatured", String(isFeatured));
        formData.set("isActive", String(isActive));
        run(() => upsertUniversityAction(formData), onDone);
      }}
    >
      <input type="hidden" name="id" value={university?.id ?? ""} />
      {/* The action rewrites every column, so existing media must round-trip. */}
      <input type="hidden" name="logoUrl" value={university?.logo_url ?? ""} />
      <input type="hidden" name="bannerUrl" value={university?.banner_url ?? ""} />

      <Field label="Name" htmlFor="uni-name" error={fieldErrors.name?.[0]}>
        <Input id="uni-name" name="name" defaultValue={university?.name ?? ""} required minLength={3} maxLength={200} />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Abbreviation" htmlFor="uni-abbr" optional>
          <Input id="uni-abbr" name="abbreviation" defaultValue={university?.abbreviation ?? ""} maxLength={40} />
        </Field>
        <Field label="City" htmlFor="uni-city" optional>
          <Input id="uni-city" name="city" defaultValue={university?.city ?? ""} maxLength={80} />
        </Field>
        <Field label="Province" htmlFor="uni-province" optional>
          <Input id="uni-province" name="province" defaultValue={university?.province ?? ""} maxLength={80} />
        </Field>
        <Field label="Type" htmlFor="uni-type">
          <NativeSelect id="uni-type" name="institutionType" defaultValue={university?.institution_type ?? "unknown"}>
            {INSTITUTION_TYPES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Status" htmlFor="uni-status">
          <NativeSelect id="uni-status" name="status" defaultValue={university?.status ?? "active"}>
            {STATUSES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <Field label="Description" htmlFor="uni-desc" optional>
        <Textarea id="uni-desc" name="description" defaultValue={university?.description ?? ""} maxLength={1200} rows={3} />
      </Field>
      <div className="flex flex-wrap gap-5 text-[0.8125rem]">
        <label className="flex items-center gap-2">
          <Checkbox checked={isActive} onCheckedChange={(value) => setIsActive(value === true)} /> Active
        </label>
        <label className="flex items-center gap-2">
          <Checkbox checked={isFeatured} onCheckedChange={(value) => setIsFeatured(value === true)} /> Featured
        </label>
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="outline" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={isPending}>
          {university ? "Save changes" : "Add university"}
        </Button>
      </div>
    </form>
  );
}

/* =================================================================== campuses */

function UniversityDetail({ university, campuses, onEdit }: { university: AdminUniversity; campuses: AdminCampus[]; onEdit: () => void }) {
  const [editing, setEditing] = useState<AdminCampus | "new" | null>(null);

  return (
    <Card className="space-y-4 p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[0.9375rem] font-semibold">{university.name}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {[university.abbreviation, university.city, university.province, university.institution_type.replace("_", " ")].filter(Boolean).join(" · ")}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onEdit}>
          <Pencil /> Edit
        </Button>
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus /> Add campus
        </Button>
      </div>

      {campuses.length === 0 ? (
        <EmptyState icon={MapPin} title="No campuses yet" description="Add a campus — it gets its own community channel automatically." />
      ) : (
        <ul className="divide-y divide-border/60 rounded-lg border border-border">
          {campuses.map((campus) => (
            <CampusRow key={campus.id} campus={campus} onEdit={() => setEditing(campus)} />
          ))}
        </ul>
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => (open ? null : setEditing(null))}>
        <DialogContent title={editing === "new" ? "Add a campus" : "Edit campus"} description={university.name}>
          {editing ? (
            <CampusForm
              key={editing === "new" ? "new" : editing.id}
              universityId={university.id}
              campus={editing === "new" ? null : editing}
              onDone={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function CampusRow({ campus, onEdit }: { campus: AdminCampus; onEdit: () => void }) {
  const { run, isPending } = useAction();
  const channel = campus.channel;

  return (
    <li className="flex flex-wrap items-center gap-2 px-3 py-2.5 text-[0.8125rem]">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-1.5 font-medium">
          {campus.name}
          {campus.is_main ? <Badge variant="subtle" size="sm">main</Badge> : null}
          {!campus.is_active ? <Badge variant="danger" size="sm">campus inactive</Badge> : null}
        </p>
        <p className="text-xs text-muted-foreground">
          {[campus.city, campus.province].filter(Boolean).join(", ") || "No location"}
          {channel ? (
            <>
              {" · "}
              <Link href={`/channels/${channel.slug}`} className="underline-offset-2 hover:underline">
                /{channel.slug}
              </Link>
            </>
          ) : (
            " · no community channel"
          )}
        </p>
      </div>
      {channel ? (
        <ConfirmDialog
          trigger={
            <Button variant={channel.is_active ? "outline" : "subtle"} size="sm" disabled={isPending}>
              <Power /> {channel.is_active ? "Deactivate" : "Activate"}
            </Button>
          }
          title={channel.is_active ? `Deactivate ${channel.name}?` : `Activate ${channel.name}?`}
          description={
            channel.is_active
              ? "The community disappears from feeds and nobody can post in it. Existing posts are kept."
              : "The community becomes visible again and members can post."
          }
          confirmLabel={channel.is_active ? "Deactivate" : "Activate"}
          tone={channel.is_active ? "danger" : "primary"}
          loading={isPending}
          onConfirm={() => run(() => setCommunityActiveAction(channel.id, !channel.is_active))}
        />
      ) : null}
      <Button variant="ghost" size="sm" onClick={onEdit}>
        <Pencil /> Edit
      </Button>
    </li>
  );
}

function CampusForm({ universityId, campus, onDone }: { universityId: string; campus: AdminCampus | null; onDone: () => void }) {
  const { run, isPending, fieldErrors } = useAction();
  const [isActive, setIsActive] = useState(campus?.is_active ?? true);
  const [isMain, setIsMain] = useState(campus?.is_main ?? false);

  return (
    <form
      className="space-y-3"
      action={(formData) => {
        formData.set("isActive", String(isActive));
        formData.set("isMain", String(isMain));
        run(() => upsertCampusAction(formData), onDone);
      }}
    >
      <input type="hidden" name="id" value={campus?.id ?? ""} />
      <input type="hidden" name="universityId" value={universityId} />
      <Field label="Campus name" htmlFor="campus-name" error={fieldErrors.name?.[0]}>
        <Input id="campus-name" name="name" defaultValue={campus?.name ?? ""} required minLength={2} maxLength={160} />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="City" htmlFor="campus-city" optional>
          <Input id="campus-city" name="city" defaultValue={campus?.city ?? ""} maxLength={80} />
        </Field>
        <Field label="Province" htmlFor="campus-province" optional>
          <Input id="campus-province" name="province" defaultValue={campus?.province ?? ""} maxLength={80} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-5 text-[0.8125rem]">
        <label className="flex items-center gap-2">
          <Checkbox checked={isActive} onCheckedChange={(value) => setIsActive(value === true)} /> Active
        </label>
        <label className="flex items-center gap-2">
          <Checkbox checked={isMain} onCheckedChange={(value) => setIsMain(value === true)} /> Main campus
        </label>
      </div>
      {!campus ? (
        <p className="text-xs text-muted-foreground">A community channel is created for the new campus automatically.</p>
      ) : null}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="outline" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={isPending}>
          {campus ? "Save changes" : "Add campus"}
        </Button>
      </div>
    </form>
  );
}

/* ====================================================================== merge */

function MergeUniversities({ universities }: { universities: AdminUniversity[] }) {
  const { run, isPending } = useAction();
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const candidates = universities.filter((u) => u.status !== "merged");
  const source = universities.find((u) => u.id === sourceId);
  const target = universities.find((u) => u.id === targetId);

  return (
    <Card className="space-y-3 p-4">
      <h2 className="flex items-center gap-2 text-[0.9375rem] font-semibold">
        <GitMerge className="size-4" aria-hidden /> Merge duplicate universities
      </h2>
      <InlineAlert tone="warning">
        The duplicate is archived and its name kept as a search alias. Its campuses, memberships and posts stay where they are.
      </InlineAlert>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Duplicate (archive this)" htmlFor="merge-source">
          <NativeSelect id="merge-source" value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
            <option value="">Choose…</option>
            {candidates.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Keep this one" htmlFor="merge-target">
          <NativeSelect id="merge-target" value={targetId} onChange={(event) => setTargetId(event.target.value)}>
            <option value="">Choose…</option>
            {candidates
              .filter((u) => u.id !== sourceId)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </NativeSelect>
        </Field>
      </div>
      <div className="flex justify-end">
        <ConfirmDialog
          trigger={
            <Button size="sm" variant="danger" disabled={!source || !target || sourceId === targetId || isPending}>
              <GitMerge /> Merge
            </Button>
          }
          title="Merge these universities?"
          description={`"${source?.name ?? ""}" will be archived and treated as an alias of "${target?.name ?? ""}".`}
          confirmLabel="Merge"
          loading={isPending}
          onConfirm={() => {
            const formData = new FormData();
            formData.set("sourceId", sourceId);
            formData.set("targetId", targetId);
            run(() => mergeUniversitiesAction(formData), () => {
              setSourceId("");
              setTargetId("");
            });
          }}
        />
      </div>
    </Card>
  );
}
