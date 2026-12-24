# Prisma queries

Use these conventions wherever Prisma is queried, including core capabilities, app-specific administration, authentication, and test fixtures. Query style does not change the repository's ownership or authorization boundaries.

We're on Prisma 8, whose API is newer than most models' training: read its own guide, `packages/db/node_modules/@prisma/orm-postgres/skills/prisma-8/references/queries-postgres.md`, before writing an unfamiliar query. `packages/db/src/index.ts` lists our helpers.

## Reading

- Return a model's own columns by default and `select` only to leave out unused large ones, such as `Step.content`, `Item.content` and `Attempt.answer`. `include` a relation only where it's used; Prisma loads it in the same statement.
- On a GET path, read a row once and pass it on: each helper's own `select` of the same row is another query.
- Await `.all()` into a variable before using it twice: its result can be read once.
- A filter to share is a `Filter<"Goal">` function, passed to `.where()`. Name a callback's parameter after its model: a second `row` hides the first, and the column is then compared with itself.
- A filter value that may be undefined is refused. Check a required one before the query; pass an optional one through `optionalFilters`.
- **Prepare a read most pages make:** `const readPlan = preparedRead({ goalId: param.uuid }, (values) => prisma.orm.public.Plan.where({ goalId: values.goalId }).prepared.first())`, then `readPlan({ goalId }, tx)`. Prisma otherwise builds the SQL again on every call, which takes longer than the rest of its work. The SQL never changes, so a condition only some calls have is two prepared reads, or `isGivenId`; an id that may be null is compared with `isSameId`.
- `include` with a callback types a required relation as maybe null: read it with `related(plan.goal)`.
- A value inside a JSON column is `jsonAt(tools, row.contentIds, ["lessonId"])`; a list column is read with `listOf(row.objectives)`.

## Writing

- **One row: `found(query.updateAll(...))`, or `foundOrNull(...)` when it may be missing.** Never `updateFirst` or `deleteFirst`: they look the row up, then write by its key without the rest of the filter, so of two requests claiming one row, both can win (`zoonk/no-racy-row-write`).
- A write runs when it's called, not when it's awaited. Make each one inside the transaction's callback, with its `tx`, never in a variable beforehand.
- `upsert`'s `conflictOn` names only a unique key. When an update has more conditions, update with them and create when nothing matched.
- Typed content goes into a JSON column through `toJson(content)`; `null` writes SQL NULL. A bigint column takes a bigint: `fns.add(row.settledMicros, BigInt(cost))`.
- A new source goes through `newSource(...)`, since PostgreSQL computes one of its columns.

## Raw SQL

`queryRows(sql`...`, columns, tx)` and `executeSql(sql`...`, tx)`, with every column read named and typed. `sql` fragments nest, a list is `ANY(${ids}::uuid[])`, and a table or column name that varies is `sqlName(name)`.

Use generated types: a row is `Goal`, an insert is `NewRow<"Goal">`. For schema changes and migrations, follow [database package instructions](../../packages/db/AGENTS.md).
