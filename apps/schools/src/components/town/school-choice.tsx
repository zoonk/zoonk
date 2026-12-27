"use client";

import { type TownChoices } from "@zoonk/core/schools/town/find-schools";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

export type SchoolChoice = TownChoices["schools"][number];

/** One the town may add, or ask for because somebody opened it already. */
export const canPick = ({ state }: SchoolChoice) => state === "free" || state === "opened";

/** Why one can't be ticked, in the words of whoever is ticking. */
function useTakenWords() {
  const t = useExtracted();

  return {
    asked: t({
      description: "[town-school] The town asked this school to join.",
      message: "Asked",
    }),
    elsewhere: t({
      description: "[town-school] This school is in another town or group's list.",
      message: "In another network",
    }),
    here: t({ description: "[town-school] The school is in this town already.", message: "Added" }),
    saidNo: t({
      description: "[town-school] The school was asked to join the town and said no.",
      message: "Said no",
    }),
  };
}

export function TickRow({
  children,
  isOn,
  onChange,
}: {
  children: React.ReactNode;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}) {
  return (
    <label className={cn(LIST_ROW_INTERACTIVE_CLASS, "cursor-pointer")}>
      <Checkbox checked={isOn} className="self-center" onCheckedChange={onChange} />
      <ListRowBody>{children}</ListRowBody>
    </label>
  );
}

export function SchoolChoiceRow({
  isOn,
  onChange,
  school,
  withTown,
}: {
  isOn: boolean;
  onChange: (isOn: boolean) => void;
  school: SchoolChoice;
  /** Among schools of many towns, where each one is. */
  withTown: boolean;
}) {
  const t = useExtracted();
  const taken = useTakenWords();
  const { isPublic, name, state, town } = school;

  const about = [
    withTown && town,
    withTown && isPublic === false && t("Private"),
    state === "opened" && t("Already on Zoonk. We’ll ask whoever runs it."),
  ].filter(Boolean);

  const words = (
    <ListRowContent>
      <ListRowTitle>{name}</ListRowTitle>
      {about.length > 0 && <ListRowDescription>{about.join(" · ")}</ListRowDescription>}
    </ListRowContent>
  );

  return state === "free" || state === "opened" ? (
    <TickRow isOn={isOn} onChange={onChange}>
      {words}
    </TickRow>
  ) : (
    <ListRow>
      {/* As wide as the box of the ones that can be ticked. */}
      <span aria-hidden="true" className="w-4 shrink-0" />
      {words}
      <ListRowTrailing className="font-sans">{taken[state]}</ListRowTrailing>
    </ListRow>
  );
}
