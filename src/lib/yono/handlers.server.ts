import { getSql, type Sql } from "@/lib/db";
import { getRequest } from "@tanstack/react-start/server";
import { auth } from "@/lib/auth/server";
import { accountHmac, decryptAccount, encryptAccount, vaultKey } from "./crypto.server";
import {
  bankFromIfsc,
  isValidIfsc,
  likePattern,
  normalizeMobile,
} from "./format";
import type {
  Action,
  AppTile,
  BankCard,
  Me,
  Mine,
  PersonStatus,
  Role,
  Snippet,
  Stat,
  UsageStatus,
  UsageTile,
} from "./types";

type PRow = {
  id: string;
  auth_user_id: string | null;
  login_id: string | null;
  full_name: string;
  mobile: string;
  age: number | string | null;
  is_adult: unknown;
  status: string;
  role: string;
  notes: string | null;
  consent_at: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
};

type Actor = Me & { userId: string };

const USAGE: UsageStatus[] = ["not_used", "used"];

function fail(error: string, duplicateParticipantId?: string) {
  return duplicateParticipantId
    ? { ok: false as const, error, duplicateParticipantId }
    : { ok: false as const, error };
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function flag(v: unknown): boolean {
  return v === true || v === 1 || v === "t" || v === "true";
}

function iso(v: string | Date | null | undefined): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function safeDetail(s: string): string {
  return s.replace(/\d{6,}/g, "••••").slice(0, 280);
}

function toMe(row: PRow): Me {
  const status: PersonStatus = row.status === "inactive" ? "inactive" : "active";
  const role: Role = row.role === "admin" ? "admin" : "member";
  return {
    id: row.id,
    fullName: row.full_name ?? "",
    mobile: row.mobile ?? "",
    age: row.age === null || row.age === undefined || row.age === "" ? null : num(row.age),
    isAdult: flag(row.is_adult),
    status,
    role,
    notes: row.notes ?? "",
    consentAt: iso(row.consent_at),
    createdAt: iso(row.created_at) ?? "",
    updatedAt: iso(row.updated_at) ?? "",
    hasLogin: Boolean(row.auth_user_id),
    loginId: row.login_id ?? null,
  };
}

async function writeAudit(
  sql: Sql,
  userId: string,
  action: string,
  entity: string,
  entityId: string | null,
  detail: string,
) {
  await sql`insert into audit_logs (id, actor_user_id, action, entity, entity_id, detail)
    values (${crypto.randomUUID()}, ${userId}, ${action}, ${entity}, ${entityId}, ${safeDetail(detail)})`;
}

async function ensureActor(sql: Sql, userId: string, deviceId: string | null): Promise<Actor> {
  const authRows = await sql<{ name: string; email: string; role: string | null }>`
    select name, email, role from "user" where id = ${userId} limit 1`;
  const authUser = authRows[0];
  if (!authUser) throw new Error("Your login could not be verified.");
  const adminEmails = new Set(
    (process.env.YONO_ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
  const isBootstrapAdmin = adminEmails.has(authUser.email.trim().toLowerCase());

  let rows = await sql<PRow>`select * from participants where auth_user_id = ${userId} limit 1`;
  if (!rows[0]) {
    if (!isBootstrapAdmin) {
      throw new Error("This login has not been created by an Admin. Ask your Admin to create your User ID.");
    }
    const id = crypto.randomUUID();
    const fullName = (authUser.name ?? "Administrator").slice(0, 80);
    await sql`update "user" set role = 'admin' where id = ${userId}`;
    await sql`insert into participants (id, auth_user_id, full_name, role, status)
      values (${id}, ${userId}, ${fullName}, 'admin', 'active')`;
    await writeAudit(sql, userId, "person.create", "participant", id, "Allowlisted administrator bootstrap");
    rows = await sql<PRow>`select * from participants where id = ${id}`;
  } else if (isBootstrapAdmin) {
    await sql`update "user" set role = 'admin' where id = ${userId}`;
    await sql`update participants set role = 'admin', updated_at = now() where auth_user_id = ${userId}`;
    rows = await sql<PRow>`select * from participants where auth_user_id = ${userId} limit 1`;
  }

  const row = rows[0];
  if (!row) throw new Error("Could not open your profile.");
  await sql`update "user" set role = ${row.role === "admin" ? "admin" : "user"} where id = ${userId}`;
  if (row.status === "inactive" && row.role !== "admin") {
    throw new Error("Your account is inactive. Contact the Admin.");
  }
  if (deviceId) {
    const id = deviceId.slice(0, 80);
    if (/^[a-zA-Z0-9-]{8,80}$/.test(id)) {
      await sql`insert into devices (id, user_id, last_seen) values (${id}, ${userId}, now())
        on conflict (id) do update set user_id = excluded.user_id, last_seen = now()`;
    }
  }
  return { ...toMe(row), userId };
}

async function createManagedUser(sql: Sql, actor: Actor, action: Extract<Action, { type: "createManagedUser" }>) {
  assertAdmin(actor);
  const loginId = action.loginId.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(loginId)) {
    return fail("User ID must be 3–32 characters: letters, numbers, dot, underscore or hyphen.");
  }
  const fullName = action.fullName.trim().slice(0, 80);
  if (fullName.length < 2) return fail("Enter the user's full name.");
  const mobile = normalizeMobile(action.mobile);
  if (!mobile) return fail("Enter a valid 10-digit contact mobile number.");
  if (action.password.length < 8 || action.password.length > 128) {
    return fail("Password must be 8–128 characters.");
  }
  if (!action.isAdult || !action.consent) {
    return fail("Confirm the user is 18+ and has consented to this record being stored.");
  }
  const existing = await sql<{ id: string }>`select id from participants where login_id = ${loginId} limit 1`;
  if (existing[0]) return fail("That User ID is already taken.");

  const email = `${loginId}@users.yonomgr.invalid`;
  const request = getRequest();
  if (!request) return fail("Could not verify the administrator request. Please retry.");
  const created = await auth.api.createUser({
    body: { email, password: action.password, name: fullName, role: "user" },
    headers: request.headers,
  });
  const createdRecord = created as unknown as { id?: string; user?: { id?: string } };
  const authUserId = createdRecord.user?.id ?? createdRecord.id;
  if (!authUserId) throw new Error("Authentication account was created without a user ID.");

  const id = crypto.randomUUID();
  try {
    await sql`insert into participants
      (id, auth_user_id, login_id, full_name, mobile, is_adult, status, role, consent_at)
      values (${id}, ${authUserId}, ${loginId}, ${fullName}, ${mobile}, true, 'active', 'member', now())`;
  } catch (error) {
    try {
      await auth.api.removeUser({ body: { userId: authUserId }, headers: request.headers });
    } catch { /* the original insert error is more useful */ }
    throw error;
  }
  await sql`update "user" set role = 'user' where id = ${authUserId}`;
  await writeAudit(sql, actor.userId, "user.provision", "participant", id, `Created login ${loginId}`);
  return { ok: true as const, id, loginId };
}

async function mustSee(sql: Sql, actor: Actor, participantId: string): Promise<PRow> {
  const rows = await sql<PRow>`select * from participants where id = ${participantId} limit 1`;
  const row = rows[0];
  if (!row) throw new Error("Person not found.");
  if (actor.role !== "admin" && row.auth_user_id !== actor.userId) {
    throw new Error("You cannot open someone else's record.");
  }
  return row;
}

function assertAdmin(actor: Actor) {
  if (actor.role !== "admin") throw new Error("Only the manager can do that.");
}

async function mineFor(sql: Sql, participantId: string): Promise<Mine> {
  const rows = await sql<{
    used: unknown;
    banks: unknown;
    unread: unknown;
    total: unknown;
  }>`select
      (select count(*) from app_usage where participant_id = ${participantId} and status = 'used') as used,
      (select count(*) from bank_accounts where participant_id = ${participantId}) as banks,
      (select count(*) from notification_receipts where participant_id = ${participantId} and read_at is null) as unread,
      (select count(*) from yono_apps) as total`;
  const row = rows[0];
  const used = num(row?.used);
  const total = num(row?.total);
  return {
    used,
    notUsed: Math.max(0, total - used),
    total,
    banks: num(row?.banks),
    unread: num(row?.unread),
  };
}

async function adminStats(sql: Sql): Promise<Stat[]> {
  const rows = await sql<{
    users: unknown;
    active: unknown;
    devices: unknown;
    banks: unknown;
    used: unknown;
  }>`select
      (select count(*) from participants) as users,
      (select count(*) from participants where status = 'active') as active,
      (select count(*) from devices where last_seen > now() - interval '30 days') as devices,
      (select count(*) from bank_accounts) as banks,
      (select count(*) from bank_app_usage where status = 'used') as used`;
  const row = rows[0];
  return [
    { label: "People", value: num(row?.users) },
    { label: "Active", value: num(row?.active) },
    { label: "Devices", value: num(row?.devices) },
    { label: "Accounts", value: num(row?.banks) },
    { label: "App uses", value: num(row?.used) },
  ];
}

function needsSetup(me: Me): boolean {
  return !me.consentAt || !me.fullName.trim() || !me.mobile.trim();
}

async function savePerson(sql: Sql, actor: Actor, action: Extract<Action, { type: "savePerson" }>) {
  assertAdmin(actor);
  const fullName = action.fullName.trim().slice(0, 80);
  if (fullName.length < 2) return fail("Enter the full name.");
  const mobile = normalizeMobile(action.mobile);
  if (!mobile) return fail("Enter a valid 10-digit mobile number.");
  let age: number | null = null;
  if (action.age !== null && action.age !== undefined && String(action.age) !== "") {
    age = num(action.age);
    if (!Number.isInteger(age) || age < 1 || age > 120) return fail("Age should be between 1 and 120.");
  }
  if (action.isAdult && age !== null && age < 18) return fail("Under 18 cannot be marked 18+.");
  const isAdult = Boolean(action.isAdult) && (age === null || age >= 18);
  if (!action.consent) return fail("Consent is required before a record is saved.");
  const notes = (action.notes ?? "").trim().slice(0, 500);
  const requested: PersonStatus = action.status === "inactive" ? "inactive" : "active";

  if (!action.id) {
    assertAdmin(actor);
    const id = crypto.randomUUID();
    await sql`insert into participants
      (id, auth_user_id, full_name, mobile, age, is_adult, status, role, notes, consent_at)
      values (${id}, ${null}, ${fullName}, ${mobile}, ${age}, ${isAdult}, ${requested}, 'member', ${notes}, now())`;
    await writeAudit(sql, actor.userId, "person.create", "participant", id, `Added ${fullName}`);
    const dup = await sql<{ full_name: string }>`select full_name from participants where mobile = ${mobile} and id <> ${id} limit 1`;
    return {
      ok: true as const,
      id,
      warning: dup[0] ? `This mobile is also on ${dup[0].full_name}.` : undefined,
    };
  }

  const row = await mustSee(sql, actor, action.id);
  const status = actor.role === "admin" ? requested : row.status === "inactive" ? "inactive" : "active";
  await sql`update participants set
      full_name = ${fullName},
      mobile = ${mobile},
      age = ${age},
      is_adult = ${isAdult},
      status = ${status},
      notes = ${notes},
      consent_at = coalesce(consent_at, now()),
      updated_at = now()
    where id = ${row.id}`;
  await writeAudit(sql, actor.userId, "person.update", "participant", row.id, `Updated ${fullName}`);
  const dup = await sql<{ full_name: string }>`select full_name from participants where mobile = ${mobile} and id <> ${row.id} limit 1`;
  return {
    ok: true as const,
    id: row.id,
    warning:
      actor.role === "admin" && dup[0] ? `This mobile is also on ${dup[0].full_name}.` : undefined,
  };
}

async function erasePerson(sql: Sql, actor: Actor, id: string) {
  assertAdmin(actor);
  const row = await mustSee(sql, actor, id);
  if (row.role === "admin") {
    const admins = await sql<{ n: unknown }>`select count(*)::int as n from participants where role = 'admin'`;
    if (num(admins[0]?.n) <= 1 && row.auth_user_id === actor.userId) {
      await sql`delete from bank_accounts where participant_id = ${row.id}`;
      await sql`delete from app_usage where participant_id = ${row.id}`;
      await sql`update participants set full_name = '', mobile = '', age = null, is_adult = false, notes = '', consent_at = null, updated_at = now() where id = ${row.id}`;
      await writeAudit(sql, actor.userId, "person.erase", "participant", row.id, "Manager cleared their own profile");
      return { ok: true as const, removed: false };
    }
  }
  if (!row.auth_user_id && actor.role === "admin") {
    await sql`delete from participants where id = ${row.id}`;
    await writeAudit(sql, actor.userId, "person.delete", "participant", row.id, `Removed ${row.full_name || "a person"}`);
    return { ok: true as const, removed: true };
  }
  await sql`delete from bank_accounts where participant_id = ${row.id}`;
  await sql`delete from app_usage where participant_id = ${row.id}`;
  await sql`delete from notification_receipts where participant_id = ${row.id}`;
  if (row.auth_user_id) await sql`delete from devices where user_id = ${row.auth_user_id}`;
  await sql`update participants set
      full_name = '', mobile = '', age = null, is_adult = false, notes = '', consent_at = null,
      status = 'inactive', updated_at = now()
    where id = ${row.id}`;
  await writeAudit(sql, actor.userId, "person.erase", "participant", row.id, "Personal data erased");
  return { ok: true as const, removed: false };
}

async function search(sql: Sql, actor: Actor, action: Extract<Action, { type: "search" }>) {
  assertAdmin(actor);
  const q = action.q.trim().slice(0, 80);
  const qLike = likePattern(q);
  const digits = q.replace(/\D/g, "");
  const key = digits.length >= 9 && digits.length <= 18 ? await vaultKey(sql) : null;
  const hmac = key ? accountHmac(digits, key) : "";
  const last4q =
    digits.length === 4 || (digits.length >= 9 && digits.length <= 18) ? digits.slice(-4) : "----";
  const bank = action.bank.trim().slice(0, 60);
  const bankLike = likePattern(bank);
  const status = action.status === "active" || action.status === "inactive" ? action.status : "";
  const usage = USAGE.includes(action.usage as UsageStatus) ? action.usage : "";
  const appId = action.appId.slice(0, 40);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(action.from) ? action.from : "";
  const to = /^\d{4}-\d{2}-\d{2}$/.test(action.to) ? action.to : "";
  const fromDate = from || null;
  const toDate = to || null;
  const admin = actor.role === "admin";

  const people = await sql<{
    id: string;
    full_name: string;
    mobile: string;
    status: string;
    is_adult: unknown;
    updated_at: string | Date;
    used_count: unknown;
    bank_count: unknown;
    bank_details: { id: string; last4: string; ifsc: string; bankName: string; holderName: string; status: string }[] | null;
  }>`select p.id, p.full_name, p.mobile, p.status, p.is_adult, p.updated_at,
      (select count(*) from bank_app_usage bu join bank_accounts b on b.id = bu.bank_id where b.participant_id = p.id and bu.status = 'used') as used_count,
      (select count(*) from bank_accounts b where b.participant_id = p.id) as bank_count,
      (select coalesce(json_agg(json_build_object(
        'id', b.id, 'last4', b.last4, 'ifsc', b.ifsc, 'bankName', b.bank_name,
        'holderName', b.holder_name, 'status', b.status
      ) order by b.updated_at desc), '[]'::json) from bank_accounts b where b.participant_id = p.id) as bank_details
    from participants p
    where (${admin} or p.auth_user_id = ${actor.userId})
      and (${status} = '' or p.status = ${status})
      and ((${fromDate})::date is null or p.created_at >= (${fromDate})::date)
      and ((${toDate})::date is null or p.created_at < ((${toDate})::date + interval '1 day'))
      and (${bank} = '' or exists (
        select 1 from bank_accounts b
        where b.participant_id = p.id and b.bank_name ilike ${bankLike} escape '\\'
      ))
      and (${usage} = '' or exists (
        select 1 from bank_accounts b
        join bank_app_usage bu on bu.bank_id = b.id
        join yono_apps a on a.id = bu.app_id
        where b.participant_id = p.id and (${appId} = '' or a.id = ${appId})
          and bu.status = ${usage}
      ) or exists (
        select 1 from yono_apps a
        left join app_usage u on u.app_id = a.id and u.participant_id = p.id
        where (${appId} = '' or a.id = ${appId}) and coalesce(u.status, 'not_used') = ${usage}
      ))
      and (
        ${q} = ''
        or p.full_name ilike ${qLike} escape '\\'
        or p.mobile ilike ${qLike} escape '\\'
        or exists (
          select 1 from bank_accounts b
          where b.participant_id = p.id and (
            b.ifsc ilike ${qLike} escape '\\'
            or b.bank_name ilike ${qLike} escape '\\'
            or b.holder_name ilike ${qLike} escape '\\'
            or b.last4 = ${last4q}
            or (${hmac} <> '' and b.account_hmac = ${hmac})
          )
        )
        or exists (
          select 1 from app_usage u
          join yono_apps a on a.id = u.app_id
          where u.participant_id = p.id and a.name ilike ${qLike} escape '\\'
        )
        or exists (
          select 1 from bank_app_usage bu
          join bank_accounts b on b.id = bu.bank_id
          join yono_apps a on a.id = bu.app_id
          where b.participant_id = p.id and a.name ilike ${qLike} escape '\\'
        )
      )
    order by p.updated_at desc
    limit 20`;

  const banks = q
    ? await sql<{
        id: string;
        participant_id: string;
        last4: string;
        ifsc: string;
        bank_name: string;
        holder_name: string;
        status: string;
        full_name: string;
        mobile: string;
      }>`select b.id, b.participant_id, b.last4, b.ifsc, b.bank_name, b.holder_name, b.status, p.full_name, p.mobile
        from bank_accounts b
        join participants p on p.id = b.participant_id
        where (${admin} or p.auth_user_id = ${actor.userId})
          and (
            b.ifsc ilike ${qLike} escape '\\'
            or b.bank_name ilike ${qLike} escape '\\'
            or b.holder_name ilike ${qLike} escape '\\'
            or b.last4 = ${last4q}
            or (${hmac} <> '' and b.account_hmac = ${hmac})
            or p.full_name ilike ${qLike} escape '\\'
            or p.mobile ilike ${qLike} escape '\\'
            or exists (
              select 1 from app_usage u join yono_apps a on a.id = u.app_id
              where u.participant_id = p.id and a.name ilike ${qLike} escape '\\'
            )
            or exists (
              select 1 from bank_app_usage bu join yono_apps a on a.id = bu.app_id
              where bu.bank_id = b.id and a.name ilike ${qLike} escape '\\'
            )
          )
        order by b.updated_at desc
        limit 200`
    : [];

  const apps = q
    ? await sql<{ id: string; name: string; logo: string | null; bank_name: string }>`
        select id, name, logo, bank_name from yono_apps
        where name ilike ${qLike} escape '\\' or bank_name ilike ${qLike} escape '\\'
        order by sort_order
        limit 8`
    : [];

  const snippets: Snippet[] = people.map((p) => ({
    id: p.id,
    fullName: p.full_name || "Unnamed",
    mobile: p.mobile,
    status: p.status === "inactive" ? "inactive" : "active",
    isAdult: flag(p.is_adult),
    updatedAt: iso(p.updated_at) ?? "",
    usedCount: num(p.used_count),
    bankCount: num(p.bank_count),
    banks: (p.bank_details ?? []).map((b) => ({ ...b, status: (b.status === "inactive" ? "inactive" : "active") as import("./types").PersonStatus })),
  }));

  return {
    ok: true as const,
    people: snippets,
    banks: banks.map((b) => ({
      id: b.id,
      participantId: b.participant_id,
      personName: b.full_name || "Unnamed",
      personMobile: b.mobile ?? "",
      last4: b.last4,
      ifsc: b.ifsc,
      bankName: b.bank_name,
      holderName: b.holder_name,
      status: b.status === "inactive" ? "inactive" : "active",
    })),
    apps: apps.map((a) => ({
      id: a.id,
      name: a.name,
      logo: a.logo,
      bankName: a.bank_name,
    })),
  };
}

async function listPeople(sql: Sql, actor: Actor) {
  assertAdmin(actor);
  const admin = true;
  const people = await sql<{
    id: string;
    login_id: string | null;
    full_name: string;
    mobile: string;
    status: string;
    is_adult: unknown;
    updated_at: string | Date;
    created_at: string | Date;
    used_count: unknown;
    app_names: string[] | null;
  }>`select id, login_id, full_name, mobile, status, is_adult, updated_at, created_at,
      (select count(*) from bank_app_usage bu join bank_accounts b on b.id = bu.bank_id where b.participant_id = participants.id and bu.status = 'used') as used_count,
      (select array_agg(distinct app_name) from (
        select a.name as app_name from app_usage u join yono_apps a on a.id = u.app_id where u.participant_id = participants.id
        union
        select a.name as app_name from bank_app_usage bu join bank_accounts b on b.id = bu.bank_id join yono_apps a on a.id = bu.app_id where b.participant_id = participants.id
      ) app_names) as app_names
    from participants
    where (${admin} or auth_user_id = ${actor.userId})
    order by updated_at desc
    limit 200`;
  const banks = await sql<{
    id: string;
    participant_id: string;
    last4: string;
    ifsc: string;
    bank_name: string;
    holder_name: string;
    status: string;
  }>`select b.id, b.participant_id, b.last4, b.ifsc, b.bank_name, b.holder_name, b.status
    from bank_accounts b
    join participants p on p.id = b.participant_id
    where (${admin} or p.auth_user_id = ${actor.userId})`;
  return {
    ok: true as const,
    people: people.map((p) => ({
      id: p.id,
      loginId: p.login_id,
      fullName: p.full_name || "Unnamed",
      mobile: p.mobile,
      status: (p.status === "inactive" ? "inactive" : "active") as PersonStatus,
      isAdult: flag(p.is_adult),
      updatedAt: iso(p.updated_at) ?? "",
      createdAt: iso(p.created_at) ?? "",
      usedCount: num(p.used_count),
      appNames: p.app_names ?? [],
      banks: (admin ? banks : [])
        .filter((b) => b.participant_id === p.id)
        .map((b) => ({
          id: b.id,
          last4: b.last4,
          ifsc: b.ifsc,
          bankName: b.bank_name,
          holderName: b.holder_name,
          status: (b.status === "inactive" ? "inactive" : "active") as PersonStatus,
        })),
    })),
  };
}

async function getPerson(sql: Sql, actor: Actor, id: string) {
  const row = await mustSee(sql, actor, id);
  if (actor.role !== "admin") {
    const count = await sql<{ n: unknown }>`select count(*)::int as n from bank_accounts where participant_id = ${row.id}`;
    return { ok: true as const, person: toMe(row), banks: [], apps: [], bankCount: num(count[0]?.n) };
  }
  const banks = await sql<{
    id: string;
    last4: string;
    ifsc: string;
    bank_name: string;
    holder_name: string;
    status: string;
    created_at: string | Date;
    updated_at: string | Date;
  }>`select id, last4, ifsc, bank_name, holder_name, status, created_at, updated_at
    from bank_accounts where participant_id = ${row.id} order by updated_at desc`;
  const history = await sql<{
    entity_id: string;
    action: string;
    detail: string;
    created_at: string | Date;
  }>`select a.entity_id, a.action, a.detail, a.created_at
    from audit_logs a
    join bank_accounts b on b.id = a.entity_id
    where b.participant_id = ${row.id} and a.entity = 'bank'
    order by a.created_at desc
    limit 80`;
  const apps = await sql<{
    id: string;
    name: string;
    logo: string | null;
    bank_name: string;
    app_status: string;
    usage_status: string | null;
    used_on: string | null;
    usage_notes: string | null;
  }>`select a.id, a.name, a.logo, a.bank_name, a.status as app_status,
      u.status as usage_status, u.used_on::text as used_on, u.notes as usage_notes
    from yono_apps a
    left join app_usage u on u.app_id = a.id and u.participant_id = ${row.id}
    order by a.sort_order`;
  const bankUsage = await sql<{
    bank_id: string;
    app_id: string;
    app_name: string;
    status: string;
    used_on: string | null;
  }>`select u.bank_id, u.app_id, a.name as app_name, u.status, u.used_on::text as used_on
    from bank_app_usage u join yono_apps a on a.id = u.app_id
    where u.bank_id in (select id from bank_accounts where participant_id = ${row.id})
    order by a.sort_order`;
  const bankLogos = await sql<{ bank_id: string; app_id: string; app_name: string; logo: string | null }>`
    select l.bank_id, a.id as app_id, a.name as app_name, a.logo
    from bank_app_logos l join yono_apps a on a.id = l.app_id
    where l.bank_id in (select id from bank_accounts where participant_id = ${row.id})
    order by a.sort_order`;
  const cards: BankCard[] = banks.map((b) => ({
    id: b.id,
    participantId: row.id,
    personName: row.full_name || "Unnamed",
    last4: b.last4,
    ifsc: b.ifsc,
    bankName: b.bank_name,
    holderName: b.holder_name,
    status: b.status === "inactive" ? "inactive" : "active",
    createdAt: iso(b.created_at) ?? "",
    updatedAt: iso(b.updated_at) ?? "",
    history: history
      .filter((h) => h.entity_id === b.id)
      .slice(0, 6)
      .map((h) => ({ action: h.action, detail: h.detail, createdAt: iso(h.created_at) ?? "" })),
    appUsage: bankUsage
      .filter((u) => u.bank_id === b.id)
      .map((u) => ({
        appId: u.app_id,
        appName: u.app_name,
        status: USAGE.includes(u.status as UsageStatus) ? (u.status as UsageStatus) : "not_used",
        usedOn: u.used_on,
      })),
    appLogos: bankLogos.filter((l) => l.bank_id === b.id).map((l) => ({ appId: l.app_id, appName: l.app_name, logo: l.logo })),
  }));
  const tiles: UsageTile[] = apps.map((a) => ({
    id: a.id,
    name: a.name,
    logo: a.logo,
    bankName: a.bank_name,
    appStatus: a.app_status === "paused" ? "paused" : "active",
    usageStatus: USAGE.includes(a.usage_status as UsageStatus)
      ? (a.usage_status as UsageStatus)
      : "not_used",
    usedOn: a.used_on,
    notes: a.usage_notes ?? "",
  }));
  return { ok: true as const, person: toMe(row), banks: cards, apps: tiles, bankCount: cards.length };
}

async function saveBank(sql: Sql, actor: Actor, action: Extract<Action, { type: "saveBank" }>) {
  assertAdmin(actor);
  const person = await mustSee(sql, actor, action.participantId);
  if (!person.consent_at) return fail("Consent is missing for this person.");
  if (!flag(person.is_adult)) return fail("Bank accounts are only saved for people marked 18+.");
  const ifsc = action.ifsc.toUpperCase().replace(/\s/g, "");
  if (!isValidIfsc(ifsc)) return fail("Enter a valid IFSC, like SBIN0001234.");
  const bankName = (action.bankName || bankFromIfsc(ifsc) || "").trim().slice(0, 80);
  if (!bankName) return fail("Enter the bank name. This IFSC prefix is not in the list.");
  const holder = action.holderName.trim().slice(0, 80);
  if (holder.length < 2) return fail("Enter the account holder name.");
  const status: PersonStatus = action.status === "inactive" ? "inactive" : "active";
  const existing = action.id
    ? await sql<{ id: string; participant_id: string; last4: string }>`
        select id, participant_id, last4 from bank_accounts where id = ${action.id} limit 1`
    : [];
  if (action.id && (!existing[0] || existing[0].participant_id !== person.id)) return fail("Account not found.");

  const typed = action.accountNumber.replace(/[\s-]/g, "");
  if (!typed && action.id) {
    await sql`update bank_accounts set
        ifsc = ${ifsc}, bank_name = ${bankName}, holder_name = ${holder}, status = ${status}, updated_at = now()
      where id = ${action.id}`;
    await sql`update participants set updated_at = now() where id = ${person.id}`;
    await writeAudit(sql, actor.userId, "bank.update", "bank", action.id, `Updated ${bankName} ending ${existing[0]?.last4 ?? ""}`);
    return { ok: true as const, id: action.id };
  }
  if (!/^\d{9,18}$/.test(typed)) return fail("Account number should be 9 to 18 digits.");
  const confirm = action.confirmAccount.replace(/[\s-]/g, "");
  if (typed !== confirm) return fail("Account numbers do not match.");
  const key = await vaultKey(sql);
  const hmac = accountHmac(typed, key);
  const dup = await sql<{ id: string; pid: string; full_name: string }>`
    select b.id, p.id as pid, p.full_name
    from bank_accounts b
    join participants p on p.id = b.participant_id
    where b.account_hmac = ${hmac} and b.id <> ${action.id ?? ""}
    limit 1`;
  if (dup[0]) {
    return fail(
      actor.role === "admin"
        ? `This account is already saved for ${dup[0].full_name || "another person"}.`
        : "This account number is already registered.",
      actor.role === "admin" ? dup[0].pid : undefined,
    );
  }
  const enc = encryptAccount(typed, key);
  const last4 = typed.slice(-4);
  const id = action.id || crypto.randomUUID();
  if (action.id) {
    await sql`update bank_accounts set
        account_enc = ${enc}, account_hmac = ${hmac}, last4 = ${last4}, ifsc = ${ifsc},
        bank_name = ${bankName}, holder_name = ${holder}, status = ${status}, updated_at = now()
      where id = ${id}`;
    await writeAudit(sql, actor.userId, "bank.update", "bank", id, `Updated ${bankName} ending ${last4}`);
  } else {
    await sql`insert into bank_accounts
      (id, participant_id, account_enc, account_hmac, last4, ifsc, bank_name, holder_name, status)
      values (${id}, ${person.id}, ${enc}, ${hmac}, ${last4}, ${ifsc}, ${bankName}, ${holder}, ${status})`;
    await writeAudit(sql, actor.userId, "bank.create", "bank", id, `Added ${bankName} ending ${last4}`);
  }
  await sql`update participants set updated_at = now() where id = ${person.id}`;
  return { ok: true as const, id };
}

async function revealBank(sql: Sql, actor: Actor, id: string) {
  assertAdmin(actor);
  const rows = await sql<{
    id: string;
    participant_id: string;
    account_enc: string;
    last4: string;
    ifsc: string;
    bank_name: string;
    holder_name: string;
  }>`select id, participant_id, account_enc, last4, ifsc, bank_name, holder_name
    from bank_accounts where id = ${id} limit 1`;
  const row = rows[0];
  if (!row) return fail("Account not found.");
  await mustSee(sql, actor, row.participant_id);
  const accountNumber = decryptAccount(row.account_enc, await vaultKey(sql));
  await writeAudit(sql, actor.userId, "bank.reveal", "bank", row.id, `Revealed ${row.bank_name} ending ${row.last4}`);
  return {
    ok: true as const,
    accountNumber,
    ifsc: row.ifsc,
    bankName: row.bank_name,
    holderName: row.holder_name,
    last4: row.last4,
  };
}

async function deleteBank(sql: Sql, actor: Actor, id: string) {
  assertAdmin(actor);
  const rows = await sql<{ id: string; participant_id: string; last4: string; bank_name: string }>`
    select id, participant_id, last4, bank_name from bank_accounts where id = ${id} limit 1`;
  const row = rows[0];
  if (!row) return fail("Account not found.");
  await mustSee(sql, actor, row.participant_id);
  await sql`delete from bank_accounts where id = ${id}`;
  await sql`update participants set updated_at = now() where id = ${row.participant_id}`;
  await writeAudit(sql, actor.userId, "bank.delete", "bank", id, `Removed ${row.bank_name} ending ${row.last4}`);
  return { ok: true as const };
}

async function listBanks(sql: Sql, actor: Actor) {
  assertAdmin(actor);
  const admin = actor.role === "admin";
  const banks = await sql<{
    id: string;
    participant_id: string;
    last4: string;
    ifsc: string;
    bank_name: string;
    holder_name: string;
    status: string;
    created_at: string | Date;
    updated_at: string | Date;
    full_name: string;
    mobile: string;
  }>`select b.id, b.participant_id, b.last4, b.ifsc, b.bank_name, b.holder_name, b.status,
      b.created_at, b.updated_at, p.full_name, p.mobile
    from bank_accounts b
    join participants p on p.id = b.participant_id
    where (${admin} or p.auth_user_id = ${actor.userId})
    order by b.updated_at desc
    limit 300`;
  const bankLogos = await sql<{ bank_id: string; app_id: string; app_name: string; logo: string | null }>`
    select l.bank_id, a.id as app_id, a.name as app_name, a.logo
    from bank_app_logos l join yono_apps a on a.id = l.app_id
    where l.bank_id in (select b.id from bank_accounts b join participants p on p.id = b.participant_id where (${admin} or p.auth_user_id = ${actor.userId}))
    order by a.sort_order`;
  const breakdown = await sql<{ bank_name: string; n: unknown }>`
    select b.bank_name, count(*) as n
    from bank_accounts b
    join participants p on p.id = b.participant_id
    where (${admin} or p.auth_user_id = ${actor.userId})
    group by b.bank_name
    order by n desc
    limit 12`;
  return {
    ok: true as const,
    banks: banks.map((b) => ({
      id: b.id,
      participantId: b.participant_id,
      personName: b.full_name || "Unnamed",
      personMobile: b.mobile ?? "",
      last4: b.last4,
      ifsc: b.ifsc,
      bankName: b.bank_name,
      holderName: b.holder_name,
      status: (b.status === "inactive" ? "inactive" : "active") as PersonStatus,
      createdAt: iso(b.created_at) ?? "",
      updatedAt: iso(b.updated_at) ?? "",
      history: [],
      appUsage: [],
      appLogos: bankLogos.filter((l) => l.bank_id === b.id).map((l) => ({ appId: l.app_id, appName: l.app_name, logo: l.logo })),
    })),
    breakdown: breakdown.map((b) => ({ bankName: b.bank_name, count: num(b.n) })),
  };
}

function mapApp(row: {
  id: string;
  name: string;
  logo: string | null;
  bank_name: string;
  status: string;
  notes: string | null;
  sort_order: number | string;
  used_count: unknown;
  mine_status: string | null;
}, admin: boolean): AppTile {
  return {
    id: row.id,
    name: row.name,
    logo: row.logo,
    bankName: row.bank_name,
    status: row.status === "paused" ? "paused" : "active",
    notes: row.notes ?? "",
    sortOrder: num(row.sort_order),
    usedCount: admin ? num(row.used_count) : null,
    mineStatus: USAGE.includes(row.mine_status as UsageStatus)
      ? (row.mine_status as UsageStatus)
      : "not_used",
  };
}

async function listApps(sql: Sql, actor: Actor) {
  assertAdmin(actor);
  const admin = actor.role === "admin";
  const rows = await sql<{
    id: string;
    name: string;
    logo: string | null;
    bank_name: string;
    status: string;
    notes: string | null;
    sort_order: number;
    used_count: unknown;
    mine_status: string | null;
  }>`select a.id, a.name, a.logo, a.bank_name, a.status, a.notes, a.sort_order,
      (select count(*) from bank_app_usage u where u.app_id = a.id and u.status = 'used') as used_count,
      (select u.status from app_usage u where u.app_id = a.id and u.participant_id = ${actor.id} limit 1) as mine_status
    from yono_apps a
    order by a.sort_order`;
  return { ok: true as const, apps: rows.map((r) => mapApp(r, admin)) };
}

async function saveApp(sql: Sql, actor: Actor, action: Extract<Action, { type: "saveApp" }>) {
  assertAdmin(actor);
  const name = action.name.trim().slice(0, 40);
  if (name.length < 2) return fail("Enter an app name.");
  const logo = action.logo;
  if (logo && (!/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(logo) || logo.length > 70000)) {
    return fail("Logo must be a small PNG, JPEG, or WebP.");
  }
  const status = action.status === "paused" ? "paused" : "active";
  const bankName = action.bankName.trim().slice(0, 80);
  const notes = action.notes.trim().slice(0, 300);
  const updated = await sql<{ id: string }>`update yono_apps set
      name = ${name},
      bank_name = ${bankName},
      status = ${status},
      notes = ${notes},
      logo = ${logo},
      updated_at = now()
    where id = ${action.id}
    returning id`;
  if (!updated[0]) return fail("App not found.");
  await writeAudit(sql, actor.userId, "app.update", "app", action.id, `Renamed slot to ${name}`);
  return { ok: true as const };
}

async function setBankLogos(sql: Sql, actor: Actor, action: Extract<Action, { type: "setBankLogos" }>) {
  assertAdmin(actor);
  const bank = await sql<{ id: string }>`select id from bank_accounts where id = ${action.bankId} limit 1`;
  if (!bank[0]) return fail("Bank account not found.");
  const appIds = [...new Set(action.appIds)].slice(0, 65);
  if (appIds.length) {
    const valid = await sql<{ id: string }>`select id from yono_apps where id = any(${appIds})`;
    if (valid.length !== appIds.length) return fail("One or more apps were not found.");
  }
  await sql`delete from bank_app_logos where bank_id = ${action.bankId}`;
  for (const appId of appIds) {
    await sql`insert into bank_app_logos (bank_id, app_id) values (${action.bankId}, ${appId}) on conflict do nothing`;
  }
  return { ok: true as const };
}

async function setBankUsage(sql: Sql, actor: Actor, action: Extract<Action, { type: "setBankUsage" }>) {
  assertAdmin(actor);
  if (!USAGE.includes(action.status)) return fail("Unknown bank/app status.");
  const bank = await sql<{ id: string; participant_id: string; last4: string }>`
    select id, participant_id, last4 from bank_accounts where id = ${action.bankId} limit 1`;
  if (!bank[0]) return fail("Bank account not found.");
  const app = await sql<{ id: string; name: string }>`select id, name from yono_apps where id = ${action.appId} limit 1`;
  if (!app[0]) return fail("App not found.");
  await sql`insert into bank_app_usage (id, bank_id, app_id, status, used_on, updated_by)
    values (${crypto.randomUUID()}, ${action.bankId}, ${action.appId}, ${action.status},
      ${action.status === "used" ? new Date().toISOString().slice(0, 10) : null}, ${actor.userId})
    on conflict (bank_id, app_id) do update set
      status = excluded.status, used_on = excluded.used_on, updated_by = excluded.updated_by, updated_at = now()`;
  await writeAudit(sql, actor.userId, "bank.app_status", "bank", action.bankId, `${app[0].name} · ${action.status} · ending ${bank[0].last4}`);
  return { ok: true as const };
}

async function setUsage(sql: Sql, actor: Actor, action: Extract<Action, { type: "setUsage" }>) {
  assertAdmin(actor);
  if (!USAGE.includes(action.status)) return fail("Unknown usage status.");
  const person = await mustSee(sql, actor, action.participantId);
  const apps = await sql<{ id: string; name: string }>`select id, name from yono_apps where id = ${action.appId} limit 1`;
  if (!apps[0]) return fail("App not found.");
  const prev = await sql<{ status: string }>`select status from app_usage
    where participant_id = ${person.id} and app_id = ${action.appId} limit 1`;
  const banks = await sql<{ n: unknown }>`select count(*)::int as n from bank_accounts where participant_id = ${person.id}`;
  let usedOn: string | null = null;
  if (action.status === "used") {
    usedOn = /^\d{4}-\d{2}-\d{2}$/.test(action.usedOn)
      ? action.usedOn
      : new Date().toISOString().slice(0, 10);
  }
  const notes = (action.notes ?? "").trim().slice(0, 300);
  if (prev[0]) {
    await sql`update app_usage set status = ${action.status}, used_on = ${usedOn}, notes = ${notes}, updated_at = now()
      where participant_id = ${person.id} and app_id = ${action.appId}`;
  } else if (action.status !== "not_used" || notes) {
    await sql`insert into app_usage (id, participant_id, app_id, status, used_on, notes)
      values (${crypto.randomUUID()}, ${person.id}, ${action.appId}, ${action.status}, ${usedOn}, ${notes})`;
  }
  await sql`update participants set updated_at = now() where id = ${person.id}`;
  await writeAudit(
    sql,
    actor.userId,
    "usage.set",
    "usage",
    action.appId,
    `${person.full_name || "Person"} · ${apps[0].name} · ${action.status}`,
  );
  return {
    ok: true as const,
    already: prev[0]?.status === "used" && action.status === "used",
    noBank: num(banks[0]?.n) === 0 && action.status === "used",
  };
}

function cleanHttps(raw: string, label: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${label} is not a valid link.`);
  }
  if (url.protocol !== "https:") throw new Error(`${label} must start with https://`);
  return url.toString().slice(0, 400);
}

async function sendNotification(
  sql: Sql,
  actor: Actor,
  action: Extract<Action, { type: "sendNotification" }>,
) {
  assertAdmin(actor);
  const title = action.title.trim().slice(0, 80);
  const body = action.body.trim().slice(0, 500);
  if (!title || !body) return fail("Add a title and a message.");
  if (/\d(?:[\s-]?\d){8,}/.test(`${title} ${body}`)) {
    return fail("Don't put account numbers in a notification.");
  }
  const image = cleanHttps(action.imageUrl, "Image link");
  const click = cleanHttps(action.clickUrl, "Click link");
  let targets: { id: string }[];
  if (action.audience === "one") {
    if (!action.participantId) return fail("Choose a person.");
    const person = await mustSee(sql, actor, action.participantId);
    targets = [{ id: person.id }];
  } else {
    targets = await sql<{ id: string }>`select id from participants where status = 'active'`;
    if (!targets.length) return fail("There are no active people to notify.");
  }
  const id = crypto.randomUUID();
  await sql`insert into notifications
    (id, title, body, image_url, click_url, audience, target_participant_id, created_by)
    values (${id}, ${title}, ${body}, ${image}, ${click}, ${action.audience}, ${action.audience === "one" ? action.participantId : null}, ${actor.userId})`;
  for (const target of targets) {
    await sql`insert into notification_receipts (id, notification_id, participant_id, status)
      values (${crypto.randomUUID()}, ${id}, ${target.id}, 'delivered')`;
  }
  await writeAudit(sql, actor.userId, "notify.send", "notification", id, `Sent "${title}" to ${targets.length}`);
  return { ok: true as const, id, delivered: targets.length, push: "in_app" as const };
}

async function listNotifications(sql: Sql, actor: Actor) {
  const inbox = await sql<{
    receipt_id: string;
    read_at: string | Date | null;
    title: string;
    body: string;
    image_url: string | null;
    click_url: string | null;
    created_at: string | Date;
  }>`select r.id as receipt_id, r.read_at, n.title, n.body, n.image_url, n.click_url, n.created_at
    from notification_receipts r
    join notifications n on n.id = r.notification_id
    where r.participant_id = ${actor.id}
    order by n.created_at desc
    limit 50`;
  const sent =
    actor.role === "admin"
      ? await sql<{
          id: string;
          title: string;
          body: string;
          image_url: string | null;
          click_url: string | null;
          audience: string;
          created_at: string | Date;
          recipients: unknown;
          reads: unknown;
        }>`select n.id, n.title, n.body, n.image_url, n.click_url, n.audience, n.created_at,
            (select count(*) from notification_receipts r where r.notification_id = n.id) as recipients,
            (select count(*) from notification_receipts r where r.notification_id = n.id and r.read_at is not null) as reads
          from notifications n
          order by n.created_at desc
          limit 50`
      : [];
  return {
    ok: true as const,
    inbox: inbox.map((n) => ({
      receiptId: n.receipt_id,
      readAt: iso(n.read_at),
      title: n.title,
      body: n.body,
      imageUrl: n.image_url,
      clickUrl: n.click_url,
      createdAt: iso(n.created_at) ?? "",
    })),
    sent: sent.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      imageUrl: n.image_url,
      clickUrl: n.click_url,
      audience: n.audience,
      createdAt: iso(n.created_at) ?? "",
      recipients: num(n.recipients),
      reads: num(n.reads),
    })),
  };
}

