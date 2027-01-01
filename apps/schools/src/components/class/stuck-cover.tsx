"use client";

import { getAskPath, getSkillPlanPath } from "@/lib/school-paths";
import { type ClassLearningView } from "@zoonk/core/schools/day/get-class-learning";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { type ClassPaths } from "@zoonk/core/schools/paths/get-paths";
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
import { useExtracted } from "next-intl";
import { useState } from "react";
import { OpenLineButton } from "../look/open-line";
import { Pager } from "../look/pager";
import { SchoolCover } from "../look/school-cover";
import { ClassNeedsCover } from "./class-needs-cover";
import { useStudentNames } from "./student-names";

/** Past this nobody gets to the end of them, and the largest come first. */
const MOST_SHOWN = 3;
const MOST_NAMED = 4;
const MOST_FACES = 3;

export type StuckGroup = ClassLearningView["groups"][number] & {
  classSubjectId: string;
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
      <DrawerTrigger render={<OpenLineButton />}>{words}</DrawerTrigger>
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

/** Opens what helps a mistake several made. It gives nothing by itself. */
function HelpLink({
  group: { classSubjectId, personIds, skillId },
  seen: { id: classId, may },
}: {
  group: StuckGroup;
  seen: Pick<SeenClass, "id" | "may">;
}) {
  const t = useExtracted();

  if (may.giveWork) {
    return (
      <EnterLink
        href={getSkillPlanPath({ classId, classSubjectId, personIds, skillId })}
        prefetch={false}
        size="lg"
      >
        {t("Teach it again")}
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

/**
 * Who needs something from their teacher, one thing at a time: the students with no path yet first, then each mistake
 * several made alike. Going to the next does nothing about this one.
 */
export function StuckCover({
  groups,
  needs,
  seen,
}: {
  groups: readonly StuckGroup[];
  /** Empty for whoever may not give them a path. */
  needs: ClassPaths["needs"];
  seen: Pick<SeenClass, "id" | "may" | "students">;
}) {
  const nameStudents = useStudentNames();
  const [index, setIndex] = useState(0);

  // A path is what helps somebody who only needs a hand, so a group is what they all got wrong the same way.
  const hasNeeds = needs.length > 0;

  const shown = groups
    .filter(({ choice }) => choice !== null || !seen.may.giveWork)
    .slice(0, MOST_SHOWN - Number(hasNeeds));

  const of = shown.length + Number(hasNeeds);

  if (of === 0) {
    return null;
  }

  const current = index % of;

  const pager = of > 1 && (
    <Pager current={current + 1} of={of} open={{ onClick: () => setIndex((current + 1) % of) }} />
  );

  const group = shown[current - Number(hasNeeds)];

  if (!group) {
    return (
      <CoverShelf>
        <ClassNeedsCover chip={pager} needs={needs} seen={seen} />
      </CoverShelf>
    );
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
        chip={pager}
        ground="needed"
        line={<StuckLine group={group} key={`${group.classSubjectId}:${current}`} />}
        title={nameStudents(stuck, MOST_NAMED)}
      />
    </CoverShelf>
  );
}
