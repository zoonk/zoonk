import { fileURLToPath } from "node:url";
import { ROOT_ENTRIES } from "../committed-source.mts";
import { installedSkills } from "../third-party-skills.mts";
import { CODE, type Rule, SERVER_SOURCE, SOURCE, TEST_FILE, UI } from "./shared.mts";

const KNOWN_ROOT = [...ROOT_ENTRIES].map((entry) => RegExp.escape(entry)).join("|");

const EXTERNAL_SKILLS = [
  ...installedSkills(fileURLToPath(new URL("../../..", import.meta.url))),
].map((skill) => RegExp.escape(skill));

const TYPE_SCHEMA_OR_CONSTANT = String.raw`(?:type\s+\w+|\w+Schema|[A-Z][A-Z\d_]*)\b(?:\s+as\s+\w+)?`;
const IMPORT_WITHOUT_MODEL_CALLS = String.raw`(?:import|export)\s+(?:type\b|\{\s*${TYPE_SCHEMA_OR_CONSTANT}(?:\s*,\s*${TYPE_SCHEMA_OR_CONSTANT})*\s*,?\s*\})`;

/** A product window, such as `EXAM_WEEK_DAYS`, says whose week it is and keeps its own constant. */
const DAYS_IN_A_WEEK_NAME = [
  String.raw`\w*(?:DAYS?_(?:(?:PER|IN|OF)_)?(?:A_|THE_|ONE_)?WEEK|[dD]ays?(?:Per|In|Of)?(?:A|The|One)?Week)`,
  String.raw`\w*(?:WEEK_?DAYS?_(?:COUNT|LENGTH|SIZE)|[wW]eek[dD]ays?(?:Count|Length|Size))`,
  String.raw`(?:(?:ONE|NUM|NUMBER_OF|TOTAL)_)?WEEK(?:_?DAYS|_IN_DAYS|_LENGTH|_SIZE)`,
  String.raw`(?:num|numberOf|total)?[wW]eek(?:[dD]ays|InDays|Length|Size)`,
  "ONE_WEEK|oneWeek",
].join("|");

