"use server";

import { type ChangeAnswer, runChange } from "@/lib/run-change";
import { type BoardPhotos, removeBoardPhoto } from "@zoonk/core/schools/day/board-photos";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export async function removeBoardPhotoAction(
  sent: Unchecked<z.input<typeof removeBoardPhoto.input>>,
): Promise<ChangeAnswer<BoardPhotos>> {
  return runChange(removeBoardPhoto, sent);
}
