"use client";

import { getTestPath } from "@/lib/school-paths";
import { makeTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type GiveMenu } from "@zoonk/core/schools/work/get-to-give";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { ClipboardCheckIcon, PencilIcon, SproutIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTestReasons } from "./use-test-reasons";

/** A new test, drafted from what was taught, the year's first one, and those still being made. */
export function GiveTest({ classSubjectId, menu }: { classSubjectId: string; menu: GiveMenu }) {
  const t = useExtracted();
  const router = useRouter();
  const language = useAppLocale();
  const { change, pending } = useChange(useTestReasons());
  const { className, hadFirstTest, hasCourse, languages, subjectName, testDrafts } = menu;
  const subject = readName({ language, languages, name: subjectName });
  const hasFirst = hadFirstTest || testDrafts.some(({ isFirst }) => isFirst);

  const make = ({ isFirst, title }: { isFirst: boolean; title: string }) =>
    change(() => makeTestAction({ classSubjectId, isFirst, title }), {
      onDone: ({ assignmentId }) => router.push(getTestPath(assignmentId)),
    });

  const firstTitle = t({
    description:
      "The year's first test, which shows what a class remembers from earlier years. {name} is the class, such as 6A.",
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
            <ClipboardCheckIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("New test")}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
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
      </ListGroup>
    </PageSection>
  );
}
