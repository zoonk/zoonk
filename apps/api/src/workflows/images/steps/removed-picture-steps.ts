import {
  markUnfinishedRedraws,
  reopenRemovedPictures,
} from "@zoonk/core/library/media/removed-pictures";

export async function reopenRemovedPicturesStep(stepIds: string[]): Promise<string[]> {
  "use step";

  return reopenRemovedPictures({ stepIds });
}

export async function markUnfinishedRedrawsStep(stepIds: string[]): Promise<number> {
  "use step";

  return markUnfinishedRedraws(stepIds);
}
