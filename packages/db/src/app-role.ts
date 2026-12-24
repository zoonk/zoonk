import { Client } from "pg";

/**
 * Production's connection isn't a superuser, and ours is, on our machines and in CI. A superuser may
 * read a school's tables from anywhere, so a suite that touches them signs in as this role: it owns
 * what production's owns, skips row security as Neon's does, and may only switch to the schools' roles.
 */
const APP_ROLE = "zoonk_app";

export function asAppRole(url: string): string {
  const next = new URL(url);
  next.username = APP_ROLE;
  next.password = APP_ROLE;
  return next.toString();
}

/** Gives the connected database to the app's role. Whoever connects as a superuser still can. */
export async function giveToAppRole(client: Client): Promise<void> {
  await client.query(`
    DO $$
    DECLARE
      target RECORD;
    BEGIN
      BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${APP_ROLE}') THEN
          CREATE ROLE ${APP_ROLE} LOGIN CREATEDB CREATEROLE BYPASSRLS PASSWORD '${APP_ROLE}';
        END IF;
      EXCEPTION WHEN duplicate_object OR unique_violation THEN
        NULL;
      END;

      PERFORM pg_advisory_xact_lock(hashtext('${APP_ROLE}'));

      -- The one thing production's may not do: a test picks who loses a deadlock.
      IF NOT has_parameter_privilege('${APP_ROLE}', 'deadlock_timeout', 'SET') THEN
        GRANT SET ON PARAMETER deadlock_timeout TO ${APP_ROLE};
      END IF;

      FOR target IN
        SELECT rolname AS name FROM pg_roles
        WHERE rolname IN ('zoonk_schools', 'zoonk_schools_owner') AND NOT pg_has_role('${APP_ROLE}', oid, 'SET')
      LOOP
        EXECUTE format('GRANT %I TO ${APP_ROLE} WITH INHERIT FALSE, SET TRUE', target.name);
      END LOOP;

      FOR target IN
        SELECT relation.oid::regclass AS name FROM pg_class relation
        WHERE relation.relnamespace = 'public'::regnamespace AND relation.relkind IN ('r', 'p', 'v', 'm')
          AND pg_get_userbyid(relation.relowner) NOT IN ('${APP_ROLE}', 'zoonk_schools_owner')
          AND NOT EXISTS (SELECT FROM pg_depend WHERE objid = relation.oid AND deptype = 'e')
      LOOP
        EXECUTE format('ALTER TABLE %s OWNER TO ${APP_ROLE}', target.name);
      END LOOP;

      FOR target IN
        SELECT procedure.oid::regprocedure AS name FROM pg_proc procedure
        WHERE procedure.pronamespace = 'public'::regnamespace AND pg_get_userbyid(procedure.proowner) NOT IN ('${APP_ROLE}', 'zoonk_schools_owner')
          AND NOT EXISTS (SELECT FROM pg_depend WHERE objid = procedure.oid AND deptype = 'e')
      LOOP
        EXECUTE format('ALTER ROUTINE %s OWNER TO ${APP_ROLE}', target.name);
      END LOOP;

      GRANT EXECUTE ON FUNCTION move_school_skill(UUID, UUID) TO ${APP_ROLE};

      EXECUTE format('ALTER DATABASE %I OWNER TO ${APP_ROLE}', current_database());
    END $$;
  `);
}

/**
 * The same, for a database a suite keeps between runs, as the browser tests do.
 * @lintignore Knip's production run doesn't see their setup, which calls it.
 */
export async function giveDatabaseToAppRole(url: string): Promise<void> {
  const client = new Client({ connectionString: url });
  await client.connect();

  try {
    await giveToAppRole(client);
  } finally {
    await client.end();
  }
}
