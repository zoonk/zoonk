import "server-only";
import { type IconNeed, toIconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { type CountedThings } from "@zoonk/ai/tasks/images/counted-things";
import { type GenerationStatus, db } from "@zoonk/db";
import sharp from "sharp";
import { readStoredFile } from "../../files/read-stored-file";

/** A look a plan gave to a thing, as the icon the library draws once and every lesson shares. */
export function toLookNeeds(looks: readonly string[]): IconNeed[] {
  return [...new Set(looks)].flatMap(
    (look) => toIconNeed({ name: look, searchWords: look.split(" ") }) ?? [],
  );
}

/** Things to count, by the name the library keeps their icon under. */
export function toCounted({ groups, look }: CountedThings): CountedThings {
  return { groups, look: toLookNeeds([look])[0]?.name ?? look };
}

export async function readIconStatuses(names: readonly string[]): Promise<GenerationStatus[]> {
  const icons = await db.query.lessonIcons.findMany({
    columns: { status: true },
    where: { name: { in: [...names] } },
  });

  return icons.map(({ status }) => status);
}

export async function readIconUrls(looks: readonly string[]): Promise<Map<string, string>> {
  const icons = await db.query.lessonIcons.findMany({
    columns: { name: true, url: true },
    where: { name: { in: [...looks] }, status: "completed" },
  });

  return new Map(icons.flatMap(({ name, url }) => (url ? [[name, url] as const] : [])));
}

/** Each look's icon as a PNG, which an SVG can hold. Throws when one isn't drawn, so nothing is left blank. */
export async function readIconFiles(looks: readonly string[]): Promise<Map<string, Uint8Array>> {
  const urls = await readIconUrls(looks);
  const missing = looks.filter((look) => !urls.has(look));

  if (missing.length > 0) {
    throw new Error(`No icon is drawn yet for ${missing.join(", ")}.`);
  }

  const files = await Promise.all(
    Array.from(urls, async ([look, url]) => {
      const { data } = await readStoredFile({ url });
      return [look, new Uint8Array(await sharp(data).png().toBuffer())] as const;
    }),
  );

  return new Map(files);
}
