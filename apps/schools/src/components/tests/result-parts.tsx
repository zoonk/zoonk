"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getTestQuestionsPath, getTestSkillsPath, getTestStudentsPath } from "@/lib/check-paths";
import { getTeachAgainPath } from "@/lib/tests/teach-again";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { pictureColumns } from "@zoonk/learn/_components/picture-columns";
import { ItemLine, ItemSupport } from "@zoonk/learn/questions/item-text";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { Door, Doors } from "../look/doors";
import { ON_COVER_CLASS } from "../look/school-cover";
import { MissedMost } from "../work/missed-most";
import { findNeeds } from "./find-needs";
import { QuestionTally } from "./question-tally";
import { useHasStep } from "./test-steps";

/** The question to teach again, with what each of its answers got. */
export function MostMissed({ assignmentId, test }: { assignmentId: string; test: TestPage }) {
  const t = useExtracted();
  const hasStep = useHasStep({ assignmentId, test });
  const { classId, classSubjectId, hasLessons, mayChange, missedId, questions, skills } = test;
  const question = questions.find(({ id }) => id === missedId);

  if (!question) {
    return null;
  }

  // What teaches it again is ours.
  const needs = hasLessons && mayChange ? findNeeds(skills, question.skillId) : null;
  const words = t("Teach it again");

  const teach = needs && {
    href: getTeachAgainPath({ classId, classSubjectId, ...needs }),
    link: SchoolLink,
    size: "lg" as const,
  };

  return (
    <MissedMost
      actions={
        teach &&
        (hasStep ? (
          <SchoolLink
            className={buttonVariants({
              className: ON_COVER_CLASS,
              size: "lg",
              variant: "outline",
            })}
            href={teach.href}
          >
            {words}
          </SchoolLink>
        ) : (
          <EnterLink {...teach}>{words}</EnterLink>
        ))
      }
      question={
        <span className="flex flex-col gap-4" lang={question.language}>
          <ItemSupport {...question.support} locale={question.language} />
          <ItemLine locale={question.language} text={question.text} />
        </span>
      }
    >
      <QuestionTally question={question} />
    </MissedMost>
  );
}

/** One card keeps the size it has in a full row. */
const ALONE = pictureColumns({ least: 9 });

/** As many as fit side by side in a picture's square. */
const FACES = 3;

/** Everything else a test says of a class, each on a page of its own. */
export function ResultDoors({ assignmentId, test }: { assignmentId: string; test: TestPage }) {
  const t = useExtracted();
  const { isFirst, skills, students } = test;
  const faces = students.slice(0, FACES);

  return (
    <Doors style={isFirst ? ALONE : undefined}>
      <Door
        art={
          <FaceStack
            isNamed
            most={FACES}
            people={faces.map(({ name, personId }) => ({ id: personId, name: name.full }))}
            size="40cqw"
          />
        }
        open={{ href: getTestStudentsPath(assignmentId) }}
        title={t({
          description: "Opens what each student got in a test.",
          message: "Each student",
        })}
      />
      {!isFirst && (
        <Door
          kind="test"
          open={{ href: getTestQuestionsPath(assignmentId) }}
          title={t({
            description: "Opens how many got each question of a test.",
            message: "Each question",
          })}
        />
      )}
      {!isFirst && skills.length > 0 && (
        <Door
          kind="practice"
          open={{ href: getTestSkillsPath(assignmentId) }}
          title={t({
            description: "Opens how a class did on each skill a test asks for.",
            message: "Each skill",
          })}
        />
      )}
    </Doors>
  );
}
