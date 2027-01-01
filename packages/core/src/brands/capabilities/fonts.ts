import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { fetchDocument } from "../../library/sources/fetch-document";
import { addFontFor } from "../look/add-font";
import { claimLookWork } from "../look/claim-look-work";
import { type CompanyFont } from "../look/draw-look";
import { MOST_FONT_BYTES, MOST_FONT_FILES } from "../look/font-limits";
import { type CapabilityRefusal, defineCapability } from "./define-capability";

/** Someone's AI waits for the answer. */
const DEADLINE_MS = 20_000;
const LONGEST_NAME = 60;
/** Past what we keep, so a file that's too big is told apart from one that didn't open. */
const MOST_READ_BYTES = 2_000_000;

const isSecure = ({ protocol }: URL) => protocol === "https:";

const KILOBYTES = 1000;

const PROBLEMS = {
  tooBig: `is over ${MOST_FONT_BYTES / KILOBYTES} KB, too much for a phone. Send a woff2, or one with only the letters the page uses.`,
  unreachable:
    "didn't open. It has to be https, open without a login, and the file itself, not a page or a stylesheet that names it.",
  unreadable: "isn't a typeface we can read. Send a woff2, woff, ttf or otf.",
} as const;

function refuse(url: string, problem: keyof typeof PROBLEMS): CapabilityRefusal {
  return { message: `${url} ${PROBLEMS[problem]}`, status: "invalid" };
}

export const fontSchema = z.object({
  id: uuidSchema().meta({ description: "What look takes as fontId, in text and in title" }),
  name: z.string(),
  weights: z
    .array(z.object({ from: z.int(), to: z.int() }))
    .meta({ description: "One for each file. A file that varies goes from one weight to another" }),
});

export function toToldFont({ files, id, name }: CompanyFont): z.infer<typeof fontSchema> {
  return { id, name, weights: files.map(({ weights }) => weights) };
}

/** The address can hold a key to the file, so it's never logged. */
async function readFile(url: string): Promise<{ bytes: Uint8Array | null; url: string }> {
  if (!URL.canParse(url) || !isSecure(new URL(url))) {
    return { bytes: null, url };
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- Whoever sent the address hears it.
  const { data } = await safeAsync(() =>
    fetchDocument(url, {
      allowRedirect: isSecure,
      deadlineMs: DEADLINE_MS,
      maxBytes: MOST_READ_BYTES,
    }),
  );

  return { bytes: data?.bytes ?? null, url };
}

export const attachFont = defineCapability({
  command: "fonts attach",
  description:
    "Keeps a typeface of the company's for its page, by the id it answers. Send every file of one typeface together, such as its regular and its bold one: a file sent later is another typeface. Only send one the company may use on a website. Nobody outside its team sees it until a look that names it is approved: BrandSite's look, in propose_changes. get_company lists the ones it already has.",
  effect: "propose",
  input: z.strictObject({
    name: z
      .string()
      .trim()
      .min(1)
      .max(LONGEST_NAME)
      .meta({ description: "What the company calls it, such as Newsreader" }),
    urls: z
      .array(z.string())
      .min(1)
      .max(MOST_FONT_FILES)
      .meta({
        description: `The https address of each file: woff2, woff, ttf or otf, ${MOST_FONT_BYTES / KILOBYTES} KB at most`,
      }),
  }),
  method: "POST",
  name: "attach_font",
  open: true,
  output: fontSchema,
  path: "/fonts",
  reachesOut: true,
  role: "member",
  run: async ({ organizationId }, { name, urls }) => {
    if (!(await claimLookWork(organizationId, "font"))) {
      return {
        message: "This company sent as many typefaces as it can in a day. Try again tomorrow.",
        status: "invalid",
      };
    }

    const files = await Promise.all([...new Set(urls)].map((url) => readFile(url)));
    const missing = files.find(({ bytes }) => bytes === null);

    if (missing) {
      return refuse(missing.url, "unreachable");
    }

    const added = await addFontFor(organizationId, {
      files: files.flatMap(({ bytes }) => (bytes ? [{ bytes }] : [])),
      name,
    });

    if (added.status === "added") {
      return { data: toToldFont(added.font), status: "ok" };
    }

    const [first] = added.status === "refused" ? added.problems : [];

    return first
      ? refuse(files[first.file]?.url ?? "", first.problem)
      : { message: `Send ${MOST_FONT_FILES} files at most.`, status: "invalid" };
  },
  summary: "Keep a typeface for your page",
  title: "Attach a typeface",
});
