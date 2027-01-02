"use server";

import { changeWhoLearnsAlone } from "@zoonk/core/teams/cover/who-learns-alone";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type Input, changeFor } from "./change-for";

export async function changeWhoLearnsAloneAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeWhoLearnsAlone>>,
) {
  return changeFor(changeWhoLearnsAlone, company, input);
}
