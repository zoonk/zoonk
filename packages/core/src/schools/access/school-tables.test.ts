import { globSync, readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { db, sql } from "@zoonk/db";
import { databaseSchema } from "@zoonk/db/database-schema";
import { closedSchoolModels, schoolModels } from "@zoonk/db/school-models";
import { describe, expect, it } from "vitest";
import { describeModels } from "../../staff/describe-models";

const DATABASE = resolve(import.meta.dirname, "../../../../db/src");

type Table = {
  can: string[];
  default: string | null;
  name: string;
  owner: string;
  secured: boolean;
};

type Policy = { check: string | null; command: string; name: string; using: string | null };

const READS =
  "(school_id = ANY (( SELECT (current_setting('app.school_ids'::text))::uuid[] AS current_setting)::uuid[]))";

const CHANGES =
  "(school_id = ( SELECT (current_setting('app.school_id'::text))::uuid AS current_setting))";

const READS_LIBRARY = `((school_id = '00000000-0000-0000-0000-000000000000'::uuid) OR ${READS})`;

const LIBRARY = new Set([
  "curriculum_frameworks",
  "curriculum_item_lessons",
  "curriculum_item_skills",
  "curriculum_items",
  "reading_texts",
  "teaching_plans",
  "writing_tasks",
]);

/** History only grows. */
const RIGHTS: Record<string, string[]> = { school_history: ["INSERT", "SELECT"] };

function readTables(role: string): Promise<Table[]> {
  return db
    .execute<Table>(sql`
    SELECT c.relname AS name, pg_get_userbyid(c.relowner) AS owner, c.relrowsecurity AS secured,
      (SELECT pg_get_expr(d.adbin, d.adrelid) FROM pg_attrdef d JOIN pg_attribute a
        ON a.attrelid = d.adrelid AND a.attnum = d.adnum
        WHERE d.adrelid = c.oid AND a.attname = 'school_id') AS default,
      ARRAY(SELECT acl.privilege_type FROM aclexplode(c.relacl) acl
        WHERE acl.grantee = (SELECT oid FROM pg_roles WHERE rolname = ${role}) ORDER BY 1) AS can
    FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
    ORDER BY c.relname`)
    .then(({ rows }) => rows);
}

function readPolicies(table: string): Promise<Policy[]> {
  return db
    .execute<Policy>(sql`
    SELECT policyname AS name, cmd AS command, qual AS using, with_check AS check
    FROM pg_policies WHERE tablename = ${table} AND permissive = 'PERMISSIVE' ORDER BY policyname`)
    .then(({ rows }) => rows);
}

const closedTables = closedSchoolModels.map((model) => model.table).toSorted();

describe("a school's tables", () => {
  it("are tested as a role like production's, since a superuser sees everything", async () => {
    const roles = (
      await db.execute<object>(sql`
      SELECT rolsuper AS super, rolbypassrls AS bypass, pg_has_role(current_user, 'zoonk_schools', 'USAGE') AS inherits,
        pg_has_role(current_user, 'zoonk_schools_owner', 'USAGE') AS "inheritsOwner"
      FROM pg_roles WHERE rolname = current_user`)
    ).rows;

    expect(roles).toStrictEqual([
      { bypass: false, inherits: false, inheritsOwner: false, super: false },
    ]);
  });

  it("leaves ordinary records usable by the apps without making them owners", async () => {
    const missing = (
      await db.execute<object>(sql`
      SELECT c.relname, privilege
      FROM pg_class c CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE']) privilege
      WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r','p')
        AND c.relowner <> 'zoonk_schools_owner'::regrole AND c.relname <> '_prisma_migrations'
        AND NOT EXISTS (SELECT FROM pg_depend WHERE objid = c.oid AND deptype = 'e')
        AND (c.relowner = current_user::regrole OR NOT has_table_privilege(current_user, c.oid, privilege)
          OR (c.relrowsecurity AND NOT EXISTS (
            SELECT FROM pg_policy WHERE polrelid = c.oid AND current_user::regrole = ANY(polroles)
              AND polcmd = '*' AND polpermissive
          )))`)
    ).rows;

    expect(missing).toStrictEqual([]);
  });

  it("are every table with a school, and those that aren't closed are named", () => {
    const written = readFileSync(resolve(DATABASE, "tables/schools.ts"), "utf8")
      .matchAll(/pgTable(?:\.withRLS)?\(\s*"(?<name>\w+)"/gu)
      .map((match) => match.groups?.name)
      .toArray();

    expect(new Set(schoolModels.map(({ table }) => table))).toStrictEqual(new Set(written));
  });

  it("have their owner, default, row security and rights, and the ordinary connection has none", async () => {
    const dataTables = await readTables("zoonk_schools");
    const owned = dataTables.filter(({ owner }) => owner === "zoonk_schools_owner");

    expect(owned.map(({ name }) => name)).toStrictEqual(closedTables);

    expect(owned).toStrictEqual(
      owned.map(({ name }) => ({
        can: RIGHTS[name] ?? ["DELETE", "INSERT", "SELECT", "UPDATE"],
        default: "(current_setting('app.school_id'::text))::uuid",
        name,
        owner: "zoonk_schools_owner",
        secured: true,
      })),
    );

    const ordinary = (
      await db.execute<object>(sql`
      SELECT c.relname FROM pg_class c
      WHERE pg_get_userbyid(c.relowner) = 'zoonk_schools_owner' AND c.relkind = 'r'
        AND has_table_privilege(current_user, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')`)
    ).rows;

    expect(ordinary).toStrictEqual([]);
  });

  it.each(closedTables)("%s is read by list and changed one school at a time", async (table) => {
    const policies = await readPolicies(table);

    expect(policies).toStrictEqual([
      { check: null, command: "DELETE", name: "school_delete", using: CHANGES },
      { check: CHANGES, command: "INSERT", name: "school_insert", using: null },
      {
        check: null,
        command: "SELECT",
        name: "school_read",
        using: LIBRARY.has(table) ? READS_LIBRARY : READS,
      },
      { check: CHANGES, command: "UPDATE", name: "school_update", using: CHANGES },
    ]);
  });

  it("refuse a practice space more than first names, whoever writes it", async () => {
    const guarded = (
      await db.execute<object>(sql`
      SELECT tablename AS table, array_agg(cmd ORDER BY cmd) AS commands FROM pg_policies
      WHERE permissive = 'RESTRICTIVE' AND with_check LIKE '%app.keeps_records%' GROUP BY 1 ORDER BY 1`)
    ).rows;

    expect(guarded).toStrictEqual([
      { commands: ["INSERT", "UPDATE"], table: "contacts" },
      { commands: ["INSERT"], table: "guardians" },
      { commands: ["INSERT", "UPDATE"], table: "person_notes" },
      { commands: ["INSERT"], table: "school_consents" },
      { commands: ["INSERT", "UPDATE"], table: "school_keys" },
      { commands: ["INSERT", "UPDATE"], table: "school_people" },
      { commands: ["INSERT"], table: "school_sessions" },
      { commands: ["INSERT"], table: "student_emails" },
    ]);
  });

  it("gives a school's change no way to confirm it, move it or read our notes on its contract", async () => {
    const [rights] = (
      await db.execute<object>(sql`
      SELECT has_column_privilege('zoonk_schools', 'schools', 'settings', 'UPDATE') AS settings,
        has_column_privilege('zoonk_schools', 'schools', 'confirmed_at', 'UPDATE') AS confirmed,
        has_column_privilege('zoonk_schools', 'schools', 'parent_id', 'UPDATE') AS parent,
        has_column_privilege('zoonk_schools', 'school_agreements', 'checked_at', 'INSERT') AS checked,
        has_table_privilege('zoonk_schools', 'school_agreements', 'UPDATE') AS agreement,
        has_column_privilege('zoonk_schools', 'school_agreements', 'check_note', 'SELECT') AS "checkNote",
        has_column_privilege('zoonk_schools', 'organization_contracts', 'notes', 'SELECT') AS notes,
        has_table_privilege('zoonk_schools', 'organization_contracts', 'INSERT, UPDATE, DELETE') AS contract,
        has_table_privilege('zoonk_schools', 'users', 'SELECT, INSERT, UPDATE, DELETE') AS users`)
    ).rows;

    expect(rights).toStrictEqual({
      agreement: false,
      checkNote: false,
      checked: false,
      confirmed: false,
      contract: false,
      notes: false,
      parent: false,
      settings: true,
      users: false,
    });
  });

  it("start every list empty, since a null one is found by no filter", async () => {
    const lists = (
      await db.execute<object>(sql`
      SELECT c.relname || '.' || a.attname AS column FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
      WHERE pg_get_userbyid(c.relowner) = 'zoonk_schools_owner' AND c.relkind = 'r' AND a.attndims > 0
        AND a.attnum > 0 AND NOT a.attisdropped AND NOT a.atthasdef`)
    ).rows;

    expect(lists).toStrictEqual([]);
  });

  it("point at no account, lesson, skill or course", () => {
    const names = new Set(schoolModels.map(({ name }) => name));

    const crossing = databaseSchema.models.flatMap((model) =>
      model.fields
        .filter(({ kind, type }) => kind === "object" && names.has(model.name) !== names.has(type))
        .map(({ name }) => `${model.name}.${name}`),
    );

    // An account's sign-in at a school goes with the account, and a school is an organization.
    expect(crossing.toSorted()).toStrictEqual([
      "Organization.school",
      "School.organization",
      "SchoolLogin.user",
      "User.schoolLogins",
    ]);
  });

  it("carry the school in every key between them", async () => {
    const keys = (
      await db.execute<object>(sql`
      SELECT conrelid::regclass::text AS table, conname AS key FROM pg_constraint
      WHERE contype = 'f' AND pg_get_userbyid((SELECT relowner FROM pg_class WHERE oid = confrelid)) = 'zoonk_schools_owner'
        AND NOT (SELECT attnum FROM pg_attribute WHERE attrelid = conrelid AND attname = 'school_id') = ANY (conkey)`)
    ).rows;

    expect(keys).toStrictEqual([]);
  });

  it("are never listed by the staff command line", () => {
    const listed = new Set(describeModels().map(({ name }) => name));

    expect(schoolModels.filter(({ name }) => listed.has(name))).toStrictEqual([]);
  });

  it("have one file that ever becomes their owner", () => {
    const core = resolve(import.meta.dirname, "../..");

    const files = globSync(resolve(core, "**/*.ts")).filter(
      (file) =>
        !file.endsWith(".test.ts") && readFileSync(file, "utf8").includes("zoonk_schools_owner"),
    );

    expect(files.map((file) => basename(file))).toStrictEqual(["as-owner.ts"]);

    const users = globSync(resolve(core, "**/*.ts")).filter(
      (file) => !file.endsWith(".test.ts") && readFileSync(file, "utf8").includes("/as-owner"),
    );

    // Each deletes, and names its school in every statement. A new one is read by a person first.
    expect(users.map((file) => basename(file)).toSorted()).toStrictEqual([
      "delete-closed-school.ts",
      "delete-school.ts",
      "forget-history.ts",
    ]);
  });

  it("are changed by a later migration only as their owner, which it gives back", () => {
    const migrations = globSync(resolve(DATABASE, "migrations/*/migration.sql")).toSorted();
    const first = migrations.findIndex((file) => dirname(file).endsWith("_zoonk_for_schools"));

    expect(first).not.toBe(-1);

    const later = migrations.slice(first + 1);

    const names = closedTables.join("|");
    const touches = new RegExp(`(?:TABLE|INTO|UPDATE|FROM|ON|INDEX)\\s+"?(?:${names})"?\\b`, "iu");

    const wrong = later.filter((file) => {
      const written = readFileSync(file, "utf8");
      const outside = written.replaceAll(/SET ROLE zoonk_schools_owner;.*?RESET ROLE;/gsu, "");
      return touches.test(outside) || outside.includes("SET ROLE");
    });

    expect(wrong).toStrictEqual([]);
  });
});
