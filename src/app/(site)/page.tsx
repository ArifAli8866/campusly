import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Bookmark,
  EyeOff,
  Flag,
  Flame,
  Heart,
  Lock,
  MessageCircle,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";

import { BRAND } from "@/components/brand";
import { Reveal } from "@/components/marketing/reveal";
import { Cloud, PaperHills } from "@/components/marketing/scenery";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/primitives";
import type { PostView, UniversityCard } from "@/lib/db/types";
import { cn, compactNumber } from "@/lib/utils";
import { getSessionUser } from "@/server/auth/session";
import {
  getCatalogueCounts,
  getTrendingTopics,
  getUniversityCards,
  getWeeklyHighlights,
  viewerScope,
} from "@/server/services/queries";

export const metadata: Metadata = {
  title: `${BRAND.name} — ${BRAND.tagline}`,
  description:
    "Join your university community, share what is on your mind, and discover the stories students are talking about. Confession and discussion communities for campuses across Pakistan.",
  alternates: { canonical: "/" },
};

const NOTE_TINTS = ["bg-rose", "bg-butter", "bg-mint", "bg-sky", "bg-peach", "bg-periwinkle"] as const;

const STEPS = [
  { title: "Find your campus", body: "Search your university, pick your campus and join in one tap." },
  { title: "Read what's happening", body: "Your home feed fills with posts from the communities you joined." },
  { title: "Post your way", body: "Share under your name, or flip one switch to post anonymously." },
  { title: "Join the conversation", body: "Like, comment, vote in polls and mention classmates." },
];

const FAQS = [
  {
    q: "Is an anonymous post really anonymous?",
    a: "To other students, yes. Your name, username and photo are never sent to anyone else's browser. Your account is recorded privately so the platform can act on threats, doxxing and abuse — that is a safety requirement, and it is spelled out in our privacy policy.",
  },
  {
    q: "Do I need a university email?",
    a: "No. You can join with any email address or with Google.",
  },
  {
    q: "Can I join more than one campus?",
    a: "Yes. Your profile shows one home university, but you can join as many campus communities as you like.",
  },
  {
    q: "What happens to harmful posts?",
    a: "Any student can report a post, comment or profile. A moderator reviews it, can hide or remove it, and can restrict the account. Every action is recorded.",
  },
  {
    q: "Does it cost anything?",
    a: "No. Joining, posting and commenting are free, and we do not sell personal data.",
  },
];

