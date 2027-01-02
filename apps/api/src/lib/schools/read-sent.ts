import { type SchoolTask, type SentFile } from "@zoonk/core/schools/phone/define-school-task";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";

/** More than one page of a test has boxes. */
const MOST_FILES = 100;

type Sent = { files: SentFile[]; input: unknown };

/** Null for what isn't JSON, which no operation's input is. */
function readJson(text: unknown): unknown {
  try {
    return typeof text === "string" ? JSON.parse(text) : null;
  } catch {
    // The error quotes what was sent, which can be a child's words.
    logWarning("A phone sent a body that isn't JSON");
    return null;
  }
}

/** What the apps record, by the ending of its name. */
const RECORDINGS = { m4a: "audio/mp4", webm: "audio/webm" } as const;

/** An app's generated client calls any file plain bytes, and the name it gave it still says what it is. */
function readType({ name, type }: File): string {
  const [, recording] =
    Object.entries(RECORDINGS).find(([ending]) => name.endsWith(`.${ending}`)) ?? [];

  return type === "application/octet-stream" && recording ? recording : type;
}

async function toSentFile(file: File): Promise<SentFile> {
  return { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name, type: readType(file) };
}

/** A form's `input` as JSON and its files, or null when it isn't one this task takes. */
async function readForm(request: Request, files: NonNullable<SchoolTask["files"]>) {
  const { data: form, error } = await safeAsync(() => request.formData());

  if (error) {
    logWarning("A phone sent a body that isn't a form:", error);
  }

  const sent = form?.getAll("file").filter((one) => one instanceof File) ?? [];

  return !form || sent.length > MOST_FILES || (files === "one" && sent.length !== 1)
    ? null
    : {
        files: await Promise.all(sent.map((file) => toSentFile(file))),
        input: readJson(form.get("input")),
      };
}

/** What a phone sent, not checked yet. Null for a form with the wrong files. */
export async function readSent(request: Request, files: SchoolTask["files"]): Promise<Sent | null> {
  return files
    ? readForm(request, files)
    : { files: [], input: readJson((await request.text()) || "{}") };
}
