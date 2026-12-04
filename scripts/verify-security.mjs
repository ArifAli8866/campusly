#!/usr/bin/env node
/**
 * Security smoke test for the anonymous-identity model.
 *
 * Runs against the local embedded Postgres using the real migrations, real
 * column grants and real RLS. Every check runs as the `authenticated` role with
 * a specific JWT subject, exactly as PostgREST would.
 *
 * Usage: node scripts/verify-security.mjs
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

let passed = 0;
let failed = 0;

function check(label, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${label}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

async function asActor(pg, actorId, sql, params = []) {
  await pg.query("begin");
  try {
    if (actorId === "__service__") {
      await pg.query("set local role service_role");
    } else if (actorId === null) {
      await pg.query("set local role anon");
      await pg.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: "anon" })]);
    } else {
      await pg.query("set local role authenticated");
      await pg.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: actorId, role: "authenticated" }),
      ]);
    }
    const result = await pg.query(sql, params);
    await pg.query("commit");
    return { ok: true, rows: result.rows ?? [] };
  } catch (error) {
    await pg.query("rollback").catch(() => undefined);
    return { ok: false, error };
  }
}

const pg = await PGlite.create();

// ---- schema + seed ---------------------------------------------------------
await pg.exec(readFileSync(join(ROOT, "supabase/local/0000_bootstrap.sql"), "utf8"));
for (const file of readdirSync(join(ROOT, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort()) {
  await pg.exec(readFileSync(join(ROOT, "supabase/migrations", file), "utf8"));
}
await pg.exec(readFileSync(join(ROOT, "supabase/seed/seed.sql"), "utf8"));

// ---- fixtures --------------------------------------------------------------
const ALICE = "11111111-1111-4111-8111-111111111111"; // author of an anonymous confession
const BOB = "22222222-2222-4222-8222-222222222222"; // ordinary reader
const MOD = "33333333-3333-4333-8333-333333333333"; // moderator
const ADMIN = "44444444-4444-4444-8444-444444444444"; // administrator

await pg.exec(`
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('${ALICE}', 'alice@example.edu.pk', now(), '{"full_name":"Alice Khan"}'),
  ('${BOB}',   'bob@example.edu.pk',   now(), '{"full_name":"Bob Ahmed"}'),
  ('${MOD}',   'mod@example.edu.pk',   now(), '{"full_name":"Moderator One"}'),
  ('${ADMIN}', 'admin@example.edu.pk', now(), '{"full_name":"Administrator"}');

update public.user_roles set role = 'moderator' where user_id = '${MOD}';
update public.user_roles set role = 'admin'     where user_id = '${ADMIN}';

update public.profiles set university_id = (select id from public.universities where slug = 'fast-national-university-of-computer-and-emerging-sciences'),
                            campus_id     = (select id from public.campuses where slug = 'fast-national-university-of-computer-and-emerging-sciences-islamabad-campus')
where id = '${ALICE}';

insert into public.channel_members (user_id, channel_id, university_id)
select '${ALICE}', c.id, c.university_id
from public.channels c where c.slug = 'fast-national-university-of-computer-and-emerging-sciences-islamabad-campus';

insert into public.channel_members (user_id, channel_id, university_id)
select '${BOB}', c.id, c.university_id
from public.channels c where c.slug = 'fast-national-university-of-computer-and-emerging-sciences-islamabad-campus';

insert into public.posts (id, channel_id, university_id, author_id, body, is_anonymous)
select 'aaaaaaaa-0000-4000-8000-000000000001', c.id, c.university_id, '${ALICE}',
       'Anonymous confession: the library AC has been broken for three weeks.', true
from public.channels c where c.slug = 'fast-national-university-of-computer-and-emerging-sciences-islamabad-campus';

insert into public.posts (id, channel_id, university_id, author_id, body, is_anonymous)
select 'aaaaaaaa-0000-4000-8000-000000000002', c.id, c.university_id, '${ALICE}',
       'Public post: looking for a study group for Discrete Structures.', false
from public.channels c where c.slug = 'fast-national-university-of-computer-and-emerging-sciences-islamabad-campus';
`);

const ANON_POST = "aaaaaaaa-0000-4000-8000-000000000001";
const PUBLIC_POST = "aaaaaaaa-0000-4000-8000-000000000002";

console.log("\n── Anonymous identity ─────────────────────────────────────────");

// 1. A client cannot even select the author_id column.
{
  const r = await asActor(pg, BOB, `select author_id from public.posts where id = $1`, [ANON_POST]);
  check(
    "client cannot select posts.author_id directly (column privilege revoked)",
    !r.ok && String(r.error?.message ?? "").includes("permission denied"),
    r.ok ? "query succeeded — identity column is exposed!" : undefined,
  );
}

// 2. feed_posts never hands out the author of an anonymous post.
{
  const r = await asActor(pg, BOB, `select id, is_anonymous, author_id, author_username, author_display_name from public.feed_posts(null,'latest',null,null,0,50)`);
  const anon = r.rows?.find((row) => row.id === ANON_POST);
  check("feed_posts returns the anonymous post to a reader", Boolean(anon));
  check("feed_posts nulls author_id for a non-author", anon?.author_id === null, `got ${anon?.author_id}`);
  check("feed_posts nulls author_username", anon?.author_username === null);
  check("feed_posts nulls author_display_name", anon?.author_display_name === null);

  const pub = r.rows?.find((row) => row.id === PUBLIC_POST);
  check("feed_posts still attributes public posts", pub?.author_username === "alice", `got ${pub?.author_username}`);
}

// 3. The author still sees and can manage their own confession.
{
  const r = await asActor(pg, ALICE, `select id, author_id, viewer_can_manage from public.feed_posts(null,'latest',null,null,0,50)`);
  const anon = r.rows?.find((row) => row.id === ANON_POST);
  check("author can retrieve their own anonymous post's author_id", anon?.author_id === ALICE);
  check("author gets viewer_can_manage on their anonymous post", anon?.viewer_can_manage === true);
}

// 4. get_post behaves the same on the share/preview path.
{
  const r = await asActor(pg, BOB, `select * from public.get_post($1)`, [ANON_POST]);
  check("get_post hides author from a reader", r.rows?.[0]?.author_id === null);
  const r2 = await asActor(pg, ALICE, `select * from public.get_post($1)`, [ANON_POST]);
  check("get_post shows author to the author", r2.rows?.[0]?.author_id === ALICE);
}

// 5. Search results must not leak authorship.
{
  const r = await asActor(pg, BOB, `select public.search_all('library', 'posts', 10, 0) as s`);
  const posts = r.rows?.[0]?.s?.posts ?? [];
  const hit = posts.find((p) => p.id === ANON_POST);
  check("search_all finds the confession", Boolean(hit));
  check("search_all carries no author fields for an anonymous post", hit && hit.author_username === null && hit.author_display_name === null);
}

// 6. Notifications must not name the anonymous author.
{
  await asActor(pg, "55555555-5555-4555-8555-555555555555", `select 1`); // noop
  await pg.exec(`
    insert into auth.users (id, email, email_confirmed_at) values
      ('55555555-5555-4555-8555-555555555555', 'carol@example.edu.pk', now());
  `);

  await asActor(
    pg,
    "__service__",
    `insert into public.notifications (recipient_id, actor_id, type, post_id)
     values ('55555555-5555-4555-8555-555555555555', '${ALICE}', 'mention_post', $1)`,
    [ANON_POST],
  );

  const r = await asActor(pg, "55555555-5555-4555-8555-555555555555", `select * from public.notification_feed(20,0)`);
  const n = r.rows?.[0];
  check("notification row exists for the recipient", Boolean(n));
  check("notification actor_id is null for an anonymous source", n?.actor_id === null, `got ${n?.actor_id}`);
  check("notification actor_username is null too", n?.actor_username === null);
  check("notification post excerpt is withheld", n?.post_excerpt === null);
}

// 7. Only an audited moderator function discloses identity.
{
  const asBob = await asActor(pg, BOB, `select * from public.deanonymise_post($1, 'test justification text')`, [ANON_POST]);
  check("non-moderator cannot call deanonymise_post", !asBob.ok && String(asBob.error?.message).includes("Moderator"));

  const noReason = await asActor(pg, MOD, `select * from public.deanonymise_post($1, '')`, [ANON_POST]);
  check("deanonymise_post requires a justification", !noReason.ok);

  const asMod = await asActor(pg, MOD, `select * from public.deanonymise_post($1, 'Harassment investigation #4417')`, [ANON_POST]);
  check("moderator can disclose with justification", asMod.ok && asMod.rows?.[0]?.author_id === ALICE);

  const audit = await asActor(pg, ADMIN, `select count(*)::int as c from public.audit_log where event = 'anonymous_identity_disclosed'`);
  check("disclosure is written to the audit log", (audit.rows?.[0]?.c ?? 0) >= 1, `count=${audit.rows?.[0]?.c}`);
}

console.log("\n── Profile, roles and authorisation ──────────────────────────");

// 8. Public profile counts must not let maths reveal authorship.
{
  const r = await asActor(pg, BOB, `select * from public.profile_public('alice')`);
  check("public_post_count excludes anonymous confessions", r.rows?.[0]?.public_post_count === 1, `got ${r.rows?.[0]?.public_post_count}`);
}

// 9. A user cannot promote themselves.
{
  const r = await asActor(pg, BOB, `update public.user_roles set role = 'admin' where user_id = '${BOB}'`);
  const stillUser = await asActor(pg, BOB, `select role from public.user_roles where user_id = '${BOB}'`);
  check(
    "self-promotion to admin is refused",
    !r.ok || (stillUser.rows?.[0]?.role ?? "user") !== "admin",
    `role is now ${stillUser.rows?.[0]?.role}`,
  );
}

// 10. platform_stats is admin-only.
{
  const asBob = await asActor(pg, BOB, `select public.platform_stats() as s`);
  check("non-admin cannot read platform_stats", !asBob.ok && String(asBob.error?.message).includes("Administrator"));
  const asAdmin = await asActor(pg, ADMIN, `select public.platform_stats() as s`);
  check("admin can read platform_stats", asAdmin.ok);
}

// 11. Other people's notifications and reports are unreadable.
{
  const r = await asActor(pg, BOB, `select count(*)::int as c from public.notifications`);
  check("a user sees none of another user's notifications", (r.rows?.[0]?.c ?? -1) === 0, `got ${r.rows?.[0]?.c}`);
}

// 12. Suspended users cannot publish.
{
  await pg.exec(`update public.profiles set is_suspended = true where id = '${BOB}'`);
  const asBob = await asActor(
    pg,
    BOB,
    `insert into public.posts (channel_id, university_id, author_id, body, is_anonymous)
     select c.id, c.university_id, '${BOB}', 'suspended user post', true from public.channels c limit 1`,
  );
  check("suspended user cannot publish", !asBob.ok);
  await pg.exec(`update public.profiles set is_suspended = false where id = '${BOB}'`);
}

// 13. Duplicate membership is impossible at the database layer.
{
  const first = await asActor(
    pg,
    BOB,
    `insert into public.channel_members (user_id, channel_id, university_id)
     select '${BOB}', c.id, c.university_id from public.channels c
     where c.slug = 'national-university-of-sciences-and-technology-islamabad-campus'
     on conflict do nothing`,
  );
  check("first join succeeds", first.ok);
  const second = await asActor(
    pg,
    BOB,
    `insert into public.channel_members (user_id, channel_id, university_id)
     select '${BOB}', c.id, c.university_id from public.channels c
     where c.slug = 'national-university-of-sciences-and-technology-islamabad-campus'`,
  );
  check("second join is rejected by the unique index", !second.ok && String(second.error?.code) === "23505");

  const count = await asActor(pg, BOB, `select count(*)::int as c from public.channel_members where user_id = '${BOB}'`);
  check("exactly one membership row exists", count.rows?.[0]?.c === 2, `got ${count.rows?.[0]?.c} (1 FAST + 1 NUST)`);
}

// 14. Duplicate likes are impossible and counts stay accurate.
{
  await asActor(pg, BOB, `insert into public.post_likes (post_id, user_id) values ($1, '${BOB}')`, [PUBLIC_POST]);
  const dup = await asActor(pg, BOB, `insert into public.post_likes (post_id, user_id) values ($1, '${BOB}')`, [PUBLIC_POST]);
  check("double like is rejected", !dup.ok && String(dup.error?.code) === "23505");

  const counts = await asActor(pg, BOB, `select like_count from public.posts where id = $1`, [PUBLIC_POST]);
  check("like_count reflects exactly one like", counts.rows?.[0]?.like_count === 1, `got ${counts.rows?.[0]?.like_count}`);

  await asActor(pg, BOB, `delete from public.post_likes where post_id = $1 and user_id = '${BOB}'`, [PUBLIC_POST]);
  const after = await asActor(pg, BOB, `select like_count from public.posts where id = $1`, [PUBLIC_POST]);
  check("unlike decrements the counter", after.rows?.[0]?.like_count === 0);
}

// 15. Posts from suspended authors disappear from the feed.
{
  await pg.exec(`update public.profiles set is_suspended = true where id = '${ALICE}'`);
  const r = await asActor(pg, BOB, `select id from public.feed_posts(null,'latest',null,null,0,50)`);
  const visible = r.rows?.some((row) => row.id === ANON_POST);
  check("suspended author's posts are hidden from the feed", !visible);
  await pg.exec(`update public.profiles set is_suspended = false where id = '${ALICE}'`);
}

// 16. Blocked users cannot see each other.
{
  await asActor(pg, BOB, `insert into public.blocked_users (blocker_id, blocked_user_id) values ('${BOB}', '${ALICE}')`);
  const r = await asActor(pg, BOB, `select id from public.feed_posts(null,'latest',null,null,0,50)`);
  check("blocking hides the other user's posts", !r.rows?.some((row) => row.id === PUBLIC_POST));
  await asActor(pg, BOB, `delete from public.blocked_users where blocker_id = '${BOB}'`);
}

// 17. Anonymous read access is limited to published, non-deleted content.
{
  const r = await asActor(pg, null, `select count(*)::int as c from public.feed_posts(null,'latest',null,null,0,50)`);
  check("signed-out visitor can read the public feed", r.ok && (r.rows?.[0]?.c ?? 0) >= 1);
  const t = await asActor(pg, null, `select author_id from public.posts limit 1`);
  check("signed-out visitor cannot select posts.author_id", !t.ok);
}

// 18. Nothing in the app's read API returns a decrypted author for anon posts.
{
  const r = await asActor(pg, BOB, `select * from public.weekly_highlights(20)`);
  const anyLeak = (r.rows ?? []).some((row) => row.is_anonymous && row.author_id !== null);
  check("weekly_highlights never leaks an anonymous author", !anyLeak);
}

// -----------------------------------------------------------------------------
// University & Channel Routing
// -----------------------------------------------------------------------------
console.log("\n── University and channel routing ────────────────────────────");

// 19. university_cards finds university by exact slug and abbreviation
{
  const rSlug = await asActor(pg, null, `select * from public.university_cards(p_query => 'bahauddin-zakariya-university')`);
  check("university_cards resolves university by hyphenated slug", rSlug.ok && rSlug.rows.length >= 1 && rSlug.rows[0].slug === "bahauddin-zakariya-university");

  const rAbbr = await asActor(pg, null, `select * from public.university_cards(p_query => 'nust')`);
  check("university_cards resolves university by abbreviation", rAbbr.ok && rAbbr.rows.length >= 1 && rAbbr.rows[0].abbreviation === "NUST");
}

// 20. university_cards maps campuses to valid channel IDs and slugs
{
  const r = await asActor(pg, null, `select * from public.university_cards(p_query => 'fast-national-university-of-computer-and-emerging-sciences')`);
  const campuses = r.rows?.[0]?.campuses ?? [];
  const allHaveChannel = campuses.length > 0 && campuses.every((c) => Boolean(c.id && c.slug && c.channel_slug));
  check("university_cards returns campuses mapped with valid channel IDs and slugs", allHaveChannel);
}

// 21. channel_overview resolves by channel slug, campus slug, and university slug
{
  const rChan = await asActor(pg, null, `select * from public.channel_overview('fast-national-university-of-computer-and-emerging-sciences-islamabad-campus')`);
  check("channel_overview resolves by exact channel slug", rChan.ok && rChan.rows[0]?.channel_overview?.name?.includes("Islamabad"));

  const rCamp = await asActor(pg, null, `select * from public.channel_overview('abbottabad-university-of-science-and-technology-main-campus')`);
  check("channel_overview resolves campus slug when different from channel slug", rCamp.ok && Boolean(rCamp.rows[0]?.channel_overview?.id));

  const rUni = await asActor(pg, null, `select * from public.channel_overview('bahauddin-zakariya-university')`);
  check("channel_overview resolves university slug to its main community", rUni.ok && Boolean(rUni.rows[0]?.channel_overview?.id));

  const rAcronym = await asActor(pg, null, `select * from public.channel_overview('lums')`);
  check("channel_overview resolves university acronym", rAcronym.ok && Boolean(rAcronym.rows[0]?.channel_overview?.id));
}

// 22. All universities in the directory resolve without 404
{
  const allUnis = await pg.query("select slug from public.universities where is_active and status = 'active'");
  let unresolved = 0;
  for (const u of allUnis.rows) {
    const res = await pg.query("select * from public.university_cards(p_query => $1)", [u.slug]);
    if (!res.rows?.[0]) unresolved++;
  }
  check("all universities in directory resolve successfully", unresolved === 0, `${unresolved} unresolved`);
}

console.log("\n── Ownership checks used by edit/delete ──────────────────────");

// The app must never filter on author_id (the revoked column) — Postgres
// rejects the whole statement. Ownership is read via get_post instead and the
// write itself is scoped by RLS alone.
{
  const rFilter = await asActor(pg, ALICE, `update public.posts set body = body where id = $1 and author_id = $2 returning id`, [ANON_POST, ALICE]);
  check("filtering posts on author_id is rejected even for the owner", !rFilter.ok);

  const rOwn = await asActor(pg, ALICE, `select author_id from public.get_post($1)`, [ANON_POST]);
  check("get_post returns author_id to the owner of an anonymous post", rOwn.rows?.[0]?.author_id === ALICE);

  const rOther = await asActor(pg, BOB, `select author_id from public.get_post($1)`, [ANON_POST]);
  check("get_post hides author_id of an anonymous post from others", rOther.ok && rOther.rows?.[0]?.author_id === null);

  const rEdit = await asActor(pg, ALICE, `update public.posts set body = 'Edited: the library AC is still broken.', edited_at = now() where id = $1 returning id`, [ANON_POST]);
  check("owner can edit their post by id (RLS scopes the write)", rEdit.ok && rEdit.rows.length === 1);

  const rHijack = await asActor(pg, BOB, `update public.posts set body = 'hijacked' where id = $1 returning id`, [ANON_POST]);
  check("non-owner edit by id touches no rows", rHijack.ok && rHijack.rows.length === 0);
}

console.log("\n── Polls and mentions (migration 0007) ───────────────────────");
{
  const rPoll = await asActor(pg, ALICE, `insert into public.polls (post_id, question) values ($1, 'Which slot works best?') returning id`, [PUBLIC_POST]);
  check("author can attach a poll to their own post", rPoll.ok && rPoll.rows.length === 1, rPoll.error?.message);

  if (rPoll.ok) {
    const pollId = rPoll.rows[0].id;
    const rOpt = await asActor(pg, ALICE, `insert into public.poll_options (poll_id, label, position) values ($1, 'Morning', 0), ($1, 'Evening', 1)`, [pollId]);
    check("author can add poll options", rOpt.ok, rOpt.error?.message);
    const rOptBob = await asActor(pg, BOB, `insert into public.poll_options (poll_id, label, position) values ($1, 'Injected', 2)`, [pollId]);
    check("non-author cannot add options to someone else's poll", !rOptBob.ok);
  }

  const rPollBob = await asActor(pg, BOB, `insert into public.polls (post_id, question) values ($1, 'Hijacked poll?')`, [ANON_POST]);
  check("non-author cannot attach a poll to someone else's post", !rPollBob.ok);

  const rMention = await asActor(pg, ALICE, `insert into public.mentions (source_type, source_id, mentioned_user_id) values ('post', $1, $2)`, [PUBLIC_POST, BOB]);
  check("author can record a mention on their own post", rMention.ok, rMention.error?.message);

  const rNotif = await asActor(pg, BOB, `select type from public.notifications where recipient_id = $1 and type = 'mention_post'`, [BOB]);
  check("mention raises a notification for the mentioned user", rNotif.ok && rNotif.rows.length > 0);

  const rMentionBob = await asActor(pg, BOB, `insert into public.mentions (source_type, source_id, mentioned_user_id) values ('post', $1, $2)`, [ANON_POST, MOD]);
  check("non-author cannot forge a mention on someone else's post", !rMentionBob.ok);

  const rProbe = await asActor(pg, BOB, `select public.is_post_author($1) as mine`, [ANON_POST]);
  check("is_post_author reveals nothing about other authors", rProbe.ok && rProbe.rows[0]?.mine === false);

  // Poll voting (migration 0008).
  if (rPoll.ok) {
    const pollId = rPoll.rows[0].id;
    const opts = await pg.query(`select id from public.poll_options where poll_id = $1 order by position`, [pollId]);
    const [optA, optB] = opts.rows.map((r) => r.id);

    const rVote = await asActor(pg, BOB, `insert into public.poll_votes (poll_id, option_id, user_id) values ($1, $2, $3) returning id`, [pollId, optA, BOB]);
    check("a student can vote in a poll", rVote.ok && rVote.rows.length === 1, rVote.error?.message);

    const rTwice = await asActor(pg, BOB, `insert into public.poll_votes (poll_id, option_id, user_id) values ($1, $2, $3)`, [pollId, optB, BOB]);
    check("a single-choice poll rejects a second vote", !rTwice.ok);

    const rForged = await asActor(pg, MOD, `insert into public.poll_votes (poll_id, option_id, user_id) values ($1, $2, $3)`, [pollId, optA, BOB]);
    check("cannot vote on behalf of another user", !rForged.ok);

    const other = await pg.query(`select o.id from public.poll_options o where o.poll_id <> $1 limit 1`, [pollId]);
    if (other.rows[0]) {
      const rMismatch = await asActor(pg, MOD, `insert into public.poll_votes (poll_id, option_id, user_id) values ($1, $2, $3)`, [pollId, other.rows[0].id, MOD]);
      check("cannot vote with an option from a different poll", !rMismatch.ok);
    }

    const rCount = await pg.query(`select vote_count from public.poll_options where id = $1`, [optA]);
    check("vote counter increments", rCount.rows[0]?.vote_count === 1, `got ${rCount.rows[0]?.vote_count}`);
  }
}

console.log("\n── Follows (migration 0009) ──────────────────────────────────");
{
  const feedIds = async (actor) => {
    const r = await asActor(pg, actor, `select id from public.feed_posts(p_following_only => true, p_limit => 50)`);
    return new Set((r.rows ?? []).map((row) => row.id));
  };
  const before = await feedIds(ADMIN);

  const rFollow = await asActor(pg, ADMIN, `insert into public.follows (follower_id, followee_id) values ($1, $2)`, [ADMIN, ALICE]);
  check("a student can follow another student", rFollow.ok, rFollow.error?.message);

  const rSelf = await asActor(pg, BOB, `insert into public.follows (follower_id, followee_id) values ($1, $1)`, [BOB]);
  check("cannot follow yourself", !rSelf.ok);

  const rForged = await asActor(pg, BOB, `insert into public.follows (follower_id, followee_id) values ($1, $2)`, [MOD, ALICE]);
  check("cannot follow on behalf of another user", !rForged.ok);

  const after = await feedIds(ADMIN);
  check("following feed includes the followed person's public post", after.has(PUBLIC_POST));
  check(
    "following someone never adds their anonymous post to the feed",
    before.has(ANON_POST) === after.has(ANON_POST),
    `before=${before.has(ANON_POST)} after=${after.has(ANON_POST)}`,
  );

  const rNotif = await asActor(pg, ALICE, `select actor_id from public.notifications where recipient_id = $1 and type = 'follow'`, [ALICE]);
  check("the followed person is notified", rNotif.ok && rNotif.rows.some((row) => row.actor_id === ADMIN));

  const rProfile = await asActor(pg, ADMIN, `select follower_count, viewer_is_following from public.follow_stats(array[$1]::uuid[])`, [ALICE]);
  check("profile shows the follower count and that the viewer follows", rProfile.ok && rProfile.rows[0]?.follower_count === 1 && rProfile.rows[0]?.viewer_is_following === true, JSON.stringify(rProfile.rows?.[0] ?? rProfile.error?.message));

  const rList = await asActor(pg, BOB, `select id from public.follow_list((select username from public.profiles where id = $1), 'followers')`, [ALICE]);
  check("followers list is readable by other students", rList.ok && rList.rows.some((row) => row.id === ADMIN), rList.error?.message);

  const rSpy = await asActor(pg, BOB, `select * from public.follows`);
  check("the follows table only exposes rows you are part of", rSpy.ok && rSpy.rows.length === 0);

  const rDeleteOther = await asActor(pg, BOB, `delete from public.follows where follower_id = $1 and followee_id = $2 returning follower_id`, [ADMIN, ALICE]);
  check("cannot remove someone else's follow", rDeleteOther.ok && rDeleteOther.rows.length === 0);

  // Removing a follower, and the "new followers" setting (migration 0010).
  await asActor(pg, MOD, `insert into public.follows (follower_id, followee_id) values ($1, $2)`, [MOD, ALICE]);
  const rRemove = await asActor(pg, ALICE, `delete from public.follows where follower_id = $1 and followee_id = $2 returning follower_id`, [MOD, ALICE]);
  check("you can remove one of your own followers", rRemove.ok && rRemove.rows.length === 1, rRemove.error?.message);

  const rPref = await asActor(pg, BOB, `update public.notification_preferences set follows = false where user_id = $1 returning user_id`, [BOB]);
  await asActor(pg, MOD, `insert into public.follows (follower_id, followee_id) values ($1, $2)`, [MOD, BOB]);
  const rQuiet = await pg.query(`select 1 from public.notifications where recipient_id = $1 and type = 'follow'`, [BOB]);
  check("turning off new-follower notifications stops them", rPref.ok && rPref.rows.length === 1 && rQuiet.rows.length === 0, rPref.error?.message);

  await asActor(pg, ALICE, `update public.profiles set profile_visibility = 'private' where id = $1`, [ALICE]);
  const rPrivate = await asActor(pg, BOB, `select id from public.follow_list((select username from public.profiles where id = $1), 'followers')`, [ALICE]);
  check("a private profile's followers list is hidden from others", rPrivate.ok && rPrivate.rows.length === 0);
  await asActor(pg, ALICE, `update public.profiles set profile_visibility = 'public' where id = $1`, [ALICE]);

  const rBlock = await asActor(pg, ALICE, `insert into public.blocked_users (blocker_id, blocked_user_id) values ($1, $2)`, [ALICE, ADMIN]);
  const left = await pg.query(`select 1 from public.follows where follower_id = $1 and followee_id = $2`, [ADMIN, ALICE]);
  check("blocking someone removes their follow", rBlock.ok && left.rows.length === 0, rBlock.error?.message);

  const rBlockedFollow = await asActor(pg, ADMIN, `insert into public.follows (follower_id, followee_id) values ($1, $2)`, [ADMIN, ALICE]);
  check("a blocked user cannot follow again", !rBlockedFollow.ok);
}

console.log("\n── Direct messages (migration 0011) ──────────────────────────");
{
  await pg.query(`update public.profiles set onboarding_completed = true where id = any($1::uuid[])`, [[ALICE, BOB, MOD, ADMIN]]);
  const uname = async (id) => (await pg.query(`select username from public.profiles where id = $1`, [id])).rows[0].username;
  const [aliceName, bobName] = [await uname(ALICE), await uname(BOB)];

  const rSend = await asActor(pg, BOB, `select id from public.dm_send($1, $2)`, [ALICE, "  Hey Alice, got the notes?  "]);
  check("a student can message another student", rSend.ok && rSend.rows.length === 1, rSend.error?.message);
  const messageId = rSend.rows?.[0]?.id;

  const rInbox = await asActor(pg, ALICE, `select peer_id, last_body, unread_count, last_from_viewer from public.dm_inbox()`);
  check(
    "the recipient sees it in their inbox as unread, trimmed",
    rInbox.ok && rInbox.rows.length === 1 && rInbox.rows[0].peer_id === BOB && rInbox.rows[0].unread_count === 1 && rInbox.rows[0].last_body === "Hey Alice, got the notes?" && rInbox.rows[0].last_from_viewer === false,
    JSON.stringify(rInbox.rows ?? rInbox.error?.message),
  );

  const rBadge = await asActor(pg, ALICE, `select public.dm_unread_count() as n`);
  const rBadgeSender = await asActor(pg, BOB, `select public.dm_unread_count() as n`);
  check("unread badge counts for the recipient only", rBadge.rows?.[0]?.n === 1 && rBadgeSender.rows?.[0]?.n === 0);

  const rThread = await asActor(pg, ALICE, `select body, from_viewer from public.dm_thread($1)`, [bobName]);
  check("both participants can read the thread", rThread.ok && rThread.rows.length === 1 && rThread.rows[0].from_viewer === false);

  const rSpyThread = await asActor(pg, MOD, `select * from public.dm_thread($1)`, [aliceName]);
  const rSpyInbox = await asActor(pg, MOD, `select * from public.dm_inbox()`);
  check("a third person (even a moderator) sees nothing of it", rSpyThread.ok && rSpyThread.rows.length === 0 && rSpyInbox.ok && rSpyInbox.rows.length === 0);

  const rTableMsg = await asActor(pg, ALICE, `select * from public.dm_messages`);
  const rTableConv = await asActor(pg, ALICE, `select * from public.dm_conversations`);
  check("the message tables cannot be read directly, even by a participant", !rTableMsg.ok && !rTableConv.ok);

  const rForge = await asActor(pg, MOD, `insert into public.dm_messages (conversation_id, sender_id, body) select id, $1, 'forged' from public.dm_conversations`, [BOB]);
  check("messages cannot be inserted directly or forged", !rForge.ok);

  const rAnon = await asActor(pg, null, `select * from public.dm_inbox()`);
  check("signed-out visitors cannot call the inbox", !rAnon.ok);

  const rInternal = await asActor(pg, MOD, `select public.dm_can_message($1, $2)`, [BOB, ALICE]);
  check("the internal permission check is not callable by clients", !rInternal.ok);

  const rSelf = await asActor(pg, BOB, `select id from public.dm_send($1, 'hi me')`, [BOB]);
  const rEmpty = await asActor(pg, BOB, `select id from public.dm_send($1, '   ')`, [ALICE]);
  const rLong = await asActor(pg, BOB, `select id from public.dm_send($1, $2)`, [ALICE, "x".repeat(2001)]);
  check("cannot message yourself, send nothing, or exceed the limit", !rSelf.ok && !rEmpty.ok && !rLong.ok);

  await asActor(pg, ALICE, `select public.dm_mark_read($1)`, [bobName]);
  const rRead = await asActor(pg, ALICE, `select public.dm_unread_count() as n`);
  const rSeen = await asActor(pg, BOB, `select peer_read_at from public.dm_peer($1)`, [aliceName]);
  check("opening the thread clears unread and shows the sender it was seen", rRead.rows?.[0]?.n === 0 && rSeen.rows?.[0]?.peer_read_at != null);

  const rDelOther = await asActor(pg, ALICE, `select public.dm_delete_message($1) as done`, [messageId]);
  check("cannot delete the other person's message", rDelOther.ok && rDelOther.rows[0].done === false);
  const rDel = await asActor(pg, BOB, `select public.dm_delete_message($1) as done`, [messageId]);
  const rAfterDel = await asActor(pg, ALICE, `select body, is_deleted from public.dm_thread($1)`, [bobName]);
  check("deleting your own message removes its text for both sides", rDel.rows?.[0]?.done === true && rAfterDel.rows?.[0]?.body === null && rAfterDel.rows?.[0]?.is_deleted === true);

  // "Who can message you"
  const rPolicy = await asActor(pg, MOD, `update public.profiles set dm_policy = 'nobody' where id = $1 returning id`, [MOD]);
  const rRefused = await asActor(pg, BOB, `select id from public.dm_send($1, 'hello?')`, [MOD]);
  check("'No one' refuses new conversations", rPolicy.ok && rPolicy.rows.length === 1 && !rRefused.ok, rPolicy.error?.message);

  const rFirst = await asActor(pg, MOD, `select id from public.dm_send($1, 'I will write first')`, [BOB]);
  const rReply = await asActor(pg, BOB, `select id from public.dm_send($1, 'and I can reply')`, [MOD]);
  check("…but they can write first, and then be answered", rFirst.ok && rReply.ok, rFirst.error?.message ?? rReply.error?.message);

  // MOD follows BOB (from the follows section) but not ALICE.
  await asActor(pg, MOD, `update public.profiles set dm_policy = 'following' where id = $1`, [MOD]);
  const rNotFollowed = await asActor(pg, ALICE, `select id from public.dm_send($1, 'hi')`, [MOD]);
  const rPeer = await asActor(pg, ALICE, `select can_message from public.dm_peer($1)`, [await uname(MOD)]);
  check("'People I follow' refuses someone they do not follow", !rNotFollowed.ok && rPeer.rows?.[0]?.can_message === false);

  const rOtherPolicy = await asActor(pg, BOB, `update public.profiles set dm_policy = 'nobody' where id = $1 returning id`, [ALICE]);
  check("cannot change someone else's messaging setting", rOtherPolicy.ok && rOtherPolicy.rows.length === 0);

  // Blocks. ALICE blocked ADMIN in the follows section.
  const rBlockedSend = await asActor(pg, ADMIN, `select id from public.dm_send($1, 'let me in')`, [ALICE]);
  const rBlockedPeer = await asActor(pg, ADMIN, `select * from public.dm_peer($1)`, [aliceName]);
  check("a blocked person cannot message or open a thread", !rBlockedSend.ok && rBlockedPeer.ok && rBlockedPeer.rows.length === 0);

  await asActor(pg, BOB, `select id from public.dm_send($1, 'one more')`, [ALICE]);
  await asActor(pg, ALICE, `insert into public.blocked_users (blocker_id, blocked_user_id) values ($1, $2)`, [ALICE, BOB]);
  const rHidden = await asActor(pg, BOB, `select * from public.dm_inbox() where peer_id = $1`, [ALICE]);
  const rHiddenThread = await asActor(pg, BOB, `select * from public.dm_thread($1)`, [aliceName]);
  const rHiddenBadge = await asActor(pg, ALICE, `select public.dm_unread_count() as n`);
  check("blocking hides the conversation and its unread badge", rHidden.rows?.length === 0 && rHiddenThread.rows?.length === 0 && rHiddenBadge.rows?.[0]?.n === 0);

  await pg.query(`update public.profiles set is_suspended = true where id = $1`, [BOB]);
  const rSuspended = await asActor(pg, BOB, `select id from public.dm_send($1, 'still here')`, [MOD]);
  check("a suspended account cannot send messages", !rSuspended.ok);
  await pg.query(`update public.profiles set is_suspended = false where id = $1`, [BOB]);
}

console.log(`\n${passed} passed, ${failed} failed\n`);
await pg.close();
process.exit(failed === 0 ? 0 : 1);
