import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { writeSquint } from "../design/squint.mts";
import { fileName } from "./media.mts";
import { takesScan } from "./scan.mts";
import { type Picture } from "./tile-pairs.mts";

const SHOW_FIRST = ".agents/skills/zoonk-design/references/show-first.md";

export const SCAN = [
  "## First, the scan",
  "",
  `A learner scans a screen before reading it, and a scan takes in shapes, never sentences. So each phone picture comes with a squint copy: the same picture blurred until its body text can't be read. Read \`${SHOW_FIRST}\` (the scan and its rules V1 to V3), then open each phone picture's squint copy before the picture and answer, before any other question:`,
  "",
  "1. **What the eye lands on** first, second and third, named as shapes: a big number, a bar, a row of marks, a button, a block of gray lines. The title alone over lines of one weight, two things competing, or nothing drawn at all is a V1 finding.",
  "2. **Each free line** between the title and the main action, by its words: a sentence, a facts line, a caption, a caveat, a counter or a text link that is no label on a mark, a number, a row or a control. A sentence or a facts line under a row's title or under a number is one. Two or more are a V3 finding.",
  "3. **Each fact that is only written:** a count, a position, a duration, a state or a kind with no mark, number or meter to carry it, a fact both drawn and written, or one written beside the control whose label says it. Each is a V2 finding, and it names the carrier that would have worked.",
  "",
  "What the learner came to read or answer (a lesson's text, a question and its options, a passage, a chat's messages, a marketing page's copy) is content: no free line, and no V2 or V3 finding. A sheet, a dialog or a menu open over a page is the screen. A finding needs the picture to show it: a doubt is none. Where a picture comes with a sketch, the builder drew it before building: what the built screen added to it or lost from it is a finding.",
  "",
  "Every phone picture gets a scan answer, a fine one too, and each V1 to V3 fault is written as a finding as well.",
  "",
];

export const NEW_SCREENS =
  'First set `"new"` in each phone picture\'s scan answer: true when no before picture shows this screen, or this state of it, so the change drew it whole. A before picture of another screen, such as the error this one replaces, shows none of its findings: on a new screen every finding has `"before": false`.';

export const RESCAN = `A fix can add a line, so each phone picture here gets the scan again, on its squint copy first (\`${SHOW_FIRST}\`): what the eye lands on, each free line between the title and the main action, and each fact only written. Write its scan answer anew, with "new" as the read before had it.`;

export const SCAN_ANSWER =
  '`scan.json` is a JSON array with one `{ "file": "<a phone picture as listed above>", "first": "<the shapes the eye lands on first, second and third>", "freeLines": ["<each free line\'s words>"], "new": <true or false> }` for every phone picture; `"file"` may list several pictures of one screen that scan alike.';

export async function squintLines({
  link,
  picture,
  sheet,
}: {
  link: (path: string) => string;
  picture: Picture;
  sheet: string;
}): Promise<string[]> {
  if (!(await takesScan(picture.item, picture.path))) {
    return [];
  }

  const path = join(sheet, "squint", `${fileName(picture.id)}.png`);
  await mkdir(join(sheet, "squint"), { recursive: true });
  await writeSquint(picture.path, path);
  return [`Squint copy, to open first: ![${picture.id}, squinted](${link(path)})`, ""];
}
