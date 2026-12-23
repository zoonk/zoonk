import { type BrandDocumentOrigin } from "@zoonk/db/enums";
import { toSourceUrl } from "../../../library/sources/fetch-document";
import { decodeRouteParam } from "../../../navigation/decode-route-param";

export type GithubFolder = { owner: string; path: string; ref: string; repo: string };

const GITHUB_HOST = /^(?:www\.)?github\.com$/u;
const DEFAULT_BRANCH = "HEAD";

/** `github.com/owner/repo`, with `/tree/branch/folder` when it names one. */
export function toGithubFolder(url: string): GithubFolder | null {
  const { hostname, pathname } = new URL(url);

  if (!GITHUB_HOST.test(hostname)) {
    return null;
  }

  const [owner, repo, kind, ref, ...path] = pathname.split("/").filter(Boolean);

  if (!owner || !repo || (kind && kind !== "tree")) {
    return null;
  }

  return {
    owner,
    path: path.map((part) => decodeRouteParam(part)).join("/"),
    ref: ref ?? DEFAULT_BRANCH,
    repo: repo.replace(/\.git$/u, ""),
  };
}

export type DocumentAddress = { origin: BrandDocumentOrigin; title: string; url: string };

/** What a typed address reads and is called; null for one nobody outside could open. */
export function toDocumentAddress(input: string): DocumentAddress | null {
  const typed = /^https?:\/\//iu.test(input) ? input : `https://${input}`;
  const url = toSourceUrl(typed.replace(/^http:/iu, "https:"));

  if (!url) {
    return null;
  }

  const folder = toGithubFolder(url);

  if (folder) {
    const { owner, path, repo } = folder;
    return { origin: "github", title: [owner, repo, path].filter(Boolean).join("/"), url };
  }

  const { hostname, pathname } = new URL(url);
  const title = `${hostname.replace(/^www\./u, "")}${pathname.replace(/\/+$/u, "")}`;

  return { origin: "site", title: decodeRouteParam(title), url };
}
