# The schools' API

`POST /v1/schools/{operation}` runs what core lists ([schools](../../packages/core/src/schools/AGENTS.md)), and `pnpm openapi:generate` makes `apps/api/contract/schools-openapi.json` from the same list, never by hand. The learners' apps don't load it. An adult sends their Zoonk token and a child or a family `x-zoonk-school-session`: both at once is nobody. A message's link goes in `x-zoonk-message-link` and opens that message alone, whatever session comes with it: what it may do is named in [run-by-message-link.ts](../../packages/core/src/schools/messages/run-by-message-link.ts) and, for what takes a file, [run-phone-link.ts](../../packages/core/src/schools/phone/run-phone-link.ts); it also reads the message aloud (`message-voices`), and anything else is closed to it.

An iPhone leaves out a field that has no value, so the door counts a missing one as `null` wherever its schema takes `null` ([fill-nulls.ts](../../packages/core/src/schools/phone/fill-nulls.ts)). Tests send the same way (`sendToDoor`).

## Versions

An app in a store keeps working while we add an operation, a field to an answer, an optional field to an input or a reason to a refusal. It breaks when an operation, a field or a type goes or is renamed, an input asks for more, a field of an answer becomes nullable, or an answer gets a value or a kind an app has no words for. Add the new one beside the old one, and mark the old one `deprecated` until no build reads it.

- No build of these apps is in a store yet, so anything may still change. Before the first one goes, teach `scripts/deploy/store-contract.mts` to read this contract at its tag, as it reads the learners'.
- A shape two operations share has one name: `.meta({ id })` where core defines it.
- A test sends every operation as every kind of person and reads each answer with the contract, so a new task needs its case in `apps/api/src/app/v1/schools/tasks.test.ts`.
