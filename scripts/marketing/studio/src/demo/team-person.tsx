"use client";

import { Give } from "@/components/give/give";
import { LedPersonMenu } from "@/components/people/led-person-menu";
import { Person, PersonFacts } from "@/components/results/person";
import { readWords } from "@/lib/read-words";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { ADDRESS, TODAY, toId } from "./team-day";
import { TeamChildPage } from "./team-frame";
import { useMainLaw } from "./team-local";
import { INITIALS, LEO, NINA } from "./team-people";

type Seen = Omit<ComponentProps<typeof Person>, "company" | "runs">;
type Work = Seen["works"][number];

function toWork({
  id,
  ...work
}: Pick<Work, "by" | "isRequired" | "title"> & { doneOn?: string; dueOn?: string; id: number }) {
  return {
    ...work,
    assignmentId: toId(id),
    canTakeBack: true,
    doneOn: work.doneOn ? new Date(work.doneOn) : null,
    dueOn: work.dueOn ? new Date(work.dueOn) : null,
    id: toId(id),
    kind: "training" as const,
    language: null,
    passed: null,
    picture: null,
    state: work.doneOn ? ("done" as const) : ("started" as const),
  };
}

function usePerson(): Seen {
  const t = useExtracted("teamDemo");
  const locale = useAppLocale();
  const law = useMainLaw();

  return {
    awayUntil: null,
    certificates: [
      {
        code: null,
        hasFile: true,
        id: toId(1),
        isFromBefore: false,
        title: t("First aid"),
        validUntil: new Date("2028-09-14"),
      },
    ],
    firstDay: null,
    groups: [
      {
        id: toId(1),
        name: t({ description: "A team that answers customers.", message: "Support" }),
      },
    ],
    hasMonth: false,
    id: toId(1),
    isAway: false,
    look: INITIALS,
    name: NINA.name,
    shown: [{ id: toId(1), title: t("The sofa arrived torn") }],
    today: new Date(TODAY),
    waits: [],
    works: [
      toWork({
        by: "everyone",
        dueOn: "2027-01-15",
        id: 1,
        isRequired: true,
        title: readWords(law.name, locale),
      }),
      toWork({
        by: "team",
        doneOn: "2026-12-18",
        id: 2,
        isRequired: false,
        title: t("Refunds after 30 days"),
      }),
      toWork({
        by: "team",
        doneOn: "2026-11-12",
        id: 3,
        isRequired: false,
        title: t("How we answer customers"),
      }),
    ],
  };
}

export function PersonPage() {
  const t = useExtracted("teamDemo");
  const person = usePerson();
  const { id, name, today } = person;

  return (
    <TeamChildPage
      actions={
        <>
          <Give
            company={ADDRESS}
            from={{ people: [{ firstDay: null, id, name }] }}
            size="bar"
            today={today}
          />
          <LedPersonMenu company={ADDRESS} person={{ id, isAway: false, name }} />
        </>
      }
      at="team"
      back={t({ description: "The page of the team somebody leads.", message: "Team" })}
      person={LEO}
      subtitle={<PersonFacts company={ADDRESS} email={null} lastDay={null} {...person} />}
      title={
        <span className="flex items-center gap-3">
          <PersonAvatar className="size-7" person={NINA} />
          {name}
        </span>
      }
    >
      <Person company={ADDRESS} runs={false} {...person} />
    </TeamChildPage>
  );
}
