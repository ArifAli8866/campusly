"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Avatar, Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/fields";
import { BIO_MAX_LENGTH } from "@/lib/constants";
import type { CampusChoice, UniversityChoice } from "@/lib/db/types";
import { checkUsernameAction, updateProfileAction } from "@/server/actions/profile";

interface ProfileValues {
  displayName: string;
  username: string;
  bio: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  universityId: string;
  campusId: string;
  degreeProgram: string;
  department: string;
  semester: string;
  graduationYear: string;
  country: string;
  usernameChangedAt: string | null;
}

async function uploadTo(bucket: "avatars" | "banners", file: File): Promise<string> {
  const payload = new FormData();
  payload.set("bucket", bucket);
  payload.set("file", file);
  const response = await fetch("/api/upload", { method: "POST", body: payload });
  const data = (await response.json()) as { path?: string; error?: string };
  if (!response.ok || !data.path) throw new Error(data.error ?? "The image could not be uploaded.");
  return data.path;
}

export function ProfileSettingsForm({
  profile,
  universities: initialUniversities,
}: {
  profile: ProfileValues;
  universities: UniversityChoice[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [values, setValues] = useState(profile);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [usernameState, setUsernameState] = useState<"unchanged" | "checking" | "free" | "taken" | "invalid">(
    "unchanged",
  );
  const [uploading, setUploading] = useState<"avatars" | "banners" | null>(null);

  const [universityQuery, setUniversityQuery] = useState("");
  const [universities, setUniversities] = useState(initialUniversities);
  const [campuses, setCampuses] = useState<CampusChoice[]>([]);
  const [campusesLoading, setCampusesLoading] = useState(false);

  function set<K extends keyof ProfileValues>(key: K, value: ProfileValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  /* ---------------------------------------------------- username availability */
  useEffect(() => {
    const normalised = values.username.trim().toLowerCase();
    if (normalised === profile.username) {
      setUsernameState("unchanged");
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(normalised)) {
      setUsernameState("invalid");
      return;
    }
    setUsernameState("checking");
    const timer = setTimeout(async () => {
      const result = await checkUsernameAction(normalised);
      setUsernameState(result.ok && result.data?.available ? "free" : "taken");
    }, 320);
    return () => clearTimeout(timer);
  }, [values.username, profile.username]);

  /* ------------------------------------------------------ university search */
  useEffect(() => {
    if (universityQuery.trim().length === 0) {
      setUniversities(initialUniversities);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const response = await fetch(`/api/universities?q=${encodeURIComponent(universityQuery)}`);
      if (cancelled) return;
      const data = (await response.json()) as { universities?: UniversityChoice[] };
      const found = data.universities ?? [];
      // Keep the current selection visible while searching.
      const selected = initialUniversities.find((u) => u.id === values.universityId);
      setUniversities(selected && !found.some((u) => u.id === selected.id) ? [selected, ...found] : found);
    }, 260);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [universityQuery, initialUniversities, values.universityId]);

  /* --------------------------------------------------------------- campuses */
  useEffect(() => {
    if (!values.universityId) {
      setCampuses([]);
      return;
    }
    let cancelled = false;
    setCampusesLoading(true);
    fetch(`/api/campuses?universityId=${encodeURIComponent(values.universityId)}`)
      .then((response) => response.json() as Promise<{ campuses?: CampusChoice[] }>)
      .then((data) => {
        if (cancelled) return;
        const list = data.campuses ?? [];
        setCampuses(list);
        setValues((current) => {
          if (current.campusId && list.some((c) => c.id === current.campusId)) return current;
          return { ...current, campusId: list.find((c) => c.is_main)?.id ?? list[0]?.id ?? "" };
        });
      })
      .catch(() => !cancelled && setCampuses([]))
      .finally(() => !cancelled && setCampusesLoading(false));
    return () => {
      cancelled = true;
    };
  }, [values.universityId]);

  async function handleImage(bucket: "avatars" | "banners", event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(bucket);
    try {
      const url = await uploadTo(bucket, file);
      set(bucket === "avatars" ? "avatarUrl" : "bannerUrl", url);
      toast.success("Image uploaded. Save to apply it.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The image could not be uploaded.");
    } finally {
      setUploading(null);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (usernameState === "taken" || usernameState === "invalid") {
      toast.error("Choose an available username first.");
      return;
    }

    const formData = new FormData();
    formData.set("displayName", values.displayName);
    formData.set("username", values.username.trim().toLowerCase());
    formData.set("bio", values.bio);
    formData.set("universityId", values.universityId);
    formData.set("campusId", values.campusId);
    formData.set("degreeProgram", values.degreeProgram);
    formData.set("department", values.department);
    formData.set("semester", values.semester);
    formData.set("graduationYear", values.graduationYear);
    formData.set("country", values.country);
    formData.set("avatarUrl", values.avatarUrl ?? "");
    formData.set("bannerUrl", values.bannerUrl ?? "");

    startTransition(async () => {
      const result = await updateProfileAction(formData);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        toast.error(result.error);
        return;
      }
      setErrors({});
      toast.success(result.message ?? "Profile updated.");
      router.refresh();
    });
  }

  const usernameHint =
    usernameState === "checking"
      ? "Checking availability…"
      : usernameState === "free"
        ? "Available."
        : usernameState === "taken"
          ? "That username is taken."
          : usernameState === "invalid"
            ? "3–24 characters: lowercase letters, numbers and underscores."
            : "You can change your username once every 14 days.";

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* ----------------------------------------------------------- images */}
      <Card className="overflow-hidden">
        <div className="relative h-32 bg-gradient-to-br from-accent/25 via-muted to-muted sm:h-40">
          {values.bannerUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={values.bannerUrl} alt="" className="absolute inset-0 size-full object-cover" />
          ) : null}
          <div className="absolute right-3 top-3 flex gap-2">
            <Button type="button" size="sm" variant="outline" asChild>
              <label className="cursor-pointer bg-card/90">
                {uploading === "banners" ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
                Banner
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(event) => handleImage("banners", event)}
                  disabled={uploading !== null}
                />
              </label>
            </Button>
            {values.bannerUrl ? (
              <Button type="button" size="sm" variant="outline" className="bg-card/90" onClick={() => set("bannerUrl", null)} aria-label="Remove banner">
                <Trash2 className="size-3.5" />
              </Button>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 p-4">
          <Avatar src={values.avatarUrl} name={values.displayName || "You"} size="lg" />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" asChild>
              <label className="cursor-pointer">
                {uploading === "avatars" ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
                Change photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="sr-only"
                  onChange={(event) => handleImage("avatars", event)}
                  disabled={uploading !== null}
                />
              </label>
            </Button>
            {values.avatarUrl ? (
              <Button type="button" size="sm" variant="ghost" onClick={() => set("avatarUrl", null)}>
                Remove
              </Button>
            ) : null}
          </div>
          <p className="w-full text-xs text-muted-foreground">Photo up to 2 MB, banner up to 5 MB. JPG, PNG or WebP.</p>
        </div>
      </Card>

      {/* ---------------------------------------------------------- basics */}
      <Card className="space-y-4 p-4 sm:p-5">
        <h2 className="text-[0.9375rem] font-semibold">Basics</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Display name" htmlFor="displayName" error={errors.displayName?.[0]}>
            <Input
              id="displayName"
              value={values.displayName}
              onChange={(event) => set("displayName", event.target.value)}
              maxLength={60}
              required
            />
          </Field>
          <Field
            label="Username"
            htmlFor="username"
            error={errors.username?.[0] ?? (usernameState === "taken" || usernameState === "invalid" ? usernameHint : undefined)}
            hint={usernameHint}
          >
            <Input
              id="username"
              value={values.username}
              onChange={(event) => set("username", event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
              maxLength={24}
              autoComplete="off"
              required
            />
          </Field>
        </div>
        <Field label="Bio" htmlFor="bio" optional error={errors.bio?.[0]} hint={`${values.bio.length}/${BIO_MAX_LENGTH}`}>
          <Textarea
            id="bio"
            value={values.bio}
            onChange={(event) => set("bio", event.target.value.slice(0, BIO_MAX_LENGTH))}
            rows={3}
            placeholder="A line or two about you."
          />
        </Field>
      </Card>

      {/* ------------------------------------------------------- university */}
      <Card className="space-y-4 p-4 sm:p-5">
        <h2 className="text-[0.9375rem] font-semibold">University</h2>
        <Field label="Search universities" htmlFor="universitySearch" optional>
          <Input
            id="universitySearch"
            value={universityQuery}
            onChange={(event) => setUniversityQuery(event.target.value)}
            placeholder="Type a name or abbreviation, e.g. NUST"
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="University" htmlFor="universityId" error={errors.universityId?.[0]}>
            <NativeSelect
              id="universityId"
              value={values.universityId}
              onChange={(event) => setValues((current) => ({ ...current, universityId: event.target.value, campusId: "" }))}
            >
              <option value="">Not set</option>
              {universities.map((university) => (
                <option key={university.id} value={university.id}>
                  {university.abbreviation ? `${university.abbreviation} — ${university.name}` : university.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Campus" htmlFor="campusId" error={errors.campusId?.[0]}>
            <NativeSelect
              id="campusId"
              value={values.campusId}
              onChange={(event) => set("campusId", event.target.value)}
              disabled={!values.universityId || campusesLoading}
            >
              <option value="">{campusesLoading ? "Loading…" : "Not set"}</option>
              {campuses.map((campus) => (
                <option key={campus.id} value={campus.id}>
                  {campus.name}
                  {campus.city ? ` · ${campus.city}` : ""}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Degree programme" htmlFor="degreeProgram" optional error={errors.degreeProgram?.[0]}>
            <Input
              id="degreeProgram"
              value={values.degreeProgram}
              onChange={(event) => set("degreeProgram", event.target.value)}
              maxLength={120}
              placeholder="BS Computer Science"
            />
          </Field>
          <Field label="Department" htmlFor="department" optional error={errors.department?.[0]}>
            <Input
              id="department"
              value={values.department}
              onChange={(event) => set("department", event.target.value)}
              maxLength={120}
            />
          </Field>
          <Field label="Semester" htmlFor="semester" optional error={errors.semester?.[0]}>
            <Input
              id="semester"
              value={values.semester}
              onChange={(event) => set("semester", event.target.value)}
              maxLength={40}
              placeholder="5th"
            />
          </Field>
          <Field label="Graduation year" htmlFor="graduationYear" optional error={errors.graduationYear?.[0]}>
            <Input
              id="graduationYear"
              inputMode="numeric"
              value={values.graduationYear}
              onChange={(event) => set("graduationYear", event.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="2027"
            />
          </Field>
        </div>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setValues(profile)} disabled={isPending}>
          Reset
        </Button>
        <Button type="submit" loading={isPending} disabled={uploading !== null}>
          Save profile
        </Button>
      </div>
    </form>
  );
}
