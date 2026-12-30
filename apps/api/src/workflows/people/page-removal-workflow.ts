import {
  blankRemovedPictures,
  dropPictureCopies,
  endPageRemoval,
  listOwedPageRemovals,
} from "@zoonk/core/people/publish/page-removal";
import { sleep } from "workflow";
import { startOnce } from "../_shared/run-token";

async function blankRemovedPicturesStep(id: string) {
  "use step";
  await blankRemovedPictures(id);
}

async function dropPictureCopiesStep(id: string) {
  "use step";
  await dropPictureCopies(id);
}

async function endPageRemovalStep(id: string) {
  "use step";
  await endPageRemoval(id);
}

async function listOwedPageRemovalsStep() {
  "use step";
  return listOwedPageRemovals();
}

async function pageRemovalWorkflow(id: string) {
  "use workflow";

  await blankRemovedPicturesStep(id);

  // Vercel says a changed file can be read as it was for a minute. We still read one after 96 seconds,
  // and a copy dropped before that was made again from it. So most go soon, and the rest later.
  await sleep("90s");
  await dropPictureCopiesStep(id);
  await sleep("10m");
  await dropPictureCopiesStep(id);
  await endPageRemovalStep(id);
}

export function startPageRemoval(id: string) {
  return startOnce(pageRemovalWorkflow, [id], `page-removal:${id}`);
}

export async function startOwedPageRemovals(): Promise<number> {
  const ids = await listOwedPageRemovalsStep();
  await Promise.all(ids.map((id) => startPageRemoval(id)));

  return ids.length;
}
