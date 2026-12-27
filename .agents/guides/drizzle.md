# Drizzle queries

Use these conventions wherever the database is queried: core capabilities, Admin, authentication, scripts and test fixtures. Query style doesn't change who owns a read or who may make it.

We're on Drizzle 1's release candidate, newer than most models' training: check `packages/db/node_modules/drizzle-orm/**/*.d.ts` before writing something unfamiliar. `packages/db/src/index.ts` lists our helpers and the operators; import both from `@zoonk/db`.

## Reading

- `db.query.goals.findMany({ columns, with, where, orderBy, limit })` loads a row and its relations in one statement. It returns a table's own columns by default; use `columns` only to leave out large ones the caller doesn't need, such as a step's or item's `content` and an attempt's `answer`.
- On a GET path, read a row once and pass it on: each helper's own read of the same row is another query.
- **A missing row is `undefined`, never `null`.** `row === null` compiles and is never true: write `!row`. A row that must exist: `.then(foundRow)`, which throws.
- **Every filter value must be defined.** `undefined` type-checks and throws when it runs, as an empty `OR: []` does. Leave an optional condition out (`...(goalId && { goalId })`), and return early for a list of your own that's empty. A value that may be null is `sameAs(value)`.
- `{ plan: { goalId } }` means a related row matches, `{ plan: true }` that one exists, `{ plan: false }` that none does. An empty `{}` is dropped, so it means nothing.
- A filter to share is an object that `satisfies Filter<"goals">`, or a function returning one.
- **A sort by several columns is a list,** `orderBy: (row) => [asc(row.createdAt), asc(row.id)]`: an object sorts by its keys' order, which a lint fix would change. End a sort with a unique column when a limit follows it.
- A condition Drizzle's filters don't have goes in `RAW: (row) => sql`…``, and one on a value inside a JSON column in `RAW: (row) => jsonAt(row.content, ["select"]).eq(value)`.

## Writing, counting and grouping

- `matching.goals({ … })` turns the same filter into a condition for `update`, `delete`, `select` and `db.$count`. It refuses a filter with no condition, so a write never reaches every row by accident.
- A write that must change one row ends in `.returning().then(foundRow)`. To claim something once, put what makes it claimable in the write's own filter and read what came back.
- **A query starts when it's awaited, or when `.then()` is called on it.** Use `tx` inside the transaction callback. Await locks and dependent writes in order. Independent queries in a `Promise.all` travel together and PostgreSQL runs them in submission order. `db.transaction(run, { timeoutMs })`: PostgreSQL ends one that runs past its limit (5 s), and it wrote nothing. Queries submitted after it ends are refused.
- **`.values([])` throws, and so does a `.set()` whose values are all `undefined`:** check first. A counter is `sql`${tables.plans.version} + 1``.
- An upsert that must not change an existing row is `.onConflictDoNothing()`, which returns nothing for it: read the row after.

## Raw SQL

`(await db.execute<{ id: string }>(sql`…`)).rows`. Values become parameters; a varying table or column name is `sql.identifier(name)`. **A list is `ANY(${sql.param([...ids])}::uuid[])`:** written plainly, it expands to `($1, $2)`.

Types come from the tables: a row is `Goal`, exported from `packages/db/src/index.ts`. For the tables and migrations, follow the [database package](../../packages/db/AGENTS.md).
