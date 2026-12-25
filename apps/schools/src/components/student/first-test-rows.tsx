"use client";

import { getTestPath } from "@/lib/school-paths";
import { draftFirstTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type Newcomer } from "@zoonk/core/schools/day/newcomer";
import { readName } from "@zoonk/core/schools/places/read-name";
import {
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { SproutIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTestReasons } from "../tests/use-test-reasons";

/** The class's first test in each subject, for somebody who came after it. */
export function FirstTestRows({
  enrollmentId,
  firstTests,
  languages,
  name,
}: Pick<Newcomer, "firstTests" | "languages"> & { enrollmentId: string; name: string }) {
  const t = useExtracted();
  const language = useAppLocale();
  const router = useRouter();
  const { change, pending } = useChange(useTestReasons());

  const title = t({
    description:
      "[one-student] The title of a new student's first test, which they read too. {name} is that student.",
    id: "studentFirstTest",
    message: "What {name} already knows",
    values: { name },
  });

  return firstTests.map(({ classSubjectId, own, subjectName }) => {
    const inside = (
      <>
        <ListRowIcon>
          <SproutIcon />
        </ListRowIcon>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle>
              {t({
                description: "The short test that shows what a new student already knows.",
                message: "First test",
              })}
            </ListRowTitle>
          </ListRowContent>
          <ListRowTrailing className="font-sans">
            {own?.isDone && <DoneMark />}
            {readName({ language, languages, name: subjectName })}
          </ListRowTrailing>
        </ListRowBody>
      </>
    );

    return own ? (
      <ListRowLink href={getTestPath(own.assignmentId)} key={classSubjectId}>
        {inside}
      </ListRowLink>
    ) : (
      <ListRowButton
        aria-busy={pending || undefined}
        disabled={pending}
        key={classSubjectId}
        onClick={() =>
          change(() => draftFirstTestAction({ classSubjectId, enrollmentId, title }), {
            onDone: ({ assignmentId }) => router.push(getTestPath(assignmentId)),
          })
        }
      >
        {inside}
      </ListRowButton>
    );
  });
}
