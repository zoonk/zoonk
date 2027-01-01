"use client";

import { EVERYONE } from "@/lib/give-paths";
import { type GiveChoices } from "./give-actions";
import { type FormProps } from "./give-parts";
import { GiveToNew } from "./give-to-new";
import { GiveToThem } from "./give-to-them";

/** Whoever runs it is there alone, so there's nobody to pick. */
function isAlone(choices: GiveChoices | null): boolean {
  const { everyone = null, groups = [] } = choices?.targets ?? {};
  return everyone !== null && everyone <= 1 && groups.length < 2;
}

/** Null when they picked nobody before, or none of them is there anymore. */
function findPicked(to: readonly string[], targets: GiveChoices["targets"] | undefined) {
  if (!targets) {
    return null;
  }

  const picked = {
    everyone: targets.everyone !== null && to.includes(EVERYONE),
    groupIds: targets.groups.flatMap(({ id }) => (to.includes(id) ? [id] : [])),
    people: targets.picked,
  };

  return picked.everyone || picked.groupIds.length + picked.people.length > 0 ? picked : null;
}

export function GiveForm({
  to,
  ...form
}: FormProps & {
  /** Whom they picked before they left to pay. */
  to: readonly string[];
}) {
  const { choices, from } = form;
  const isNew = !from.people && !from.group && isAlone(choices);
  const picked = findPicked(to, choices?.targets);

  // They're known once the sheet has read who's there, which starts the form with them.
  return isNew ? (
    <GiveToNew {...form} />
  ) : (
    <GiveToThem key={picked ? "picked" : "asked"} picked={picked} {...form} />
  );
}