async function exportBackup(sql: Sql, actor: Actor) {
  assertAdmin(actor);
  const key = await vaultKey(sql);
  const people = await sql<PRow>`select * from participants order by created_at`;
  const banks = await sql<{
    id: string;
    participant_id: string;
    account_enc: string;
    ifsc: string;
    bank_name: string;
    holder_name: string;
    status: string;
    created_at: string | Date;
    updated_at: string | Date;
  }>`select id, participant_id, account_enc, ifsc, bank_name, holder_name, status, created_at, updated_at
    from bank_accounts`;
  const apps = await sql<{
    id: string;
    name: string;
    logo: string | null;
    bank_name: string;
    status: string;
    notes: string;
    sort_order: number;
  }>`select id, name, logo, bank_name, status, notes, sort_order from yono_apps order by sort_order`;
  const bankUsage = await sql<{
    bank_id: string;
    app_id: string;
    status: string;
    used_on: string | null;
  }>`select bank_id, app_id, status, used_on::text as used_on from bank_app_usage`;
  const usage = await sql<{
    participant_id: string;
    app_id: string;
    status: string;
    used_on: string | null;
    notes: string;
  }>`select participant_id, app_id, status, used_on::text as used_on, notes from app_usage`;
  await writeAudit(sql, actor.userId, "backup.export", "backup", null, "Exported private backup");
  return {
    ok: true as const,
    backup: {
      version: 2,
      exportedAt: new Date().toISOString(),
      participants: people.map((p) => ({
        id: p.id,
        fullName: p.full_name,
        mobile: p.mobile,
        age: p.age === null ? null : num(p.age),
        isAdult: flag(p.is_adult),
        status: p.status,
        notes: p.notes ?? "",
        consentAt: iso(p.consent_at),
      })),
      banks: banks.map((b) => ({
        id: b.id,
        participantId: b.participant_id,
        accountNumber: decryptAccount(b.account_enc, key),
        ifsc: b.ifsc,
        bankName: b.bank_name,
        holderName: b.holder_name,
        status: b.status,
      })),
      apps: apps.map((a) => ({
        id: a.id,
        name: a.name,
        logo: a.logo,
        bankName: a.bank_name,
        status: a.status,
        notes: a.notes,
        sortOrder: num(a.sort_order),
      })),
      usage: usage.map((u) => ({
        participantId: u.participant_id,
        appId: u.app_id,
        status: u.status,
        usedOn: u.used_on,
        notes: u.notes,
      })),
      bankUsage: bankUsage.map((u) => ({ bankId: u.bank_id, appId: u.app_id, status: u.status, usedOn: u.used_on })),
    },
  };
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
}

