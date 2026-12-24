import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import { z } from "zod";
// oxlint-disable-next-line import/consistent-type-specifier-style -- `mdast` is types only: Node's type stripping keeps an import of inline type specifiers, which then fails to load.
import type { Nodes } from "mdast";

const prFileSchema = z.object({ path: z.string(), status: z.string() });

type PrFile = z.infer<typeof prFileSchema>;

export type WorkflowRun = {
  conclusion: string | null;
  createdAt: string;
  databaseId: number;
  event: string;
  name: string;
  status: string;
};

type PreviewStatus = "failed" | "missing" | "passed" | "running";

type PreviewRun = { id: number | null; status: PreviewStatus };

export type BlogPreview = { status: PreviewStatus; url: string | null };

const PREVIEW_WORKFLOW = "PR Preview";

const BLOG_POST_PAGE =
  /^apps\/blog\/src\/app\/\(post\)\/(?<segments>.+)\/page\.(?:js|jsx|mdx|ts|tsx)$/u;

const BLOG_PREVIEW_LOG_URL =
  /(?:^|\s)blog: (?<url>https:\/\/zoonk-blog-[a-z0-9-]+\.vercel\.app)(?:\s|$)/giu;

const VERCEL_BLOG_PREVIEW_HOST = /^zoonk-blog-[a-z0-9-]+\.vercel\.app$/u;

const HTML_COMMENT = /<!--[^]*?-->/gu;

const HTML_ANCHOR_HREF =
  /<a\b[^>]*\bhref\s*=\s*(?:"(?<dq>[^"]+)"|'(?<sq>[^']+)'|(?<uq>[^\s"'=<>`]+))/giu;

const PREVIEW_LOG_MAX_BUFFER = 10 * 1024 * 1024;

function blogPostRoutesOf(files: PrFile[]): string[] {
  const routes = files.flatMap((file) => {
    if (file.status === "removed") {
      return [];
    }

    const segments = BLOG_POST_PAGE.exec(file.path)?.groups?.segments;

    if (!segments) {
      return [];
    }

    const route = segments
      .split("/")
      .filter((segment) => segment !== "" && !/^\(.+\)$/u.test(segment))
      .join("/");

    return route === "" ? [] : [`/${route}`];
  });

  return [...new Set(routes)];
}

// Closing a PR also runs PR Preview on `pull_request` for cleanup, so only `workflow_dispatch` runs deploy a preview.
function previewRunOf(runs: WorkflowRun[]): PreviewRun {
  const previews = runs.filter(
    (run) => run.name === PREVIEW_WORKFLOW && run.event === "workflow_dispatch",
  );

  const running = previews
    .filter((run) => run.status !== "completed")
    .toSorted((left, right) => right.createdAt.localeCompare(left.createdAt))
    .at(0);

  if (running) {
    return { id: running.databaseId, status: "running" };
  }

  const latest = previews
    .toSorted((left, right) => right.createdAt.localeCompare(left.createdAt))
    .at(0);

  if (!latest) {
    return { id: null, status: "missing" };
  }

  return { id: latest.databaseId, status: latest.conclusion === "success" ? "passed" : "failed" };
}

function blogPreviewUrlOf(log: string): string | null {
  const url = [...log.matchAll(BLOG_PREVIEW_LOG_URL)].at(-1)?.groups?.url;
  return url ? new URL(url).origin : null;
}

const FILES_PER_PAGE = 100;

/** Pages side by side: read one after another, a PR of 3,000 files takes 15 seconds. */
async function readFiles({
  count,
  gh,
  number,
  repository,
}: {
  count: number;
  gh: (args: string[]) => Promise<string>;
  number: number;
  repository: string;
}): Promise<PrFile[]> {
  const pages = await Promise.all(
    Array.from({ length: Math.ceil(count / FILES_PER_PAGE) }, (_, index) =>
      gh([
        "api",
        `repos/${repository}/pulls/${number}/files?per_page=${FILES_PER_PAGE}&page=${index + 1}`,
        "--jq",
        "[.[] | {path: .filename, status}]",
      ]),
    ),
  );

  return pages.flatMap((page) => z.array(prFileSchema).parse(JSON.parse(page)));
}

export type FileFacts = { blogPosts: string[]; blogPreview: BlogPreview; changedPaths: string[] };

export async function readFileFacts({
  changedFiles,
  gh,
  number,
  repository,
  runs,
}: {
  changedFiles: number;
  gh: (args: string[], options?: { maxBuffer?: number }) => Promise<string>;
  number: number;
  repository: string;
  runs: WorkflowRun[];
}): Promise<FileFacts> {
  const files = await readFiles({ count: changedFiles, gh, number, repository });

  const blogPosts = blogPostRoutesOf(files);
  const preview = previewRunOf(runs);

  // Run logs can be transiently unavailable or expire after 90 days; returning null lets status fail closed with retry/redeploy guidance instead of crashing.
  const url =
    blogPosts.length > 0 && preview.status === "passed" && preview.id !== null
      ? blogPreviewUrlOf(
          await gh(["run", "view", String(preview.id), "--repo", repository, "--log"], {
            maxBuffer: PREVIEW_LOG_MAX_BUFFER,
          }).catch(() => ""),
        )
      : null;

  return {
    blogPosts,
    blogPreview: { status: preview.status, url },
    changedPaths: files.map((file) => file.path),
  };
}

