"use client";

import { getAskPath, getGivePracticePath, getSkillPlanPath } from "@/lib/school-paths";
import { type ClassLearningView } from "@zoonk/core/schools/day/get-class-learning";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFaces } from "@zoonk/learn/_components/cover-faces";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Pager } from "../look/pager";
import { SchoolCover } from "../look/school-cover";
import { useStudentNames } from "./student-names";

const MOST_NAMED = 4;
const MOST_FACES = 3;

export type StuckGroup = ClassLearningView["groups"][number] & {
  classSubjectId: string;
  /** Without any, what helps is teaching it again. */
  hasPractice: boolean;
  skillName: string;
};

/** What they're stuck on. Where they all said the same wrong thing, a press shows what they were asked. */
function StuckLine({ group: { choice, skillName } }: { group: StuckGroup }) {
  const t = useExtracted();

  const words = t({
    description: "What some students of a class can't do yet. {skill} is its name.",
    message: "Stuck on: {skill}",
    values: { skill: skillName },
  });

  if (!choice) {
    return words;
  }

  return (
    <Drawer>
      <DrawerTrigger
        render={
          <button
            className="hover:text-foreground focus-visible:ring-ring/50 hit-area relative rounded-md text-start outline-none focus-visible:ring-[3px]"
            type="button"
          />
        }
      >
        {words}
        <ChevronRightIcon
          aria-hidden="true"
          className="ms-0.5 inline-block size-4 align-[-0.1875em] rtl:rotate-180"
        />
      </DrawerTrigger>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{choice.question}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-1 pt-2">
          <p className="text-muted-foreground text-sm">
            {t({
              description: "Over the wrong answer some students all gave to one question.",
              message: "They said",
            })}
          </p>
          <p className="text-2xl font-semibold tracking-tight wrap-anywhere">{choice.picked}</p>
          {choice.misconception && <p className="mt-3">{choice.misconception}</p>}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

/** Opens what helps. It gives nothing by itself. */
function HelpLink({
  group: { classSubjectId, hasPractice, personIds, skillId },
  seen: { id: classId, may },
}: {
  group: StuckGroup;
  seen: Pick<SeenClass, "id" | "may">;
}) {
  const t = useExtracted();

  if (may.giveWork) {
    const getPath = hasPractice ? getGivePracticePath : getSkillPlanPath;

    return (
      <EnterLink
        href={getPath({ classId, classSubjectId, personIds, skillId })}
        prefetch={false}
        size="lg"
      >
        {hasPractice
          ? t({
              description:
                "[button] Opens practice that would help a few students, for their teacher to choose from.",
              message: "Find them practice",
            })
          : t("Teach it again")}
      </EnterLink>
    );
  }

  // Whoever stands in for their teacher gives nothing to take home, and can ask it again in class.
  return (
    may.askRoom && (
      <EnterLink
        href={getAskPath({ classId, skillId, subjectId: classSubjectId })}
        prefetch={false}
        size="lg"
      >
        {t({
          description:
            "[button] Asks the whole class questions on a skill some students are missing.",
          message: "Practice with the class",
        })}
      </EnterLink>
    )
  );
}

/** Who's stuck on the same thing, one group at a time. Going to the next does nothing about this one. */
export function StuckCover({
  groups,
  seen,
}: {
  groups: readonly StuckGroup[];
  seen: Pick<SeenClass, "id" | "may" | "students">;
}) {
  const nameStudents = useStudentNames();
  const [index, setIndex] = useState(0);
  const group = groups[index] ?? groups[0];

  if (!group) {
    return null;
  }

  const stuck = seen.students.filter(({ personId }) => group.personIds.includes(personId));

  return (
    <CoverShelf>
      <SchoolCover
        actions={<HelpLink group={group} seen={seen} />}
        art={
          <CoverFaces
            // The title counts the rest.
            people={stuck
              .slice(0, MOST_FACES)
              .map(({ name, personId }) => ({ id: personId, name: name.full }))}
          />
        }
        chip={
          groups.length > 1 && (
            <Pager
              current={index + 1}
              of={groups.length}
              open={{ onClick: () => setIndex((index + 1) % groups.length) }}
            />
          )
        }
        ground="needed"
        line={<StuckLine group={group} key={`${group.classSubjectId}:${index}`} />}
        title={nameStudents(stuck, MOST_NAMED)}
      />
    </CoverShelf>
  );
}