async function importBackup(sql: Sql, actor: Actor, raw: string) {
  assertAdmin(actor);
  if (raw.length > 8_000_000) return fail("That backup is too large.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fail("That file is not valid JSON.");
  }
  const root = asRecord(parsed);
  if (!root || (root.version !== 1 && root.version !== 2)) return fail("This backup version is not supported.");
  const participants = Array.isArray(root.participants) ? root.participants : [];
  const banks = Array.isArray(root.banks) ? root.banks : [];
  const apps = Array.isArray(root.apps) ? root.apps : [];
  const usage = Array.isArray(root.usage) ? root.usage : [];
  const bankUsage = Array.isArray(root.bankUsage) ? root.bankUsage : [];
  if (participants.length > 500 || banks.length > 2000 || usage.length > 40000 || bankUsage.length > 80000) {
    return fail("Backup is larger than this desk allows.");
  }
  const skipped: string[] = [];
  let people = 0;
  let accountCount = 0;
  const key = await vaultKey(sql);
  const idOk = (id: string) => /^[a-zA-Z0-9-]{8,80}$/.test(id);

  for (const item of participants) {
    const row = asRecord(item);
    if (!row || typeof row.id !== "string" || !idOk(row.id)) continue;
    const fullName = String(row.fullName ?? "").trim().slice(0, 80);
    const mobile = normalizeMobile(String(row.mobile ?? "")) ?? "";
    const age = row.age === null || row.age === undefined || row.age === "" ? null : num(row.age);
    const isAdult = flag(row.isAdult);
    const status = row.status === "inactive" ? "inactive" : "active";
    const notes = String(row.notes ?? "").slice(0, 500);
    const existing = await sql<PRow>`select * from participants where id = ${row.id} limit 1`;
    if (existing[0]) {
      await sql`update participants set
          full_name = ${fullName}, mobile = ${mobile}, age = ${age}, is_adult = ${isAdult},
          status = ${status}, notes = ${notes},
          consent_at = coalesce(consent_at, now()), updated_at = now()
        where id = ${row.id}`;
    } else {
      await sql`insert into participants
        (id, auth_user_id, full_name, mobile, age, is_adult, status, role, notes, consent_at)
        values (${row.id}, ${null}, ${fullName}, ${mobile}, ${age}, ${isAdult}, ${status}, 'member', ${notes}, now())`;
    }
    people += 1;
  }

  for (const item of apps) {
    const row = asRecord(item);
    if (!row || typeof row.id !== "string" || !row.id.startsWith("app-")) continue;
    const name = String(row.name ?? "").trim().slice(0, 40);
    if (name.length < 2) continue;
    const logo = typeof row.logo === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(row.logo) && row.logo.length < 70000
      ? row.logo
      : null;
    await sql`update yono_apps set
        name = ${name},
        bank_name = ${String(row.bankName ?? "").slice(0, 80)},
        status = ${row.status === "paused" ? "paused" : "active"},
        notes = ${String(row.notes ?? "").slice(0, 300)},
        logo = ${logo},
        updated_at = now()
      where id = ${row.id}`;
  }

  for (const item of banks) {
    const row = asRecord(item);
    if (!row || typeof row.id !== "string" || !idOk(row.id) || typeof row.participantId !== "string") continue;
    const account = String(row.accountNumber ?? "").replace(/\D/g, "");
    const ifsc = String(row.ifsc ?? "").toUpperCase().replace(/\s/g, "");
    if (!/^\d{9,18}$/.test(account) || !isValidIfsc(ifsc)) {
      if (skipped.length < 20) skipped.push(`Skipped an account on ${String(row.holderName ?? "unknown")}`);
      continue;
    }
    const owner = await sql<{ id: string }>`select id from participants where id = ${row.participantId} limit 1`;
    if (!owner[0]) continue;
    const hmac = accountHmac(account, key);
    const clash = await sql<{ id: string }>`select id from bank_accounts where account_hmac = ${hmac} and id <> ${row.id} limit 1`;
    if (clash[0]) {
      if (skipped.length < 20) skipped.push(`Duplicate account ending ${account.slice(-4)} was skipped`);
      continue;
    }
    const enc = encryptAccount(account, key);
    const last4 = account.slice(-4);
    const bankName = (String(row.bankName ?? "") || bankFromIfsc(ifsc) || "Bank").slice(0, 80);
    const holder = String(row.holderName ?? "").slice(0, 80) || "Account holder";
    const status = row.status === "inactive" ? "inactive" : "active";
    const existing = await sql<{ id: string }>`select id from bank_accounts where id = ${row.id} limit 1`;
    if (existing[0]) {
      await sql`update bank_accounts set
          participant_id = ${row.participantId}, account_enc = ${enc}, account_hmac = ${hmac}, last4 = ${last4},
          ifsc = ${ifsc}, bank_name = ${bankName}, holder_name = ${holder}, status = ${status}, updated_at = now()
        where id = ${row.id}`;
    } else {
      await sql`insert into bank_accounts
        (id, participant_id, account_enc, account_hmac, last4, ifsc, bank_name, holder_name, status)
        values (${row.id}, ${row.participantId}, ${enc}, ${hmac}, ${last4}, ${ifsc}, ${bankName}, ${holder}, ${status})`;
    }
    accountCount += 1;
  }

  for (const item of usage) {
    const row = asRecord(item);
    if (!row || typeof row.participantId !== "string" || typeof row.appId !== "string") continue;
    if (!USAGE.includes(row.status as UsageStatus)) continue;
    const person = await sql<{ id: string }>`select id from participants where id = ${row.participantId} limit 1`;
    const app = await sql<{ id: string }>`select id from yono_apps where id = ${row.appId} limit 1`;
    if (!person[0] || !app[0]) continue;
    const usedOn = typeof row.usedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.usedOn) ? row.usedOn : null;
    const notes = String(row.notes ?? "").slice(0, 300);
    const existing = await sql<{ id: string }>`select id from app_usage where participant_id = ${row.participantId} and app_id = ${row.appId} limit 1`;
    if (existing[0]) {
      await sql`update app_usage set status = ${String(row.status)}, used_on = ${usedOn}, notes = ${notes}, updated_at = now()
        where participant_id = ${row.participantId} and app_id = ${row.appId}`;
    } else {
      await sql`insert into app_usage (id, participant_id, app_id, status, used_on, notes)
        values (${crypto.randomUUID()}, ${row.participantId}, ${row.appId}, ${String(row.status)}, ${usedOn}, ${notes})`;
    }
  }

  for (const item of bankUsage) {
    const row = asRecord(item);
    if (!row || typeof row.bankId !== "string" || typeof row.appId !== "string") continue;
    if (!USAGE.includes(row.status as UsageStatus)) continue;
    const bank = await sql<{ id: string }>`select id from bank_accounts where id = ${row.bankId} limit 1`;
    const app = await sql<{ id: string }>`select id from yono_apps where id = ${row.appId} limit 1`;
    if (!bank[0] || !app[0]) continue;
    const usedOn = typeof row.usedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.usedOn) ? row.usedOn : null;
    await sql`insert into bank_app_usage (id, bank_id, app_id, status, used_on, updated_by)
      values (${crypto.randomUUID()}, ${row.bankId}, ${row.appId}, ${String(row.status)}, ${usedOn}, ${actor.userId})
      on conflict (bank_id, app_id) do update set status = excluded.status, used_on = excluded.used_on,
        updated_by = excluded.updated_by, updated_at = now()`;
  }

  await writeAudit(sql, actor.userId, "backup.import", "backup", null, `Restored ${people} people and ${accountCount} accounts`);
  return { ok: true as const, people, banks: accountCount, skipped };
}

