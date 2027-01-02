import { type IconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import {
  readIconStatuses,
  readIconUrls,
  toLookNeeds,
} from "@zoonk/core/library/icons/icon-pictures";
import { listCountedLooks } from "@zoonk/core/library/media/lesson-looks";

export async function listCountedLooksStep(lessonId: string): Promise<IconNeed[]> {
  "use step";

  return toLookNeeds(await listCountedLooks(lessonId));
}

/** The icons of a class's figures, in the order it shows them. */
export async function readClassIconsStep(
  looks: string[],
): Promise<{ look: string; url: string }[]> {
  "use step";

  const needs = looks.flatMap((look) => toLookNeeds([look]).map(({ name }) => ({ look, name })));
  const urls = await readIconUrls(needs.map(({ name }) => name));

  return needs.flatMap(({ look, name }) => {
    const url = urls.get(name);
    return url ? [{ look, url }] : [];
  });
}

export async function toLookNeedsStep(looks: string[]): Promise<IconNeed[]> {
  "use step";
  return toLookNeeds(looks);
}

export async function areIconsDrawnStep(names: string[]): Promise<boolean> {
  "use step";

  const statuses = await readIconStatuses(names);
  return !statuses.includes("running");
}
