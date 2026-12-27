"use client";

import { getTestPath } from "@/lib/school-paths";
import { makeTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type GiveMenu } from "@zoonk/core/schools/work/get-to-give";
import {
  ListGroup,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { LandmarkIcon, PencilIcon, PlusIcon, SproutIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { OwnTestsToGive } from "./own-test-rows";
import { useTestLength } from "./use-test-length";
import { useTestReasons } from "./use-test-reasons";

/** A new test, drafted from what was taught or as an official exam, the year's first one, those still being made and theirs from other classes. */
export function GiveTest({ classSubjectId, menu }: { classSubjectId: string; menu: GiveMenu }) {
  const t = useExtracted();
  const router = useRouter();
  const language = useAppLocale();
  const { change, pending } = useChange(useTestReasons());
  const showLength = useTestLength();
  const { className, exams, hadFirstTest, hasCourse, hasLessons, languages, ownTests } = menu;
  const { subjectName, testDrafts } = menu;
  const subject = readName({ language, languages, name: subjectName });
  const hasFirst = hadFirstTest || testDrafts.some(({ isFirst }) => isFirst);

  const make = (made: { examKey?: string; isFirst: boolean; title: string }) =>
    change(() => makeTestAction({ classSubjectId, ...made }), {
      onDone: ({ assignmentId }) => router.push(getTestPath(assignmentId)),
    });

  const firstTitle = t({
    description:
      "[whole-class] The year's first test, which shows what a class remembers from earlier years. {name} is the class, such as 6A.",
    message: "What {name} already knows",
    values: { name: className },
  });

  return (
    <PageSection>
      <PageSectionTitle>{t("Tests")}</PageSectionTitle>
      <ListGroup>
        {testDrafts.map(({ id, title }) => (
          <ListRowLink href={getTestPath(id)} key={id}>
            <ListRowIcon>
              <PencilIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        ))}
        <ListRowButton
          aria-busy={pending || undefined}
          disabled={pending}
          onClick={() =>
            make({
              isFirst: false,
              title: t({
                description: "A new test's name. {subject} is a school subject, such as Math.",
                message: "{subject} test",
                values: { subject },
              }),
            })
          }
        >
          <ListRowIcon>
            <PlusIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{hasLessons ? t("New test") : t("With your own questions")}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
        {exams.map(({ key, minutes, name, part, questions, realQuestions }) => (
          <ListRowButton
            aria-busy={pending || undefined}
            disabled={pending}
            key={key}
            onClick={() => make({ examKey: key, isFirst: false, title: name })}
          >
            <ListRowIcon>
              <LandmarkIcon />
            </ListRowIcon>
            <ListRowBody>
              <ListRowContent>
                <ListRowTitle>{name}</ListRowTitle>
                {part && <ListRowDescription>{part}</ListRowDescription>}
              </ListRowContent>
              <ListRowTrailing>
                {showLength({ of: realQuestions, questions })}
                <span>{t("{minutes, number} min", { minutes })}</span>
              </ListRowTrailing>
            </ListRowBody>
          </ListRowButton>
        ))}
        {hasCourse && !hasFirst && (
          <ListRowButton
            aria-busy={pending || undefined}
            disabled={pending}
            onClick={() => make({ isFirst: true, title: firstTitle })}
          >
            <ListRowIcon>
              <SproutIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{firstTitle}</ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        )}
        <OwnTestsToGive classSubjectId={classSubjectId} tests={ownTests} />
      </ListGroup>
    </PageSection>
  );
}
