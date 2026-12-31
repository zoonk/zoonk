"use client";

import { getClassPlanPath, getNewPlanPath } from "@/lib/library-paths";
import { getGivePath } from "@/lib/school-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type GiveMenu as Menu } from "@zoonk/core/schools/work/get-to-give";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BookOpenIcon, CameraIcon, MicIcon, PenLineIcon, TargetIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { GiveTest } from "../tests/give-test";
import { GoAheadSwitch } from "./go-ahead-switch";

/** What a teacher could give next: the course's next lessons, practice on what was just learned, or their own. */
export function GiveMenu({
  classId,
  current,
  menu,
  personIds,
  subjects,
}: {
  classId: string;
  current: string;
  menu: Menu;
  /** Whom the teacher came here for. */
  personIds: readonly string[];
  subjects: SeenClass["subjects"];
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const { canListen, goAhead, hasLessons, languages, lessons, skills, topics } = menu;

  const to = (what: Partial<Parameters<typeof getGivePath>[0]>) =>
    getGivePath({ classId, personIds, subjectId: current, ...what });

  return (
    <>
      {subjects.length > 1 && (
        <PageTabs label={t("Subjects")}>
          {subjects.map(({ id, name }) => (
            <PageTab current={id === current} href={to({ subjectId: id })} key={id}>
              {readName({ language, languages, name })}
            </PageTab>
          ))}
        </PageTabs>
      )}
      {hasLessons && lessons.length + topics.length === 0 && (
        <ListGroup>
          <ListRowLink href={getClassPlanPath(classId)}>
            <ListRowIcon>
              <BookOpenIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("Lesson plans")}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        </ListGroup>
      )}
      {lessons.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Next lessons")}</PageSectionTitle>
          <ListGroup>
            {lessons.map(({ id, minutes, title }) => (
              <ListRowLink href={to({ lessonId: id })} key={id}>
                <ListRowIcon>
                  <BookOpenIcon />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{title}</ListRowTitle>
                </ListRowContent>
                <ListRowTrailing>{t("{minutes, number} min", { minutes })}</ListRowTrailing>
              </ListRowLink>
            ))}
            {goAhead !== null && <GoAheadSwitch classSubjectId={current} mayGoAhead={goAhead} />}
          </ListGroup>
        </PageSection>
      )}
      {skills.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "[class-exercises] A few questions a teacher gives a class.",
              id: "schoolPractice",
              message: "Practice",
            })}
          </PageSectionTitle>
          <ListGroup>
            {skills.map(({ id, name }) => (
              <ListRowLink href={to({ skillId: id })} key={id}>
                <ListRowIcon>
                  <TargetIcon />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{name}</ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            ))}
          </ListGroup>
        </PageSection>
      )}
      {topics.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Create a lesson")}</PageSectionTitle>
          <ListGroup>
            {topics.map(({ id, title }) => (
              <ListRowLink href={getNewPlanPath({ itemId: id, subjectId: current })} key={id}>
                <ListRowIcon>
                  <BookOpenIcon />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{title}</ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            ))}
          </ListGroup>
        </PageSection>
      )}
      <GiveTest classSubjectId={current} menu={menu} />
      {hasLessons && (
        <PageSection>
          <PageSectionTitle>{t("Your own")}</PageSectionTitle>
          <ListGroup>
            <ListRowLink href={to({ make: "file" })}>
              <ListRowIcon>
                <CameraIcon />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{t("Something to hand in")}</ListRowTitle>
              </ListRowContent>
            </ListRowLink>
            <ListRowLink href={to({ make: "writing" })}>
              <ListRowIcon>
                <PenLineIcon />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>
                  {t({
                    description: "A text for students to write.",
                    message: "Something to write",
                  })}
                </ListRowTitle>
              </ListRowContent>
            </ListRowLink>
            {canListen && (
              <ListRowLink href={to({ make: "readAloud" })}>
                <ListRowIcon>
                  <MicIcon />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>
                    {t({
                      description: "[noun] A text a child reads out loud.",
                      message: "Reading aloud",
                    })}
                  </ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            )}
          </ListGroup>
        </PageSection>
      )}
    </>
  );
}