export default async function LandingPage() {
  // Signed-in students never see the marketing page: the app opens on the feed.
  if (await getSessionUser()) redirect("/home");

  const scope = await viewerScope();
  const [universities, highlights, topics, catalogue] = await Promise.all([
    getUniversityCards(scope, { sort: "most_joined", limit: 10 }),
    getWeeklyHighlights(scope, 6),
    getTrendingTopics(scope, { limit: 6, days: 30 }),
    getCatalogueCounts(scope),
  ]);

  return (
    <>
      {/* ============================================================ hero */}
      <section className="-mt-[5.5rem] px-2.5 pt-2.5 sm:-mt-24 sm:px-4 sm:pt-4">
        <div className="panel grain bg-sky">
          <Cloud className="animate-drift-slow left-0 top-[12%] w-56 opacity-90 blur-[1px]" />
          <Cloud className="animate-drift left-0 top-[34%] w-40 opacity-70 blur-[2px]" style={{ animationDelay: "-16s" }} />
          <Cloud className="animate-drift-slow left-0 top-[4%] w-72 opacity-60 blur-[3px]" style={{ animationDelay: "-40s" }} />
          <PaperHills />

          <div className="relative mx-auto flex max-w-5xl flex-col items-center px-5 pb-0 pt-32 text-center sm:pt-40">
            <h1 className="text-hero animate-rise max-w-[15ch]">Your campus, your stories, your voice</h1>

            <p
              className="animate-rise mt-6 max-w-md text-[1.0625rem] leading-relaxed text-ink-950/75"
              style={{ animationDelay: "90ms" }}
            >
              The place students talk, confess and connect — one community for every campus.
            </p>

            <div
              className="animate-rise mt-8 flex flex-col items-center gap-3 sm:flex-row"
              style={{ animationDelay: "180ms" }}
            >
              <Button asChild variant="glass" size="xl">
                <Link href="/signup">Join {BRAND.name} free</Link>
              </Button>
              <Link
                href="/universities"
                className="group inline-flex items-center gap-1.5 rounded-full px-4 py-3 text-[0.9375rem] font-medium text-ink-950/80 hover:text-ink-950"
              >
                Browse universities
                <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
              </Link>
            </div>

            <HeroPreview posts={highlights} topics={topics.map((topic) => topic.topic)} />
          </div>
        </div>
      </section>

      {/* ================================================ campus marquee */}
      <section className="py-20 sm:py-28">
        <Reveal className="mx-auto max-w-3xl px-5 text-center">
          <h2 className="text-display">{BRAND.name} isn&rsquo;t one big feed. It&rsquo;s your campus.</h2>
          <p className="mx-auto mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-muted-foreground">
            {catalogue.universities > 0
              ? `${compactNumber(catalogue.universities)} universities and ${compactNumber(catalogue.campuses)} campuses, each with a community of its own.`
              : "Every university and campus gets a community of its own."}
          </p>
        </Reveal>

        {universities.length > 0 ? (
          <Reveal delay={120} className="edge-fade-x mt-12 overflow-hidden">
            <div className="marquee gap-5 pr-5" style={{ "--marquee-duration": `${universities.length * 7}s` } as React.CSSProperties}>
              {[...universities, ...universities].map((university, index) => (
                <CampusTile
                  key={`${university.id}-${index}`}
                  university={university}
                  tint={NOTE_TINTS[index % NOTE_TINTS.length]!}
                  duplicate={index >= universities.length}
                />
              ))}
            </div>
          </Reveal>
        ) : null}

        <div className="mt-10 text-center">
          <Button asChild variant="outline" size="lg">
            <Link href="/universities">
              See all universities <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>

      {/* ========================================================= write */}
      <section className="px-2.5 sm:px-4">
        <Reveal className="mx-auto max-w-6xl">
          <div className="panel grain grid items-center gap-10 bg-periwinkle p-6 sm:p-12 lg:grid-cols-2 lg:gap-16 lg:p-16">
            <ComposerMock />

            <div>
              <p className="eyebrow">Write</p>
              <h2 className="text-title mt-4">Say it as you. Or say it anonymously.</h2>
              <p className="mt-5 max-w-md text-[1.0625rem] leading-relaxed text-ink-950/75">
                One switch decides whether a post carries your profile or a plain Anonymous label. Add a poll, tag a
                classmate, pick a category — then post to your campus.
              </p>
              <Button asChild variant="glass" size="lg" className="mt-8">
                <Link href="/signup">Start writing</Link>
              </Button>
            </div>
          </div>
        </Reveal>
      </section>

      {/* =================================================== communities */}
      <section className="mt-6 px-2.5 sm:mt-10 sm:px-4">
        <Reveal className="mx-auto max-w-6xl">
          <div className="panel grain grid gap-10 bg-mint p-6 sm:p-12 lg:grid-cols-[1fr_1.5fr] lg:gap-14 lg:p-16">
            <div>
              <p className="eyebrow">Communities</p>
              <h2 className="text-title mt-4">Everything your campus is talking about, in one place</h2>
              <p className="mt-5 max-w-md text-[1.0625rem] leading-relaxed text-ink-950/75">
                Join your campus and your feed fills itself. See what&rsquo;s trending, follow more than one university,
                and never miss the conversation.
              </p>
              <Button asChild variant="glass" size="lg" className="mt-8">
                <Link href="/universities">Find my campus</Link>
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="panel-card p-6">
                <p className="flex items-center gap-2.5 font-semibold">
                  <Flame className="size-5" aria-hidden /> Trending now
                </p>
                {topics.length > 0 ? (
                  <ul className="mt-4 space-y-2.5">
                    {topics.slice(0, 4).map((topic) => (
                      <li key={topic.topic} className="flex items-center justify-between gap-3 text-[0.9375rem]">
                        <Link
                          href={`/search?q=${encodeURIComponent(topic.topic)}&scope=posts`}
                          className="truncate hover:underline"
                        >
                          {topic.topic}
                        </Link>
                        <span className="shrink-0 text-sm tabular-nums text-ink-950/55">
                          {compactNumber(topic.post_count)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm leading-relaxed text-ink-950/65">
                    Topics start trending as soon as a campus gets talking.
                  </p>
                )}
              </div>

              <div className="panel-card p-6">
                <p className="flex items-center gap-2.5 font-semibold">
                  <BarChart3 className="size-5" aria-hidden /> Polls
                </p>
                <p className="mt-4 text-[0.9375rem]">Best study spot?</p>
                <div className="mt-3 space-y-2">
                  {[
                    ["Library, 2nd floor", 58],
                    ["Café near Gate 2", 31],
                    ["Hostel common room", 11],
                  ].map(([label, share]) => (
                    <div key={label} className="relative overflow-hidden rounded-xl bg-ink-950/5 px-3 py-2 text-sm">
                      <span className="absolute inset-y-0 left-0 rounded-xl bg-mint/70" style={{ width: `${share}%` }} />
                      <span className="relative flex justify-between gap-3">
                        <span>{label}</span>
                        <span className="tabular-nums text-ink-950/60">{share}%</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="panel-card p-6 sm:col-span-2">
                <p className="flex items-center gap-2.5 font-semibold">
                  <Users className="size-5" aria-hidden /> Popular campuses
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  {universities.slice(0, 4).map((university) => (
                    <Link
                      key={university.id}
                      href={`/universities/${university.slug}`}
                      className="truncate rounded-xl bg-mint px-4 py-3 text-center text-sm font-medium transition-colors duration-200 hover:bg-mint/70"
                    >
                      {university.abbreviation ?? university.name}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ======================================================= privacy */}
      <section id="privacy" className="mt-6 px-2.5 sm:mt-10 sm:px-4">
        <Reveal className="mx-auto max-w-6xl">
          <div className="panel grain grid gap-10 bg-butter p-6 sm:p-12 lg:grid-cols-[1fr_1.5fr] lg:gap-14 lg:p-16">
            <div>
              <p className="eyebrow">Privacy</p>
              <h2 className="text-title mt-4">Anonymous to students. Accountable to the rules.</h2>
              <p className="mt-5 max-w-md text-[1.0625rem] leading-relaxed text-ink-950/75">
                Other students can never see who wrote an anonymous post. The platform keeps a private record for one
                reason only: acting on threats, doxxing and harassment.
              </p>
              <Button asChild variant="glass" size="lg" className="mt-8">
                <Link href="/privacy">Read the privacy policy</Link>
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="panel-card p-6 sm:col-span-2">
                <p className="eyebrow">What a classmate sees</p>
                <div className="mt-4 flex items-center gap-3">
                  <Avatar anonymous name="Anonymous" seed="preview" size="md" />
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-semibold">
                      <EyeOff className="size-3.5" aria-hidden /> Anonymous
                    </p>
                    <p className="text-[0.8125rem] text-ink-950/55">Your campus · just now</p>
                  </div>
                </div>
                <p className="mt-3 font-serif text-xl leading-snug">
                  The café near Gate 2 has quietly become the best study spot on campus. That is all.
                </p>
              </div>

              {[
                { icon: Lock, title: "Hidden by the database", body: "Authorship is locked away, not just hidden in the app." },
                { icon: ShieldCheck, title: "Logged disclosure", body: "Only a justified, recorded moderator review can reveal it." },
                { icon: Flag, title: "Report in two taps", body: "Every report reaches a human moderator." },
                { icon: EyeOff, title: "Block and mute", body: "Decide who and what shows up in your feed." },
              ].map((item) => (
                <div key={item.title} className="panel-card p-6">
                  <item.icon className="size-6" strokeWidth={1.6} aria-hidden />
                  <p className="mt-4 font-semibold">{item.title}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-950/65">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </section>

      {/* ================================================== how it works */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="text-display">From sign-up to your first post in two minutes</h2>
        </Reveal>

        <ol className="mt-14 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <Reveal delay={index * 90}>
                <span className="font-serif text-5xl italic text-foreground/25">{index + 1}</span>
                <h3 className="mt-3 font-serif text-2xl tracking-[-0.02em]">{step.title}</h3>
                <p className="mt-2 text-[0.9375rem] leading-relaxed text-muted-foreground">{step.body}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      {/* =========================================================== FAQ */}
      <section className="mx-auto max-w-3xl px-5 pb-20 sm:px-8 sm:pb-28">
        <Reveal>
          <h2 className="text-display text-center">Questions, answered</h2>
        </Reveal>

        <Reveal delay={100} className="mt-10 border-t border-border-strong/70">
          {FAQS.map((faq) => (
            <details key={faq.q} className="group border-b border-border-strong/70 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 font-serif text-[1.375rem] leading-snug tracking-[-0.02em] sm:text-2xl">
                {faq.q}
                <Plus
                  className="size-5 shrink-0 transition-transform duration-300 ease-out group-open:rotate-45"
                  strokeWidth={1.5}
                  aria-hidden
                />
              </summary>
              <p className="max-w-2xl pb-7 text-[1.0625rem] leading-relaxed text-muted-foreground">{faq.a}</p>
            </details>
          ))}
        </Reveal>
      </section>

      {/* =========================================================== CTA */}
      <section className="px-2.5 pb-6 sm:px-4">
        <Reveal className="mx-auto max-w-6xl">
          <div className="panel grain bg-sky px-6 py-20 text-center sm:py-28">
            <Cloud className="animate-drift-slow left-0 top-[14%] w-60 opacity-80 blur-[2px]" />
            <Cloud className="animate-drift left-0 top-[62%] w-44 opacity-70 blur-[2px]" style={{ animationDelay: "-20s" }} />
            <div className="relative">
              <h2 className="text-display mx-auto max-w-[18ch]">Somebody on your campus is already talking about it.</h2>
              <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button asChild size="xl">
                  <Link href="/signup">Create your account</Link>
                </Button>
                <Button asChild variant="glass" size="xl">
                  <Link href="/login">Log in</Link>
                </Button>
              </div>
              <p className="mt-6 text-sm text-ink-950/60">
                Free · No university email needed
                {catalogue.channels > 0 ? ` · ${compactNumber(catalogue.channels)} campus communities` : ""}
              </p>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}

/* -------------------------------------------------------------- pieces */

/** The app window that rises out of the hero, filled with real recent posts. */
function HeroPreview({ posts, topics }: { posts: PostView[]; topics: string[] }) {
  return (
    <div className="animate-rise relative mt-14 w-full max-w-4xl sm:mt-20" style={{ animationDelay: "320ms" }}>
      <div className="overflow-hidden rounded-t-[1.75rem] border border-b-0 border-white/70 bg-white/85 text-left shadow-[var(--shadow-pop)] backdrop-blur-xl">
        <div className="flex items-center gap-2 px-5 py-3.5">
          <span className="size-3 rounded-full bg-[#ff6159]" />
          <span className="size-3 rounded-full bg-[#ffbd2e]" />
          <span className="size-3 rounded-full bg-[#28c941]" />
          <span className="ml-3 rounded-full bg-ink-950/5 px-3 py-1 text-xs font-medium text-ink-950/70">Home</span>
        </div>

        <div className="grid gap-5 px-5 pb-0 sm:grid-cols-[11rem_1fr]">
          <div className="hidden space-y-1 pt-1 text-[0.8125rem] sm:block">
            {["Home", "Explore", "Communities", "Saved"].map((label, index) => (
              <p key={label} className={cn("rounded-lg px-3 py-1.5", index === 0 ? "bg-ink-950/6 font-medium" : "text-ink-950/60")}>
                {label}
              </p>
            ))}
            {topics.length > 0 ? (
              <>
                <p className="px-3 pb-1 pt-4 text-[0.6875rem] font-semibold text-ink-950/45">Trending</p>
                {topics.slice(0, 3).map((topic) => (
                  <p key={topic} className="truncate px-3 py-1 text-ink-950/60">
                    {topic}
                  </p>
                ))}
              </>
            ) : null}
          </div>

          {posts.length > 0 ? (
            <div className="grid max-h-[17rem] grid-cols-2 gap-3 overflow-hidden sm:max-h-[19rem] md:grid-cols-3">
              {posts.slice(0, 6).map((post, index) => (
                <NoteCard key={post.id} post={post} tint={NOTE_TINTS[index % NOTE_TINTS.length]!} />
              ))}
            </div>
          ) : (
            <p className="pb-10 pt-4 text-sm text-ink-950/60">
              Campus feeds appear here as students post. Be the first in your community.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function NoteCard({ post, tint }: { post: PostView; tint: string }) {
  const author = post.is_anonymous ? "Anonymous" : (post.author_display_name ?? "Student");

  return (
    <Link
      href={`/p/${post.id}`}
      className="lift block overflow-hidden rounded-2xl bg-white shadow-[var(--shadow-soft)] ring-1 ring-ink-950/5"
    >
      <span className={cn("block h-1.5", tint)} />
      <span className="block p-3.5">
        <span className="block truncate text-[0.8125rem] font-semibold">{author}</span>
        <span className="block truncate text-[0.6875rem] text-ink-950/50">
          {post.university_abbreviation ?? post.university_name}
        </span>
        <span className="mt-2 line-clamp-4 block text-xs leading-relaxed text-ink-950/75">{post.body}</span>
        <span className="mt-3 flex items-center gap-3 text-[0.6875rem] text-ink-950/50">
          <span className="inline-flex items-center gap-1">
            <Heart className="size-3" aria-hidden /> {compactNumber(post.like_count)}
          </span>
          <span className="inline-flex items-center gap-1">
            <MessageCircle className="size-3" aria-hidden /> {compactNumber(post.comment_count)}
          </span>
        </span>
      </span>
    </Link>
  );
}

function CampusTile({
  university,
  tint,
  duplicate,
}: {
  university: UniversityCard;
  tint: string;
  duplicate: boolean;
}) {
  const monogram = university.abbreviation
    ? university.abbreviation.replace(/[^A-Za-z-]/g, "").slice(0, 6)
    : university.name
        .split(" ")
        .filter((word) => /^[A-Z]/.test(word))
        .map((word) => word[0])
        .join("")
        .slice(0, 4);

  return (
    <Link
      href={`/universities/${university.slug}`}
      // The second copy only exists to make the loop seamless.
      aria-hidden={duplicate || undefined}
      tabIndex={duplicate ? -1 : undefined}
      className="group block w-56 shrink-0 text-center sm:w-60"
    >
      <span
        className={cn(
          "lift flex aspect-[4/5] items-center justify-center rounded-[2rem] shadow-[var(--shadow-block)]",
          tint,
        )}
      >
        <span className="font-serif text-[2.5rem] tracking-[-0.04em] text-ink-950 transition-transform duration-500 ease-out group-hover:scale-110">
          {monogram}
        </span>
      </span>
      <span className="mt-5 block truncate px-2 text-[0.8125rem] font-semibold uppercase tracking-wide">
        {university.name}
      </span>
      <span className="mt-1.5 block font-serif text-lg italic leading-snug text-foreground/75">
        {[university.city, `${compactNumber(university.member_count)} ${university.member_count === 1 ? "member" : "members"}`]
          .filter(Boolean)
          .join(" · ")}
      </span>
    </Link>
  );
}

/** A still life of the composer: two stacked windows, like sheets of paper. */
function ComposerMock() {
  return (
    <div className="relative mx-auto w-full max-w-md pb-28" aria-hidden>
      <div className="animate-float-slow rounded-[1.5rem] bg-white/55 p-4 shadow-[var(--shadow-block)] ring-1 ring-white/60" style={{ "--tilt": "-1.5deg" } as React.CSSProperties}>
        <div className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-ink-950/15" />
          <span className="size-2.5 rounded-full bg-ink-950/15" />
          <span className="size-2.5 rounded-full bg-ink-950/15" />
          <span className="ml-2 rounded-lg bg-ink-950/8 px-2.5 py-1 text-xs font-medium">New post</span>
        </div>
        <div className="mt-4 rounded-2xl bg-white p-5">
          <p className="font-serif text-xl leading-snug">Is anyone else pretending to understand the new timetable?</p>
          <div className="mt-4 flex flex-wrap gap-1.5 text-xs">
            <span className="rounded-full bg-ink-950/6 px-2.5 py-1">Campus life</span>
            <span className="rounded-full bg-ink-950/6 px-2.5 py-1">Poll</span>
          </div>
        </div>
      </div>

      <div
        className="animate-float absolute bottom-0 right-0 w-[78%] rounded-[1.5rem] bg-peach p-4 shadow-[var(--shadow-block)] sm:-right-4"
        style={{ "--tilt": "2deg" } as React.CSSProperties}
      >
        <div className="flex items-center justify-between rounded-2xl bg-white p-4">
          <span className="flex items-center gap-2.5 text-sm font-medium">
            <EyeOff className="size-4" /> Post anonymously
          </span>
          <span className="flex h-6 w-11 items-center justify-end rounded-full bg-ink-950 p-0.5">
            <span className="size-5 rounded-full bg-white" />
          </span>
        </div>
        <div className="mt-2.5 flex items-center justify-between px-1 text-xs text-ink-950/60">
          <span className="inline-flex items-center gap-1.5">
            <Bookmark className="size-3.5" /> Saved as draft
          </span>
          <span className="rounded-full bg-ink-950 px-3.5 py-1.5 font-medium text-white">Post</span>
        </div>
      </div>
    </div>
  );
}
