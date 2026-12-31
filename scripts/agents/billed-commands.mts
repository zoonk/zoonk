const OWNER_SAID = /(?:^|[\s;&|(])ZOONK_OWNER_SAID=/u;

const VERCEL = String.raw`(?:^|[\s;&|(/])(?:vercel|vc)(?:@[\w.-]+)?`;
const STARTS_WITH_VERCEL = String.raw`(?:^|[;&|(\n])\s*(?:(?:npx|pnpx|pnpm\s+(?:dlx|exec))\s+)?(?:vercel|vc)(?:@[\w.-]+)?`;
const OPTIONS = String.raw`(?:\s+--?[\w-]+(?:[=\s]+(?!(?:deploy|redeploy|sandbox)\b)[^\s;&|]+)?)*`;

const DEPLOYS = [
  new RegExp(String.raw`${VERCEL}${OPTIONS}\s+(?:deploy|redeploy)\b`, "u"),
  // Vercel's CLI deploys the folder when it's given no command.
  new RegExp(
    String.raw`${STARTS_WITH_VERCEL}(?:\s+--(?:prod|prebuilt|yes|force|target)\b[^;&|\n]*)?\s*(?=$|[;&|)\n])`,
    "u",
  ),
  /\bgh\s+workflow\s+run\s+(?:[^;&|\n]*\s)?(?:pr-preview\.yml|["']?PR Preview)/u,
  /\bgh\s+api\b[^;&|\n]*workflows\/pr-preview\.yml\/dispatches/u,
];

const SANDBOXES = [
  new RegExp(
    String.raw`${VERCEL}${OPTIONS}\s+sandbox\s+(?:create|run|exec|sh|ssh|snapshot)\b`,
    "u",
  ),
  /\b(?:npx|pnpx|pnpm\s+(?:dlx|exec))\s+(?:-\S+\s+)*sandbox(?:@\S+)?\s+(?:create|run|exec|sh|ssh)\b/u,
];

const TOOLS = /[Vv]ercel_+(?:create_deployment|create_git_project|create_sandboxes\w*)$/u;

const DEPLOY_REASON =
  "Every Vercel deployment is billed, and agents testing on them once cost more than the live site. Test on `pnpm start`, the same production build. For the owner to try a PR, use `pnpm preview`, which keeps to a limit.";

const SANDBOX_REASON =
  "A Vercel Sandbox is billed while it's up. Run it on this machine, or on GitHub's when this one is busy (.agents/guides/shared-machine.md).";

const WITH_A_YES =
  'If only Vercel can answer the question, ask the owner with what it settles and costs, then put ZOONK_OWNER_SAID="<their words>" before the command.';

/** `code` is the command without its quoted text; `tool` names a connector's tool, which has no command. */
export function billedReason({ code, tool = "" }: { code: string; tool?: string }): string | null {
  if (OWNER_SAID.test(code)) {
    return null;
  }

  if (SANDBOXES.some((pattern) => pattern.test(code)) || /create_sandboxes\w*$/u.test(tool)) {
    return `${SANDBOX_REASON} ${WITH_A_YES}`;
  }

  return DEPLOYS.some((pattern) => pattern.test(code)) || TOOLS.test(tool)
    ? `${DEPLOY_REASON} ${WITH_A_YES}`
    : null;
}
