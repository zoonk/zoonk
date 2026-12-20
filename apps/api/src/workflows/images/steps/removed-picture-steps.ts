import { reopenRemovedPictures } from "@zoonk/core/library/media/removed-pictures";

export async function reopenRemovedPicturesStep(stepIds: string[]): Promise<string[]> {
  "use step";

  return reopenRemovedPictures({ stepIds });
}