async function dispatchInner(userId: string, action: Action) {
  const sql = await getSql();
  const actor = await ensureActor(sql, userId, action.type === "bootstrap" ? action.deviceId : null);

  switch (action.type) {
    case "bootstrap": {
      const fullMine = await mineFor(sql, actor.id);
      const mine: Mine = actor.role === "admin"
        ? fullMine
        : { used: 0, notUsed: 0, total: 0, banks: fullMine.banks, unread: fullMine.unread };
      const recent = actor.role === "admin"
        ? await sql<{
            id: string;
            full_name: string;
            mobile: string;
            status: string;
            is_adult: unknown;
            updated_at: string | Date;
            used_count: unknown;
            bank_count: unknown;
          }>`select id, full_name, mobile, status, is_adult, updated_at,
              (select count(*) from bank_app_usage bu join bank_accounts b on b.id = bu.bank_id where b.participant_id = participants.id and bu.status = 'used') as used_count,
              (select count(*) from bank_accounts b where b.participant_id = participants.id) as bank_count
            from participants order by updated_at desc limit 6`
        : [];
      return {
        ok: true as const,
        me: actor,
        needsSetup: needsSetup(actor),
        stats: actor.role === "admin"
          ? await adminStats(sql)
          : [
              { label: "Bank accounts", value: mine.banks },
              { label: "Unread notifications", value: mine.unread },
            ],
        mine,
        recent: recent.map((p) => ({
          id: p.id,
          fullName: p.full_name || "Unnamed",
          mobile: p.mobile,
          status: (p.status === "inactive" ? "inactive" : "active") as PersonStatus,
          isAdult: flag(p.is_adult),
          updatedAt: iso(p.updated_at) ?? "",
          usedCount: num(p.used_count),
          bankCount: num(p.bank_count),
        })),
      };
    }
    case "createManagedUser":
      return createManagedUser(sql, actor, action);
    case "savePerson":
      return savePerson(sql, actor, action);
    case "erasePerson":
      return erasePerson(sql, actor, action.id);
    case "setRole": {
      assertAdmin(actor);
      const row = await mustSee(sql, actor, action.participantId);
      if (!row.auth_user_id) return fail("This person has no login, so they cannot be a manager.");
      if (action.role !== "admin" && action.role !== "member") return fail("Unknown role.");
      if (action.role === "member") {
        const admins = await sql<{ n: unknown }>`select count(*)::int as n from participants where role = 'admin'`;
        if (row.role === "admin" && num(admins[0]?.n) <= 1) return fail("Keep at least one manager.");
      }
      await sql`update participants set role = ${action.role}, updated_at = now() where id = ${row.id}`;
      if (row.auth_user_id) {
        await sql`update "user" set role = ${action.role === "admin" ? "admin" : "user"} where id = ${row.auth_user_id}`;
      }
      await writeAudit(sql, actor.userId, "role.set", "participant", row.id, `Role set to ${action.role}`);
      return { ok: true as const };
    }
    case "search":
      return search(sql, actor, action);
    case "listPeople":
      return listPeople(sql, actor);
    case "getPerson":
      return getPerson(sql, actor, action.id);
    case "saveBank":
      return saveBank(sql, actor, action);
    case "revealBank":
      return revealBank(sql, actor, action.id);
    case "deleteBank":
      return deleteBank(sql, actor, action.id);
    case "listBanks":
      return listBanks(sql, actor);
    case "listApps":
      return listApps(sql, actor);
    case "saveApp":
      return saveApp(sql, actor, action);
    case "setUsage":
      return setUsage(sql, actor, action);
    case "setBankUsage":
      return setBankUsage(sql, actor, action);
    case "setBankLogos":
      return setBankLogos(sql, actor, action);
    case "sendNotification":
      return sendNotification(sql, actor, action);
    case "listNotifications":
      return listNotifications(sql, actor);
    case "markRead": {
      await sql`update notification_receipts set read_at = now()
        where id = ${action.receiptId} and participant_id = ${actor.id} and read_at is null`;
      return { ok: true as const };
    }
    case "peekUnread": {
      const items = await sql<{
        receipt_id: string;
        title: string;
        body: string;
        image_url: string | null;
        click_url: string | null;
      }>`select r.id as receipt_id, n.title, n.body, n.image_url, n.click_url
        from notification_receipts r
        join notifications n on n.id = r.notification_id
        where r.participant_id = ${actor.id} and r.read_at is null
        order by n.created_at desc
        limit 5`;
      return {
        ok: true as const,
        items: items.map((n) => ({
          receiptId: n.receipt_id,
          title: n.title,
          body: n.body,
          imageUrl: n.image_url,
          clickUrl: n.click_url,
        })),
      };
    }
    case "listAudit": {
      assertAdmin(actor);
      const rows = await sql<{
        id: string;
        action: string;
        detail: string;
        created_at: string | Date;
        actor: string | null;
      }>`select a.id, a.action, a.detail, a.created_at, p.full_name as actor
        from audit_logs a
        left join participants p on p.auth_user_id = a.actor_user_id
        order by a.created_at desc
        limit 120`;
      return {
        ok: true as const,
        entries: rows.map((r) => ({
          id: r.id,
          action: r.action,
          detail: r.detail,
          actor: r.actor || "Manager",
          createdAt: iso(r.created_at) ?? "",
        })),
      };
    }
    case "exportBackup":
      return exportBackup(sql, actor);
    case "importBackup":
      return importBackup(sql, actor, action.json);
    default:
      return fail("Unknown request");
  }
}

export async function dispatch(userId: string, action: Action) {
  try {
    return await dispatchInner(userId, action);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Something went wrong";
    if (message === "Unauthorized") throw error;
    if (/duplicate key|23505/i.test(message)) {
      return fail("That record already exists.");
    }
    return fail(message);
  }
}
