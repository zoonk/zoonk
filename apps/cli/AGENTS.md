# CLI

Two command lines share this folder's login, credentials and requests (`src/program.ts` says how they differ), each with its own OAuth client and logins:

- **Staff's**, `pnpm zoonk`, runs `src/main.ts` straight from source with Node's type stripping, with no build step. Using it on production data follows [zoonk-staff-data](../../.agents/skills/zoonk-staff-data/SKILL.md).
- **Companies'**, published on npm as `zoonk`, starts at `src/company/main.ts`. Its commands are a group for each product, `zoonk brand` and `zoonk team`, from `src/brand-commands.json` and `src/team-commands.json`. `pnpm openapi:generate` writes both from core's capabilities, so a new command is a new capability there, in the group of each product it names. `pnpm --filter @zoonk/cli build` bundles it to one file in `dist`, since Node runs no TypeScript from `node_modules`, and fails when a staff command got in. To publish, raise `version` in `package.json` and run the `cli.yml` workflow, then ask the owner to approve the version under Staged Packages on npmjs.com: npm keeps it private until then.

- Erasable TypeScript only (no enums, namespaces or parameter properties), and local imports keep their `.ts` extension; `tsconfig.json` enforces both.
- No runtime dependencies: both hold credentials.
- Data commands print only JSON on stdout. Messages and errors go to stderr, with the exit codes `src/help.ts` lists. Never print a token.
- Every request goes through `sendRequest` in `src/http.ts`, which never follows a redirect and never prints a request's own error text: either could carry a token.
- Every read-then-write of a login goes through `changeLogin` in `src/credentials.ts`, one SQLite `BEGIN IMMEDIATE` transaction from the read to the save. A rotated refresh token sent again past the provider's reuse window ends every CLI login of that person; within it, the provider answers with the same new pair. The CLI resends one only within the window the server's last token response gave (`refresh_token_reuse_seconds`).
- The OAuth clients and their scopes live in `src/program.ts`, their endpoint paths in `src/oauth.ts`; the staff routes in `src/args.ts` match the API's `apps/api/src/app/staff` routes.
- Remove a one-time repair in the first PR after it has run.
