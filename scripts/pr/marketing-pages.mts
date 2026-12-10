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

const MARKETING_DIRECTORIES = [
  "apps/main/src/app/[lang]/(home)/",
  "apps/main/src/app/[lang]/pricing/",
  "apps/main/src/components/marketing/",
  "apps/main/src/components/pricing/",
];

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
 * The Features and Solutions pages, the home page and pricing tell visitors what Zoonk does, and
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
    changedPaths.some((path) =>
      MARKETING_DIRECTORIES.some((directory) => path.startsWith(directory)),
    ) ||
    hasFilledSection(body)
  ) {
    return null;
  }

  return 'it adds, changes or removes a feature but changes no marketing page and its body has no "## Marketing pages" section: read the Features and Solutions pages (apps/main/src/components/marketing/pages), the home page and pricing for what this feature changes, update every line and scene it makes untrue or leaves out in this PR, or add the section naming the pages you checked and why none needed a change (zoonk-design, references/marketing-pages.md)';
}
