import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
// oxlint-disable-next-line import/consistent-type-specifier-style -- `mdast` is types only: Node's type stripping keeps an import of inline type specifiers, which then fails to load.
import type { Nodes } from "mdast";

/** GitHub titles a revert `Revert "<title>"`. */
const FEAT_SCOPE = /^(?:Revert ")*feat\((?<scope>[^)]*)\)!?:/u;

const NO_LEARNER_SCOPES = new Set([
  "admin",
  "agents",
  "blog",
  "ci",
  "cli",
  "deps",
  "evals",
  "mailbox",
  "playground",
  "repo",
  "tooling",
]);

/** Each marketing page's entry point (home, features and tools, solutions, pricing, the catalog) and the files that hold what it says and shows. */
const MARKETING_CONTENT = [
  "apps/main/src/app/[lang]/(home)/",
  "apps/main/src/app/[lang]/features/",
  "apps/main/src/app/[lang]/solutions/",
  "apps/main/src/app/[lang]/pricing/",
  "apps/main/src/app/[lang]/(courses)/",
  "apps/main/src/components/marketing/",
  "apps/main/src/components/pricing/",
  "apps/main/src/components/catalog-site/",
  "apps/main/src/components/tools/tool-heroes.tsx",
  "apps/main/src/lib/public/examples/",
  "apps/brands/src/app/",
  "apps/brands/src/components/",
  "apps/schools/src/app/[lang]/(site)/",
  "apps/schools/src/components/site/",
  // The pages' pictures. GitHub lists a PR's first 3,000 files by name, so a PR that retakes them
  // all may list nothing after them.
  "apps/main/public/marketing/",
  "apps/main/src/lib/public/marketing-pages.ts",
  // The App Store and Google Play listings' words.
  "apps/apple/store-listing/",
  "apps/android/store-listing/",
];

/** The header's menus and the phone's sheet, which every page draws: changing them changes no page's content. */
const SHARED_CHROME = new Set([
  "apps/main/src/components/marketing/marketing-menu-data.ts",
  "apps/main/src/components/marketing/marketing-menus.tsx",
  "apps/main/src/components/marketing/marketing-sheet.tsx",
]);

const TEST_FILE = /\.test\.[cm]?[jt]sx?$/u;

function changesMarketingContent(path: string): boolean {
  return (
    MARKETING_CONTENT.some((content) => path.startsWith(content)) &&
    !SHARED_CHROME.has(path) &&
    !TEST_FILE.test(path)
  );
}

const SECTION = "marketing pages";

function text(node: Nodes): string {
  if (node.type === "html") {
    return "";
  }

  if ("value" in node) {
    return node.value;
  }

  return "children" in node ? node.children.map((child) => text(child)).join("") : "";
}

function hasFilledSection(body: string): boolean {
  const nodes = fromMarkdown(body, {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  }).children;

  const start = nodes.findIndex(
    (node) => node.type === "heading" && text(node).trim().toLowerCase() === SECTION,
  );

  const heading = nodes[start];

  if (heading?.type !== "heading") {
    return false;
  }

  const end = nodes.findIndex(
    (node, index) => index > start && node.type === "heading" && node.depth <= heading.depth,
  );

  return nodes
    .slice(start + 1, end === -1 ? undefined : end)
    .some((node) => node.type !== "heading" && text(node).trim() !== "");
}

/**
 * The Features and Solutions pages, the tools, the home page, pricing and the catalog tell visitors what Zoonk does, and
 * nothing else reminds anyone to change them when the product does. So a feature PR in a scope
 * learners meet, or a revert of one, either changes the marketing pages or says in a "## Marketing
 * pages" section which page it checked and why none needed a change (zoonk-design,
 * references/marketing-pages.md).
 */
export function marketingPagesProblem({
  body,
  changedPaths,
  title,
}: {
  body: string;
  changedPaths: string[];
  title: string;
}): string | null {
  const scope = FEAT_SCOPE.exec(title)?.groups?.scope;

  if (
    scope === undefined ||
    NO_LEARNER_SCOPES.has(scope) ||
    changedPaths.some((path) => changesMarketingContent(path)) ||
    hasFilledSection(body)
  ) {
    return null;
  }

  return 'it adds, changes or removes a feature but changes no marketing page and its body has no "## Marketing pages" section: read the Features and Solutions pages (apps/main/src/components/marketing/pages), the home page, pricing, the tools (apps/main/src/components/tools) and the course catalog (apps/main/src/components/catalog-site) for what this feature changes, update every line and scene it makes untrue or leaves out in this PR, or add the section naming the pages you checked and why none needed a change (zoonk-design, references/marketing-pages.md)';
}
