import { expect, test } from "vitest";
import {
  type WorkflowRun,
  blogPostRoutesOf,
  blogPreviewLinks,
  blogPreviewUrlOf,
  previewRunOf,
} from "./blog-preview.mts";

function previewRun(overrides: Partial<WorkflowRun> = {}): WorkflowRun {
  return {
    conclusion: "success",
    createdAt: "2026-12-07T21:28:40Z",
    databaseId: 100,
    event: "workflow_dispatch",
    name: "PR Preview",
    status: "completed",
    ...overrides,
  };
}

test("only added, edited or renamed blog post pages yield routes to preview", () => {
  expect(
    blogPostRoutesOf([
      { path: "apps/blog/src/app/(post)/2026/zoonk-2-8/page.mdx", status: "added" },
      { path: "apps/blog/src/app/(post)/2026/zoonk-2-7/page.tsx", status: "modified" },
      { path: "apps/blog/src/app/(post)/(featured)/2026/launch/page.ts", status: "renamed" },
      { path: "apps/blog/src/app/(post)/2026/draft-jsx/page.jsx", status: "added" },
      { path: "apps/blog/src/app/(post)/2026/draft-js/page.js", status: "added" },
      { path: "apps/blog/src/app/(post)/2026/old-post/page.mdx", status: "removed" },
      { path: "apps/blog/src/app/(post)/layout.tsx", status: "modified" },
      { path: "apps/blog/src/app/(post)/2026/zoonk-2-8/opengraph-image.png", status: "added" },
      { path: "apps/blog/src/app/posts.json", status: "modified" },
    ]),
  ).toStrictEqual([
    "/2026/zoonk-2-8",
    "/2026/zoonk-2-7",
    "/2026/launch",
    "/2026/draft-jsx",
    "/2026/draft-js",
  ]);
});

test("only workflow_dispatch PR Preview runs count, preferring active runs over older results", () => {
  const cleanup = previewRun({ databaseId: 90, event: "pull_request" });
  const ci = previewRun({ databaseId: 91, event: "pull_request", name: "Code Quality" });

  expect(previewRunOf([cleanup, ci])).toStrictEqual({ id: null, status: "missing" });

  const failed = previewRun({
    conclusion: "failure",
    createdAt: "2026-12-07T21:20:00Z",
    databaseId: 101,
  });

  const passed = previewRun({
    conclusion: "success",
    createdAt: "2026-12-07T21:28:40Z",
    databaseId: 102,
  });

  const running = previewRun({
    conclusion: null,
    createdAt: "2026-12-07T21:30:00Z",
    databaseId: 103,
    status: "in_progress",
  });

  const cancelled = previewRun({ conclusion: "cancelled", databaseId: 104 });

  expect(previewRunOf([failed, passed])).toStrictEqual({ id: 102, status: "passed" });
  expect(previewRunOf([passed, failed, running])).toStrictEqual({ id: 103, status: "running" });
  expect(previewRunOf([failed])).toStrictEqual({ id: 101, status: "failed" });
  expect(previewRunOf([cancelled])).toStrictEqual({ id: 104, status: "failed" });
});

test("blogPreviewUrlOf reads the deployed blog preview origin from the PR Preview log", () => {
  const log = [
    "preview\tDeploy the blog\t2026-12-07T21:30:46.075Z blog: https://zoonk-blog-70jg3uyi6-zoonk.vercel.app",
    "preview\tDeploy apps\t2026-12-07T21:31:00.000Z main: https://zoonk-pr-4006-zoonk.vercel.app",
  ].join("\n");

  expect(blogPreviewUrlOf(log)).toBe("https://zoonk-blog-70jg3uyi6-zoonk.vercel.app");
  expect(blogPreviewUrlOf("main: https://zoonk-pr-4006-zoonk.vercel.app\n")).toBeNull();
});

test("blogPreviewLinks reads clickable Vercel blog preview links and ignores code, comments and other hosts", () => {
  const body = [
    "- Bare: https://zoonk-blog-70jg3uyi6-zoonk.vercel.app/2026/zoonk-2-8",
    "- Markdown: [Read](https://zoonk-blog-nxzh1p9em-zoonk.vercel.app/2026/zoonk-2-6/)",
    "- Autolink: <https://zoonk-blog-abc123-zoonk.vercel.app/2026/zoonk-2-5?ref=pr>",
    '- HTML: <a href="https://zoonk-blog-html12-zoonk.vercel.app/2026/zoonk-2-3">Read</a>',
    "- Reference: [Post][preview]",
    "- Code: `https://zoonk-blog-ignored-zoonk.vercel.app/2026/code`",
    "- Other hosts: https://blog.zoonk.com/2026/zoonk-2-8 https://zoonk-pr-42-zoonk.vercel.app/2026/zoonk-2-8 https://zoonk-blog.vercel.app/2026/zoonk-2-8 http://zoonk-blog-insecure-zoonk.vercel.app/2026/zoonk-2-8",
    '<!-- <a href="https://zoonk-blog-comment-zoonk.vercel.app/2026/comment">Hidden</a> -->',
    "```md",
    "https://zoonk-blog-fence-zoonk.vercel.app/2026/fence",
    "```",
    "",
    "[preview]: https://zoonk-blog-ref123-zoonk.vercel.app/2026/zoonk-2-4",
  ].join("\n");

  expect(blogPreviewLinks(body).map((url) => url.href)).toStrictEqual([
    "https://zoonk-blog-70jg3uyi6-zoonk.vercel.app/2026/zoonk-2-8",
    "https://zoonk-blog-nxzh1p9em-zoonk.vercel.app/2026/zoonk-2-6/",
    "https://zoonk-blog-abc123-zoonk.vercel.app/2026/zoonk-2-5?ref=pr",
    "https://zoonk-blog-html12-zoonk.vercel.app/2026/zoonk-2-3",
    "https://zoonk-blog-ref123-zoonk.vercel.app/2026/zoonk-2-4",
  ]);
});
