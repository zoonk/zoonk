import { createHmac } from "node:crypto";
import { Client } from "pg";

const APP_ROLE = "zoonk_service";

/** A developer's own server lets its owner in without a password, and the service the same way. */
const PASSWORDLESS_HOSTS = new Set(["127.0.0.1", "[::1]", "localhost"]);

function servicePassword(owner: URL): string {
  if (!owner.password && !PASSWORDLESS_HOSTS.has(owner.hostname)) {
    throw new Error("The database owner needs a password");
  }

  return createHmac("sha256", decodeURIComponent(owner.password))
    .update("zoonk-service")
    .digest("hex");
}

export function asAppRole(url: string): string {
  const next = new URL(url);

  if (next.username !== APP_ROLE) {
    next.password = servicePassword(next);
    next.username = APP_ROLE;
  }

  return next.href;
}

/** Lookup tables have school policies too. The service can use them before it knows the school. */
const GRANTS = `
  DO $setup$
  DECLARE
    target RECORD;
  BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${APP_ROLE}') THEN
      BEGIN
        EXECUTE format('CREATE ROLE ${APP_ROLE} LOGIN NOBYPASSRLS PASSWORD %L', current_setting('app.service_password'));
      EXCEPTION WHEN duplicate_object OR unique_violation THEN
        NULL;
      END;
    ELSIF current_setting('app.rotate_password') = 'on' THEN
      EXECUTE format('ALTER ROLE ${APP_ROLE} PASSWORD %L', current_setting('app.service_password'));
    END IF;
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = '${APP_ROLE}' AND
        (NOT rolcanlogin OR rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication)) THEN
      RAISE EXCEPTION 'The service login must have ordinary privileges';
    END IF;
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO ${APP_ROLE}', current_database());
    GRANT USAGE ON SCHEMA public TO ${APP_ROLE};
    IF NOT pg_has_role('${APP_ROLE}', 'zoonk_schools', 'SET')
       OR NOT pg_has_role('${APP_ROLE}', 'zoonk_schools_owner', 'SET') THEN
      GRANT zoonk_schools, zoonk_schools_owner TO ${APP_ROLE} WITH INHERIT FALSE, SET TRUE;
    END IF;

    FOR target IN
      SELECT c.oid::regclass AS name, c.relrowsecurity
      FROM pg_class c
      WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v')
        AND c.relowner = current_user::regrole AND c.relname <> '_prisma_migrations'
        AND NOT EXISTS (SELECT FROM pg_depend WHERE objid = c.oid AND deptype = 'e')
    LOOP
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %s TO ${APP_ROLE}', target.name);
      IF target.relrowsecurity AND target.name::text IN (
        'official_schools', 'schools', 'school_admissions', 'school_agreements', 'school_logins', 'school_keys',
        'school_sessions', 'school_dues', 'school_town_asks', 'lesson_pins', 'organization_contracts', 'contract_payments', 'certificates'
      ) AND NOT EXISTS (
        SELECT FROM pg_policy WHERE polrelid = target.name AND polname = 'service_lookup'
      ) THEN
        EXECUTE format('CREATE POLICY service_lookup ON %s TO ${APP_ROLE} USING (true) WITH CHECK (true)', target.name);
      END IF;
    END LOOP;

    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${APP_ROLE};
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${APP_ROLE};
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${APP_ROLE};
  END $setup$;

  SET LOCAL ROLE zoonk_schools_owner;
  GRANT EXECUTE ON FUNCTION move_school_skill(UUID, UUID) TO ${APP_ROLE};
  GRANT EXECUTE ON FUNCTION find_schools_with_address(TEXT) TO ${APP_ROLE};
  GRANT EXECUTE ON FUNCTION find_schools_with_student_email(TEXT) TO ${APP_ROLE};
  GRANT EXECUTE ON FUNCTION find_schools_asking(UUID) TO ${APP_ROLE};
  RESET ROLE;

  DO $$ BEGIN
    IF pg_has_role('${APP_ROLE}', 'zoonk_schools_owner', 'USAGE') OR pg_has_role('${APP_ROLE}', 'zoonk_schools', 'USAGE') OR
       EXISTS (SELECT FROM pg_class WHERE relowner = 'zoonk_schools_owner'::regrole
      AND relkind IN ('r', 'p') AND has_table_privilege('${APP_ROLE}', oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')) THEN
      RAISE EXCEPTION 'The service login has direct access to school records';
    END IF;
  END $$;
`;

async function grantAccess({ client, owner, test }: { client: Client; owner: URL; test: boolean }) {
  await client.query("BEGIN");

  try {
    await client.query(
      "SELECT set_config('app.service_password', $1, true), set_config('app.rotate_password', $2, true)",
      [servicePassword(owner), test ? "off" : "on"],
    );

    await client.query(GRANTS);

    if (test) {
      await client.query(`DO $$ BEGIN
        IF NOT has_parameter_privilege('${APP_ROLE}', 'deadlock_timeout', 'SET') THEN
          GRANT SET ON PARAMETER deadlock_timeout TO ${APP_ROLE};
        END IF;
      END $$`);
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

export async function giveDatabaseToAppRole({
  url,
  test,
}: {
  url: string;
  test: boolean;
}): Promise<void> {
  const owner = new URL(url);

  if (!test) {
    owner.searchParams.set("sslmode", "verify-full");
  }

  const client = new Client({ connectionString: owner.href });
  await client.connect();

  try {
    await grantAccess({ client, owner, test });
  } finally {
    await client.end();
  }
}