export const ENGINEERING_RULES: Rule[] = [
  {
    blocks: true,
    created: /(?:^|\/)(?:status|decisions?|handoff|brief|notes?)(?:[-_.][\w.-]*)?\.(?:md|txt)$/iu,
    name: "Task notes",
    question:
      "Task notes, status files, briefs and handoffs stay outside the repository: move this file to `~/zoonk-review` or your harness's scratchpad and leave it out of the commit. If it's a product file, give it a name that says what it holds.",
    role: "engineering",
  },
  {
    blocks: true,
    files: new RegExp(`^\\.agents/skills/(?:${EXTERNAL_SKILLS.join("|")})/`, "u"),
    line: /^/u,
    name: "External skill edited",
    question:
      "This skill comes from another repository (`skills-lock.json`), and the next skills update overwrites it. External skills change only through a skills update, which rewrites `skills-lock.json` too: revert the edit and put Zoonk's guidance in our own skill or guide.",
    role: "engineering",
    unless: /^skills-lock\.json$/u,
  },
  {
    blocks: true,
    created: new RegExp(`^(?!(?:${KNOWN_ROOT})(?:/|$))`, "u"),
    name: "New top-level entry",
    question:
      "Put it inside an app, a package or `scripts/`; notes and reports stay outside the repository. If the root really needs it, add it to `ROOT_ENTRIES` in `scripts/verify/committed-source.mts`.",
    role: "engineering",
  },
  {
    blocks: true,
    files:
      /^(?!packages\/utils\/src\/date\.ts$|.*\/ui\/format\/WeekdayNames\.kt$).*\.(?:[cm]?[jt]sx?|kt|swift)$/u,
    line: new RegExp(
      String.raw`^\s*(?:[a-z]+\s+)*(?:const|let|readonly|va[lr])\s+(?:${DAYS_IN_A_WEEK_NAME})(?:\s*:\s*\w+)?\s*=\s*7L?\b`,
      "u",
    ),
    name: "Days in a week defined again",
    question:
      "Import `DAYS_PER_WEEK` (or `MS_PER_WEEK`) from `@zoonk/utils/date`, or `com.zoonk.android.ui.format.DAYS_PER_WEEK` on Android. A product rule that happens to last 7 days is named for its rule, such as `EXAM_WEEK_DAYS`.",
    role: "engineering",
  },
  {
    files: SOURCE,
    line: /^\s*["']use client["']/u,
    name: "Client component",
    question:
      "What here needs the browser (state, an effect, a handler, a browser API)? Keep the page a Server Component and move only that part into a small client leaf.",
    role: "engineering",
  },
  {
    files: SOURCE,
    line: /\buse(?:Layout)?Effect\(/u,
    name: "Effect",
    question:
      "Effects sync with something outside React: a browser API, a non-React widget, a subscription, or work that runs because the screen showed. None is needed for a value computed from props or state (compute it while rendering), state reset when a prop changes (a `key`), a POST, parent `onChange` or chained updates caused by an event (do them in its handler), data the page needs (read it on the server), or an external store (`useSyncExternalStore`). If it stays, does it clean up after itself? (react.dev/learn/you-might-not-need-an-effect)",
    role: "engineering",
  },
  {
    files: SOURCE,
    line: /\bfetch\(|\buse(?:SWR|Query)\(/u,
    name: "Data fetched in the browser",
    question:
      "Could the server read this with the page (a Server Component through @zoonk/core) so it arrives already rendered?",
    role: "engineering",
    side: "client",
  },
  {
    files: SOURCE,
    line: /\buse(?:Memo|Callback)\(|\bmemo\(/u,
    name: "Manual memoization",
    question: "The React Compiler memoizes Main and the API: what does this add that it doesn't?",
    role: "engineering",
  },
  {
    files: SOURCE,
    line: /\b(?:setInterval|setTimeout|addEventListener)\(|new (?:Resize|Intersection|Mutation)Observer\(/u,
    name: "Timer or listener",
    question:
      "Is it removed when the component unmounts or the request ends? One left running leaks memory and keeps firing. Does a poll stop once what it waits for has failed or finished?",
    role: "engineering",
  },
  {
    files: SOURCE,
    line: /\brouter\.refresh\(/u,
    name: "Whole-page refresh",
    question:
      "Does the whole page need to render again, or would the action's own revalidation of what it changed do?",
    role: "engineering",
  },
  {
    files: UI,
    line: /suppressHydrationWarning|\btypeof window\b|\b(?:localStorage|sessionStorage)\b|\bnavigator\./u,
    name: "Server and browser may differ",
    question:
      "Is this read while rendering? The server renders without it (a hydration mismatch or a flash): read it in an event, or on the server.",
    role: "engineering",
  },
  {
    files: SOURCE,
    line: /\bMath\.random\(|\bnew Date\(\)|\bDate\.now\(/u,
    name: "Value that changes each render",
    question:
      "Does a render or a cached function use it? It makes prerendering and caching unstable: cache the work by its inputs, or seed it.",
    role: "engineering",
  },
  {
    created: /\/loading\.tsx$/u,
    files: UI,
    line: /<Suspense\b|fallback=/u,
    name: "Loading state",
    question:
      "Does the static shell paint immediately while content streams behind this fallback? Skeletons are valid on loads and taps; never delay paint to hide them.",
    role: "engineering",
  },
  {
    files: SOURCE,
    line: /["']use cache\b|\bcacheLife\(|\bcacheTag\(/u,
    name: "Cached work",
    question:
      "Does anything inside depend on the learner (session, cookies, headers, their ids)? Then it's `use cache: private` or takes them as arguments. Are Next's default lifetimes enough (no cacheLife), and does a write expire exactly this tag?",
    role: "engineering",
  },
  {
    files: SOURCE,
    line: /\b(?:revalidatePath|revalidateTag|updateTag|refresh)\(/u,
    name: "Cache expiry",
    question: "Does it expire only what this change made stale, for the right learner?",
    role: "engineering",
  },
  {
    files: SOURCE,
    line: /\.findMany\(/u,
    name: "List read",
    question:
      "Is the result bounded (`take`, a page size), filtered and counted in SQL rather than in JavaScript afterward, and read once per request, not once per item in a loop?",
    role: "engineering",
  },
  {
    files: SERVER_SOURCE,
    line: /\bdistinct:\s*[["']/u,
    name: "In-memory distinct",
    question:
      "Prisma reads every matching row and keeps one per key in memory (its SQL has no DISTINCT or LIMIT). Can those rows grow with a learner's history or the catalog? Then group in SQL: `groupBy`, or `DISTINCT ON` in a `$queryRaw` template.",
    role: "engineering",
  },
  {
    files: SERVER_SOURCE,
    line: /\.map\(async\b|\bfor await\b/u,
    name: "Work per item",
    question:
      "Does each item read or write the database or call a service? Then it's one round trip per item (N+1): read them all in one query, or say why the count stays small.",
    role: "engineering",
  },
  {
    files: SERVER_SOURCE,
    // `maxRetries`, `RetryableError` and retry packages fail lint (`zoonk/no-custom-retry`); these are the loops and wrappers only a reader can tell apart.
    line: /\b[A-Z_]*(?:RETRIES|ATTEMPTS)\b|\w*[Rr]etry(?!After|able)\w*\s*[(<]|\bfor\s*\(\s*let\s+\w*[Aa]ttempt|\bwhile\s*\([^)]*\b\w*[Aa]ttempt/u,
    name: "Custom retry",
    question:
      "A Workflow step already retries a thrown error 3 times, and an AI call gets the AI SDK's retries and the Gateway's fallback models. What concrete failure do those defaults miss? If none, let the step throw (root `AGENTS.md`); if one, say it beside the code.",
    role: "engineering",
    side: "server",
  },
  {
    files: SERVER_SOURCE,
    line: /(?<![.\w])after\((?!(?:async\s*)?\(\)\s*=>\s*track[A-Z]\w*\()/u,
    name: "Work after the response",
    question:
      "Work in `after()` isn't retried and is lost when it fails. Does it reach a model or start work a write owes? That's a follow-up (`oweFollowUps`) an API workflow runs; only analytics, refreshes without AI and an interactive stream's save stay here (root `AGENTS.md`).",
    role: "engineering",
  },
  {
    files: /^(?:packages\/core\/src|apps\/api\/src\/(?:app|lib))\/(?!.*\.test\.)(?!.*_test-utils)/u,
    line: new RegExp(String.raw`^(?!\s*${IMPORT_WITHOUT_MODEL_CALLS}).*["']@zoonk/ai/tasks/`, "u"),
    name: "Model task in reach of a request",
    question:
      "Which request or step reaches this model call, and which claim admits it before it runs, on every path to it (the learner's allowance, the guests' budget, a per-item cap)? Only an API workflow step, one model call each, or an interactive call may run it (root `AGENTS.md`); otherwise the request answers with a run to wait on, or the write owes a follow-up.",
    role: "engineering",
  },
  {
    files:
      /^apps\/api\/src\/workflows\/(?!.*\.test\.)(?!.*_test-utils)(?:.*\/steps\/|.*-step\.ts$)/u,
    line: /\bawait\b|^\s*["']use step["']/u,
    name: "Workflow step",
    question:
      "How many model calls does it make, counting those inside the core function it runs? A retry repeats every call before the one that failed, so one paid call per step, and a failure no retry fixes is recorded instead of thrown (root `AGENTS.md`).",
    role: "engineering",
  },
  {
    files:
      /^(?:apps\/(?:main|schools|sites)|packages\/(?:editor|learner-web))\/src\/(?!.*\.test\.)(?!.*_test-utils)/u,
    line: /(?<!function\s)\bpostAsLearner\(/u,
    name: "API work started by a learner's app",
    question:
      "Is this the whole operation forwarded to its API endpoint? The app never starts API work after its own core call; work a write owes is a core follow-up.",
    role: "engineering",
  },
  {
    files: SOURCE,
    line: /\$transaction\(/u,
    name: "Transaction",
    question:
      "Must everything inside commit together, and is it short (no network or model calls inside)?",
    role: "engineering",
  },
  {
    files: /(?:^|\/)migrations\/.*\.sql$/u,
    line: /\b(?:DROP (?:TABLE|COLUMN)|SET NOT NULL|RENAME|ALTER COLUMN .* TYPE)\b|NOT NULL(?!.*DEFAULT)|CREATE (?:UNIQUE )?INDEX (?!CONCURRENTLY)/iu,
    name: "Migration",
    question:
      "Is it safe on production data while the old code still runs (existing rows, locks on large tables, deploy order)? Put any owner step in the PR's migration guide.",
    role: "engineering",
  },
  {
    files: /(?:^|\/)package\.json$/u,
    line: /^\s*"[@\w./-]+":\s*"(?:catalog:|workspace:|[~^]?\d)/u,
    name: "Dependency",
    question:
      "Is it needed (could existing code or an installed dependency do it)? Is it the latest stable, maintained, without install scripts? `pnpm audit --prod` must not gain an advisory.",
    role: "security",
  },
  {
    files: TEST_FILE,
    line: /^\s*(?:(?:it|test)(?:\.(?:each|only|skip|todo|concurrent|fails|for))*\s*[(<]|@Test\b|func test[A-Z_])/u,
    name: "New test",
    question:
      "When it fails, what goes wrong for a learner (lost data or progress, a wrong charge or access, unadmitted AI spend, another learner's data, a broken contract or gate), and does no test already fail for it? Is this the lowest layer that owns the decision? With no answer, add a row to the test that covers the behavior, or run it once and leave it out (the keep bar, `.agents/skills/zoonk-testing/SKILL.md`).",
    role: "engineering",
  },
  {
    files: CODE,
    line: /\b(?:oxlint|eslint)-disable|@ts-(?:ignore|expect-error|nocheck)|\bas unknown as\b|:\s*any\b|\.(?:skip|todo|fixme)\(/u,
    name: "Rule or test turned off",
    question:
      "Did the code try to satisfy the rule, the type or the test first? Say what made it impossible. A `-- reason` beside the line counts only when it is specific and true.",
    role: "engineering",
  },
  {
    files: /^(?!.*generated).*\.(?:mts|tsx?|swift|kts?|prisma)$/u,
    // Tool directives (lint, type and formatter suppressions) answer to "Rule or test turned off".
    line: /^\s*(?:\/\/|\/\*|\{\/\*)(?!\s*(?:oxlint-|eslint-|@ts-|oxfmt-|prettier-|swiftlint:))|\S\s+\/\/\s/u,
    name: "Comment",
    question:
      "Does it say what the code can't: a constraint from something we can't change, a product rule the code would look wrong without, or a contract callers rely on? Otherwise delete it, or rename, extract or simplify until the code says it (`.agents/guides/comments.md`).",
    role: "engineering",
  },
];
