import "server-only";
import { Readable } from "node:stream";
import { text } from "node:stream/consumers";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";
import { type BrandDocumentProblem } from "@zoonk/db/enums";
import { safeAsync } from "@zoonk/utils/error";
import { fetch } from "undici";
import { publicAgentFor } from "../../library/sources/_utils/public-url";
import { type GithubFolder, toGithubFolder } from "./_utils/document-address";
import { type DocumentPage, toTextPage } from "./_utils/document-page";
import { withoutTranslations } from "./_utils/translations";

const DEADLINE_MS = 240_000;
/** Unpacked. A repository past this is mostly pictures or data, and its docs may never come up. */
const MAX_BYTES = 1_000_000_000;
const NOT_FOUND = "404";
const MAX_FILE_BYTES = 1_000_000;
/** What a thousand long pages take. */
const MAX_KEPT_BYTES = 50_000_000;
const TEXT_FILE = /\.(?:md|mdx|markdown|rst|adoc|txt)$/iu;
/** Other people's code and the project's own, kept beside its docs. */
const NOT_DOCS =
  /(?:^|\/)(?:node_modules|vendor|third_party|\.[^/]+|test|tests|__tests__|fixtures)\//iu;
/**
 * The project's own housekeeping, which each package of a repository can have. Below the root,
 * `security.md` is a page about the product, and so is `license-keys.md` anywhere.
 */
const HOUSEKEEPING =
  /(?:^|\/)(?:changelog|code_of_conduct|contributing|contributors)\b[^/]*$|(?:^|\/)license(?:-(?:apache|mit)[^/]*)?\.[^/.]+$|^security\.[^/.]+$/iu;

export type FolderReading =
  | { found: number; pages: DocumentPage[]; status: "read" }
  | { status: Extract<BrandDocumentProblem, "empty" | "notFound" | "tooBig"> };

class TooBigError extends Error {
  override name = "TooBigError";
}

function toFileUrl({ file, folder }: { file: string; folder: GithubFolder }): string {
  const path = file.split("/").map((part) => encodeURIComponent(part));
  return `https://github.com/${folder.owner}/${folder.repo}/blob/${folder.ref}/${path.join("/")}`;
}

/** An archive holds everything under one folder named after the repository and commit. */
function toRepositoryPath(name: string): string {
  return name.split("/").slice(1).join("/");
}

function isDoc({ file, folder }: { file: string; folder: GithubFolder }): boolean {
  const isInside = folder.path === "" || file.startsWith(`${folder.path}/`) || file === folder.path;
  const inside = folder.path === "" ? file : file.slice(folder.path.length);

  return isInside && TEXT_FILE.test(file) && !NOT_DOCS.test(inside) && !HOUSEKEEPING.test(inside);
}

async function readArchive({
  body,
  folder,
  maxPages,
}: {
  body: Readable;
  folder: GithubFolder;
  maxPages: number;
}): Promise<{ found: number; pages: DocumentPage[] }> {
  const { extract } = await import("tar-stream");
  const archive = extract();
  const pages: DocumentPage[] = [];
  let found = 0;
  let kept = 0;
  let unpacked = 0;

  const reading = (async () => {
    for await (const entry of archive) {
      const file = toRepositoryPath(entry.header.name);
      const size = entry.header.size ?? 0;
      unpacked += size;

      if (unpacked > MAX_BYTES) {
        throw new TooBigError("The repository is too big to read.");
      }

      const wanted = entry.header.type === "file" && size <= MAX_FILE_BYTES;

      if (wanted && isDoc({ file, folder })) {
        found += 1;

        const hasRoom = pages.length < maxPages && kept + size <= MAX_KEPT_BYTES;

        const page = hasRoom
          ? toTextPage({
              mimeType: "text/markdown",
              name: file,
              text: await text(entry),
              url: toFileUrl({ file, folder }),
            })
          : null;

        if (page) {
          kept += size;
          pages.push(page);
        }
      }

      entry.resume();
    }
  })();

  await Promise.all([pipeline(body, createGunzip(), archive), reading]);
  return { found, pages };
}

/**
 * The text files of a public repository, or of one folder in it. The whole archive is one request,
 * which GitHub's API limits per hour for everyone on our addresses doesn't count, and it's read as
 * it arrives, so a big one never sits in memory.
 */
export async function readGithubFolder({
  language,
  maxPages,
  url,
}: {
  /** The company's own: a page's translations are left out. */
  language: string;
  maxPages: number;
  url: string;
}): Promise<FolderReading> {
  const folder = toGithubFolder(url);

  if (!folder) {
    return { status: "notFound" };
  }

  const { owner, ref, repo } = folder;
  const address = `https://codeload.github.com/${owner}/${repo}/tar.gz/${encodeURIComponent(ref)}`;

  const response = await fetch(address, {
    dispatcher: publicAgentFor(address),
    redirect: "error",
    signal: AbortSignal.timeout(DEADLINE_MS),
  });

  if (String(response.status) === NOT_FOUND) {
    await response.body?.cancel();
    return { status: "notFound" };
  }

  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(`GitHub answered ${response.status} for a repository's archive`);
  }

  const body = Readable.fromWeb(response.body);
  const { data, error } = await safeAsync(() => readArchive({ body, folder, maxPages }));

  if (error) {
    body.destroy();

    if (error instanceof TooBigError) {
      return { status: "tooBig" };
    }

    throw error;
  }

  const addresses = data.pages.map((page) => page.url);
  const base = toFileUrl({ file: folder.path, folder });
  const kept = new Set(withoutTranslations({ addresses, among: addresses, base, language }));
  const pages = data.pages.filter((page) => kept.has(page.url));
  const found = data.found - (data.pages.length - pages.length);

  return pages.length > 0 ? { found, pages, status: "read" } : { status: "empty" };
}
