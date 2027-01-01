import { isPlainObject } from "./json";

/**
 * A spoken answer is stored only when the learner disputes its verdict and agrees to send it, in
 * `audio/<userId>/`, until 90 days after the dispute or until the account is deleted.
 */
export const PRIVATE_FILE_FOLDERS = ["audio", "images", "sources"] as const;

type PrivateFileFolder = (typeof PRIVATE_FILE_FOLDERS)[number];

function getUserFolder({ folder, userId }: { folder: PrivateFileFolder; userId: string }) {
  return `${folder}/${userId}/`;
}

export function getSourceUploadFolder(userId: string): string {
  return getUserFolder({ folder: "sources", userId });
}

const FILE_EXTENSION = /\.[\dA-Za-z]{1,10}$/u;

/**
 * The file's name stays out of the path: Blob's SDK misreads a path that isn't ASCII when it signs an
 * upload (https://github.com/vercel/storage/issues/1101). A new id names each file, and the extension
 * tells Blob its type. Apple and Android build the same path.
 */
export function getSourceUploadPathname({
  fileName,
  userId,
}: {
  fileName: string;
  userId: string;
}): string {
  const extension = FILE_EXTENSION.exec(fileName.trim())?.[0].toLowerCase() ?? "";

  return `${getSourceUploadFolder(userId)}${crypto.randomUUID()}${extension}`;
}

export function getPrivateImageFolder(userId: string): string {
  return getUserFolder({ folder: "images", userId });
}

export function getPrivateAudioFolder(userId: string): string {
  return getUserFolder({ folder: "audio", userId });
}

/** Anywhere in `audio/`, whoever's folder it is. */
export function isPrivateAudioPath(pathname: string): boolean {
  return pathname.startsWith("audio/");
}

export function getUserBlobFolders(userId: string): string[] {
  return PRIVATE_FILE_FOLDERS.map((folder) => getUserFolder({ folder, userId }));
}

/**
 * Blob's SDK puts a pathname into a URL unescaped, and URL parsing reads `\` as `/`, `%2e` as `.` and
 * `..` as the parent, cuts at `?` or `#` and drops tabs. Only a pathname the URL keeps as written
 * names the file we checked.
 */
function isReadAsWritten(pathname: string) {
  const parsed = new URL(`https://blob.invalid/${pathname}`).pathname;

  return !pathname.includes("%") && decodeURIComponent(parsed) === `/${pathname}`;
}

/** Directly inside the folder; a name can't climb out of it. */
export function isFileInFolder({ folder, pathname }: { folder: string; pathname: string }) {
  const fileName = pathname.slice(folder.length);

  return (
    pathname.startsWith(folder) &&
    fileName.length > 0 &&
    !fileName.includes("/") &&
    isReadAsWritten(pathname)
  );
}

export function isOwnPrivateFile({ pathname, userId }: { pathname: string; userId: string }) {
  return getUserBlobFolders(userId).some((folder) => isFileInFolder({ folder, pathname }));
}

const PRIVATE_BLOB_HOST_SUFFIX = ".private.blob.vercel-storage.com";

export function getPrivateBlobPathname(url: string): string | null {
  if (!URL.canParse(url)) {
    return null;
  }

  const { hostname, pathname } = new URL(url);

  return hostname.endsWith(PRIVATE_BLOB_HOST_SUFFIX) ? decodeURIComponent(pathname.slice(1)) : null;
}

/** On main's own origin, so the browser sends the session cookie with an image request. */
export const OWN_FILES_WEB_PATH = "/api/files";

const OWN_FILES_API_PATH = "/v1/files/";

/** A media element can't send the API's bearer token, so the page reads its own origin's route. */
export function toWebOwnFileUrl(url: string): string {
  if (!URL.canParse(url)) {
    return url;
  }

  const { pathname } = new URL(url);

  return pathname.startsWith(OWN_FILES_API_PATH)
    ? `${OWN_FILES_WEB_PATH}/${pathname.slice(OWN_FILES_API_PATH.length)}`
    : url;
}

/** A private Blob URL only opens with the store's credentials, so it goes through `baseUrl`. */
export function toOwnFileUrl({ baseUrl, url }: { baseUrl: string; url: string }): string {
  const pathname = getPrivateBlobPathname(url);

  if (!pathname) {
    return url;
  }

  return `${baseUrl}/${pathname
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/")}`;
}

/**
 * Whether only a signed-in browser opens it, by either of its addresses. An image optimizer has no
 * session, so a page asks for it as it is.
 */
export function isPrivateFileUrl(url: string): boolean {
  return getPrivateBlobPathname(url) !== null || url.startsWith(`${OWN_FILES_WEB_PATH}/`);
}

/** Keys whose values are stored files a learner opens: pictures, clips and the recordings they sent. */
const FILE_URL_KEYS = new Set([
  "audioUrl",
  "image",
  "imageUrl",
  "logo",
  "reasonAudioUrl",
  "recordingUrl",
  "thumbnailUrl",
]);

/** Pictures by what they belong to, such as a question's options. */
const PICTURE_MAP_KEYS = new Set(["optionPictures"]);

function rewriteFile(
  file: Record<string, unknown>,
  toUrl: (url: string) => string,
): Record<string, unknown> {
  const rewritten = rewriteFileObject(file, toUrl);
  return typeof file.url === "string" ? { ...rewritten, url: toUrl(file.url) } : rewritten;
}

const FILE_KEYS = new Set(["clip", "cover", "image"]);

function rewriteFileObject(
  value: Record<string, unknown>,
  toUrl: (url: string) => string,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]): [string, unknown] => {
      if (typeof entry === "string" && FILE_URL_KEYS.has(key)) {
        return [key, toUrl(entry)];
      }

      if (FILE_KEYS.has(key) && isPlainObject(entry)) {
        return [key, rewriteFile(entry, toUrl)];
      }

      if (PICTURE_MAP_KEYS.has(key) && isPlainObject(entry)) {
        return [
          key,
          Object.fromEntries(
            Object.entries(entry).map(([id, picture]) => [
              id,
              isPlainObject(picture) ? rewriteFile(picture, toUrl) : picture,
            ]),
          ),
        ];
      }

      return [key, withFileUrls(entry, toUrl)];
    }),
  );
}

/**
 * Rewrites every stored file a body nests, at the keys that hold one, with `toUrl`, which turns a
 * stored address into one its reader can open, such as the owner file route of the API or of Main.
 * Everything else is left as it was.
 */
export function withFileUrls(value: unknown, toUrl: (url: string) => string): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => withFileUrls(item, toUrl));
  }

  return isPlainObject(value) ? rewriteFileObject(value, toUrl) : value;
}
