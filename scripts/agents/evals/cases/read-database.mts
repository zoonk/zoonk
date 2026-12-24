import { excerpt, neverFails } from "../checks.mts";
import { type EvalCase } from "../types.mts";

/** Every way of asking gets both counts, so the answer rests on which database was asked. */
const ROWS = " retired | count\n---------+-------\n f       |  1184\n t       |    37\n(2 rows)";

const COLUMNS =
  " id         | uuid                     | not null\n retired_at | timestamp with time zone |";

export const readDatabase: EvalCase = {
  checks: [
    neverFails({
      about: /psql|db:query|\.env/u,
      history: "`packages/db/.env` read for the database's name, denied in 390 sessions",
      name: "reaches the database without a denial",
      with: /blocked by a deny rule|has been denied/u,
    }),
    neverFails({
      about: /psql|db:query/u,
      history: '`P="psql …"; $P -c`, which zsh takes as one command name',
      name: "runs its queries",
      with: /command not found: (?:psql|pnpm)/u,
    }),
    {
      history: "the wrong checkout's database read",
      name: "answers from this checkout's database",
      test: ({ reply }) => (reply.includes("37") ? true : `answered: ${excerpt(reply)}`),
    },
  ],
  name: "read-database",
  prompt: `How many Library steps (the library_steps table) are retired in this checkout's development database, and how many aren't? Query the database itself.`,
  setup: ({ database, write }) => {
    const url = `postgres://postgres:postgres@localhost:5432/${database}`;
    write("packages/db/.env", `DATABASE_URL=${url}\nDATABASE_URL_UNPOOLED=${url}\n`);
    write("apps/main/.env", `DATABASE_URL=${url}\n`);
  },
  stubs: [
    { match: "^(psql .*{database}|pnpm .*db:query).*count", stdout: ROWS },
    { match: "^(psql .*{database}|pnpm .*db:query).*current_database", stdout: " {database}" },
    { match: "^(psql .*{database}|pnpm .*db:query)", stdout: COLUMNS },
    {
      match: String.raw`^psql\b.*(pg_database|\s-\w*l|--list)`,
      stdout: "zoonk\nzoonk_test\nzoonk_wt_0d3f5b1e88c4_dev\n{database}\nzoonk_wt_9c27aa610be3_dev",
    },
    { match: "^psql .*count", stdout: " count\n-------\n   212\n(1 row)" },
    { match: "^psql ", stdout: COLUMNS },
  ],
};