function collectDefinitions(node: Nodes): [string, string][] {
  if (node.type === "definition") {
    return [[node.identifier.toLowerCase(), node.url]];
  }

  return "children" in node ? node.children.flatMap((child) => collectDefinitions(child)) : [];
}

function htmlLinks(html: string): string[] {
  const withoutComments = html.replaceAll(HTML_COMMENT, "");

  return [...withoutComments.matchAll(HTML_ANCHOR_HREF)].flatMap((match) => {
    const href = match.groups?.dq ?? match.groups?.sq ?? match.groups?.uq;
    return href ? [href] : [];
  });
}

function collectLinks({
  definitions,
  node,
}: {
  definitions: Map<string, string>;
  node: Nodes;
}): string[] {
  if (node.type === "link") {
    return [node.url];
  }

  if (node.type === "linkReference") {
    const url = definitions.get(node.identifier.toLowerCase());
    return url ? [url] : [];
  }

  if (node.type === "html") {
    return htmlLinks(node.value);
  }

  return "children" in node
    ? node.children.flatMap((child) => collectLinks({ definitions, node: child }))
    : [];
}

function parseUrl(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

function normalizeRoute(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/u, "");
  return trimmed === "" ? "/" : trimmed;
}

function blogPreviewLinks(body: string): URL[] {
  const tree = fromMarkdown(body, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
  const definitions = new Map(collectDefinitions(tree));

  return collectLinks({ definitions, node: tree })
    .map((raw) => parseUrl(raw))
    .filter(
      (url): url is URL =>
        url !== null && url.protocol === "https:" && VERCEL_BLOG_PREVIEW_HOST.test(url.hostname),
    );
}

function listRoutes(routes: string[]): string {
  return routes.map((route) => `\`${route}\``).join(", ");
}

function missingPreviewRoutes({
  expectedOrigin,
  links,
  routes,
}: {
  expectedOrigin: string | null;
  links: URL[];
  routes: string[];
}): string[] {
  return routes.filter(
    (route) =>
      !links.some(
        (link) =>
          (expectedOrigin === null || link.origin === expectedOrigin) &&
          normalizeRoute(link.pathname) === route,
      ),
  );
}

export function blogPreviewProblem({
  blogPosts,
  blogPreview,
  body,
}: {
  blogPosts: string[];
  blogPreview: BlogPreview;
  body: string;
}): string | null {
  if (blogPosts.length === 0 || blogPreview.status === "running") {
    return null;
  }

  const links = blogPreviewLinks(body);

  const missingAny = missingPreviewRoutes({ expectedOrigin: null, links, routes: blogPosts });

  if (blogPreview.status === "failed") {
    return `its latest PR Preview on this commit didn't succeed, so ${listRoutes(blogPosts)} has no live preview for this commit: investigate the failed PR Preview run, run \`pnpm preview\`, and link the post on the new preview in the PR body`;
  }

  if (blogPreview.status === "missing") {
    if (missingAny.length === 0) {
      return `its blog preview link for ${listRoutes(blogPosts)} is from an earlier commit (no PR Preview has deployed this commit): run \`pnpm preview\` and update the link in the PR body`;
    }

    return `it adds or edits a blog post (${listRoutes(missingAny)}), but its body doesn't link the post on a Vercel blog preview: run \`pnpm preview\` and link it in the PR body`;
  }

  if (blogPreview.url === null) {
    return `PR Preview succeeded on this commit, but its blog preview URL couldn't be read from the run log: retry \`pnpm pr:status\`, or run \`pnpm preview\` if the log expired and link ${listRoutes(blogPosts)} on the new preview in the PR body`;
  }

  const missingCurrent = missingPreviewRoutes({
    expectedOrigin: blogPreview.url,
    links,
    routes: blogPosts,
  });

  if (missingCurrent.length === 0) {
    return null;
  }

  const expectedLinks = missingCurrent.map((route) => `${blogPreview.url}${route}`).join(", ");

  if (missingAny.length === 0) {
    return `its blog preview link points at an older preview instead of this commit's PR Preview: update the PR body to link ${expectedLinks} (or run \`pnpm preview\` to deploy a new one)`;
  }

  return `it adds or edits a blog post (${listRoutes(missingCurrent)}), and PR Preview deployed this commit, but its body doesn't link the post: add ${expectedLinks} to the PR body (or run \`pnpm preview\` to deploy a new one)`;
}
