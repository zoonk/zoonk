"use client";

import { type GiveChoices } from "./give-actions";
import { type FormProps } from "./give-parts";
import { GiveToNew } from "./give-to-new";
import { GiveToThem } from "./give-to-them";

/** Whoever runs it is there alone, so there's nobody to pick. */
function isAlone(choices: GiveChoices | null): boolean {
  const { everyone = null, groups = [] } = choices?.targets ?? {};
  return everyone !== null && everyone <= 1 && groups.length < 2;
}

export function GiveForm(props: FormProps) {
  const { choices, from } = props;
  const isNew = !from.people && !from.group && isAlone(choices);
  const picked = choices?.targets.picked ?? [];

  // Whoever they picked before they left to pay is known once the sheet has read who's there.
  return isNew ? (
    <GiveToNew {...props} />
  ) : (
    <GiveToThem {...props} key={picked.map(({ id }) => id).join(",")} picked={picked} />
  );
}
