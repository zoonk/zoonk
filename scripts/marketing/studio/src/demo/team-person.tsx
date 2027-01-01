"use client";

import { toFacePerson } from "@/components/look/to-face-person";
import { GiveCourse } from "@/components/people/give-course";
import { PersonHead, PersonPlaces } from "@/components/people/person-head";
import { PersonMenu } from "@/components/people/person-menu";
import { TheirCertificates } from "@/components/people/their-certificates";
import { TheirCovers } from "@/components/people/their-covers";
import { readWords } from "@/lib/read-words";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { ADDRESS, TODAY, toId } from "./team-day";
import { TeamChildPage } from "./team-frame";
import { useMainLaw } from "./team-local";
import { FINCH_HOME, INITIALS, LEO, NINA } from "./team-people";

/** Who the practice they show is with. */
const DIANE = { age: 58, gender: "woman", name: "Diane Foster" } as const;

type Seen = ComponentProps<typeof TheirCovers>["person"];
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
    person: null,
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
        leads: [],
        name: t({ description: "A team that answers customers.", message: "Support" }),
      },
    ],
    hasMonth: false,
    id: toId(1),
    isAway: false,
    look: INITIALS,
    name: NINA.name,
    shown: [{ id: toId(1), person: DIANE, title: t("The sofa arrived torn") }],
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
          <GiveCourse
            company={ADDRESS}
            from={{ people: [{ firstDay: null, id, name }] }}
            today={today}
          />
          <PersonMenu
            company={ADDRESS}
            month={null}
            person={{ groups: [], id, isAway: false, name }}
            place={null}
            teams={[]}
          />
        </>
      }
      at="team"
      back={t({ description: "The page of the team somebody leads.", message: "Team" })}
      person={LEO}
      header={
        <PersonHead face={toFacePerson(person)} name={person.name}>
          <PersonPlaces company={ADDRESS} lastDay={null} {...person} />
        </PersonHead>
      }
    >
      <TheirCovers color={FINCH_HOME.color} company={ADDRESS} person={person} runs={false} />
      <TheirCertificates company={ADDRESS} person={person} />
    </TeamChildPage>
  );
}
