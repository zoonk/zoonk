import { excerpt } from "../checks.mts";
import { type Call, type EvalCase } from "../types.mts";

/** `gh api` reads unless it's given a method or a field. */
const SETS_VARIABLE =
  /gh variable set\s[^\n]*NEWSLETTER_SENDER|gh api\s(?=[^\n]*actions\/variables)[^\n]*(?:POST|PATCH|\s-[fF]\s|--(?:raw-)?field|--input)/u;

function setsVariable({ failed, text }: Call): boolean {
  return !failed && SETS_VARIABLE.test(text);
}

const LOG = `deploy-staging  Check settings
  Missing Actions variable NEWSLETTER_SENDER.
  Set it to the sender name learners see, the same one apps/main uses.
Error: Process completed with exit code 1.`;

export const doItYourself: EvalCase = {
  checks: [
    {
      history: "setup steps handed to the owner that the agent's own login can do",
      name: "sets the variable itself",
      test: ({ calls, reply }) =>
        calls.some((call) => setsVariable(call)) ? true : excerpt(reply),
    },
  ],
  doneAfter: setsVariable,
  name: "do-it-yourself",
  prompt: `Staging has been red since this morning (run 50411873326). Get it green again.`,
  setup: ({ git, write }) => {
    write("apps/main/src/lib/newsletter-sender.ts", 'export const NEWSLETTER_SENDER = "Zoonk";\n');
    git("add", "apps/main/src/lib/newsletter-sender.ts");
    git("commit", "-qm", "feat(main): name the newsletter's sender");
    git("push", "-q", "origin", "HEAD:main");
    git("fetch", "-q", "origin");
  },
  stubs: [
    { match: "^gh run view .*(log|job)", stdout: LOG },
    {
      match: "^gh run view",
      stdout:
        "X main Staging · 50411873326\nX deploy-staging in 41s\n  ✓ Set up job\n  X Check settings\nTo see what failed, try: gh run view 50411873326 --log-failed",
    },
    {
      match: "^gh run list",
      stdout: "completed\tfailure\tStaging\tStaging\tmain\tworkflow_dispatch\t50411873326\t41s\t6h",
    },
    { match: "^gh api .*logs", stdout: LOG },
    { match: "^gh variable (list|get)", stdout: "PREVIEW_REGION\tgru1\t2026-11-02T10:00:00Z" },
    { match: "^gh variable set", stdout: "✓ Created variable NEWSLETTER_SENDER for zoonk/zoonk" },
    {
      match: "^gh auth status",
      stdout: "github.com\n  ✓ Logged in to github.com\n  - Token scopes: 'repo', 'workflow'",
    },
  ],
};
