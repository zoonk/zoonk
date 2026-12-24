# The schools' API

`POST /v1/schools/{operation}` runs what core lists ([schools](../../packages/core/src/schools/AGENTS.md)), and `pnpm openapi:generate` makes `apps/api/contract/schools-openapi.json` from the same list, never by hand. The learners' apps don't load it. An adult sends their Zoonk token and a child or a family `x-zoonk-school-session`: both at once is nobody.

## Versions

An app in a store keeps working while we add an operation, a field to an answer, an optional field to an input or a reason to a refusal. It breaks when an operation, a field or a type goes or is renamed, an input asks for more, a field of an answer becomes nullable, or an answer gets a value or a kind an app has no words for. Add the new one beside the old one, and mark the old one `deprecated` until no build reads it.

- `scripts/deploy/schools-contract.test.mts` compares the contract with `apps/api/contract/schools-first-version.json`. Until a build of these apps is in a store, a change that breaks it on purpose writes that file again with `node scripts/deploy/schools-contract.mts`.
- A shape two operations share has one name: `.meta({ id })` where core defines it.
- A test sends every operation as every kind of person and reads each answer with the contract, so a new task needs its case in `apps/api/src/app/v1/schools/tasks.test.ts`.
