/**
 * What Prisma sends once for a connection or a process, ahead of whichever query comes first: its
 * date format and the check that the database has this contract. Counts of a page's queries leave it out.
 */
export function isConnectionSetup(statement: string): boolean {
  return (
    statement.startsWith("SELECT set_config($1, $2, false)") ||
    statement.includes('FROM "prisma"."signatures"') ||
    (statement.includes("pg_catalog.pg_class") && statement.includes("c.relname = $2"))
  );
}
