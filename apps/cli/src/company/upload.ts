import { readFileSync } from "node:fs";
import { basename, extname } from "node:path";
import { getString, isJsonObject } from "../../../../packages/utils/src/json.ts";
import { CliError, usageError } from "../errors.ts";
import { sendRequest } from "../http.ts";
import { COMPANY } from "../program.ts";

const BYTES_PER_MB = 1_048_576;
const PICTURE_MB = 20;
const CLIP_MB = 8;

const TYPES: Readonly<Record<string, { contentType: string; mostMb: number }>> = {
  ".jpeg": { contentType: "image/jpeg", mostMb: PICTURE_MB },
  ".jpg": { contentType: "image/jpeg", mostMb: PICTURE_MB },
  ".mp4": { contentType: "video/mp4", mostMb: CLIP_MB },
  ".png": { contentType: "image/png", mostMb: PICTURE_MB },
  ".webm": { contentType: "video/webm", mostMb: CLIP_MB },
  ".webp": { contentType: "image/webp", mostMb: PICTURE_MB },
};

export const UPLOAD_HELP = `Usage: zoonk brand upload <picture...>
       zoonk brand upload <clip> --still <picture>

Sends real pictures of your product, and answers the id a lesson's screen takes for each:
attachment: { "id": "…", "alt": "what it shows" }. Only your team sees them until a lesson with
them is approved. One nothing uses is deleted in 30 days.

A picture is a JPEG, PNG or WebP of up to ${String(PICTURE_MB)} MB. A clip is an MP4 or WebM of up to 10 seconds and
${String(CLIP_MB)} MB, played without sound, and --still is one whole frame of it:
ffmpeg -i clip.mp4 -ss 2 -frames:v 1 still.png

  --brand <name>                    Which company, when you're in several
`;

type LocalFile = { bytes: Buffer; contentType: string; path: string };

/** A picture alone, or a clip with the still that stands for it. */
export type LocalPicture = { clip?: LocalFile; picture: LocalFile };

function wrongUsage(message: string): CliError {
  return usageError(message, `${COMPANY.command} brand upload`);
}

function readFile(path: string): LocalFile {
  const type = TYPES[extname(path).toLowerCase()];

  if (!type) {
    throw wrongUsage(`${path} isn't a JPEG, PNG, WebP, MP4 or WebM.`);
  }

  const bytes = (() => {
    try {
      return readFileSync(path);
    } catch {
      throw wrongUsage(`Can't read ${path}.`);
    }
  })();

  if (bytes.byteLength > type.mostMb * BYTES_PER_MB) {
    throw wrongUsage(`${path} is over ${String(type.mostMb)} MB.`);
  }

  return { bytes, contentType: type.contentType, path };
}

const isClip = ({ contentType }: LocalFile) => contentType.startsWith("video/");

/** Reads every file before any is sent, so one that can't be used leaves nothing half done. */
export function readPictures({
  files,
  still,
}: {
  files: readonly string[];
  still: string | undefined;
}): LocalPicture[] {
  const read = files.map((path) => readFile(path));
  const [first, ...others] = read;

  if (!first) {
    throw wrongUsage("Say which pictures to send.");
  }

  if (still !== undefined) {
    const picture = readFile(still);

    if (others.length > 0 || !isClip(first) || isClip(picture)) {
      throw wrongUsage("--still goes with one clip, and is a picture.");
    }

    return [{ clip: first, picture }];
  }

  const clip = read.find((file) => isClip(file));

  if (clip) {
    throw wrongUsage(`${clip.path} is a clip. Send it with --still and one of its frames.`);
  }

  return read.map((picture) => ({ picture }));
}

type Post = (path: string, body: Record<string, unknown>) => Promise<Record<string, unknown>>;

/** The address it's sent to opens our storage for one file, so it's never printed. */
async function sendFile({ file, post }: { file: LocalFile; post: Post }): Promise<string> {
  const { bytes, contentType, path } = file;
  const place = await post("/pictures/uploads", { contentType });
  const [url, pathname] = [getString(place, "url"), getString(place, "pathname")];
  const headers = isJsonObject(place.headers) ? place.headers : {};

  if (!url || !pathname) {
    throw new CliError("The server answered with no place to send it to.");
  }

  const sent = await sendRequest(new URL(url), {
    body: new Uint8Array(bytes),
    headers: {
      ...Object.fromEntries(
        Object.keys(headers).flatMap((name) => {
          const value = getString(headers, name);
          return value ? [[name, value]] : [];
        }),
      ),
      "content-type": contentType,
    },
    method: "PUT",
  });

  if (!sent.ok) {
    throw new CliError(`${path} couldn't be sent (HTTP ${String(sent.status)}). Try again.`);
  }

  return pathname;
}

async function uploadPicture({ clip, picture }: LocalPicture, post: Post) {
  const [pathname, clipPathname] = await Promise.all([
    sendFile({ file: picture, post }),
    clip ? sendFile({ file: clip, post }) : undefined,
  ]);

  const added = await post("/pictures", {
    picture: pathname,
    ...(clipPathname && { clip: clipPathname }),
  });

  return { file: basename((clip ?? picture).path), ...added };
}

/** In the order they were named, whichever finishes first. */
export async function uploadPictures({
  files,
  post,
}: {
  files: readonly LocalPicture[];
  post: Post;
}) {
  return { pictures: await Promise.all(files.map((file) => uploadPicture(file, post))) };
}
