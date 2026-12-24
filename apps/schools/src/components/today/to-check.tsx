"use client";

import { getNewcomerPath, getPlanPath, getRollPath, getTestPath } from "@/lib/school-paths";
import { type Today, type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { type PlanNews } from "@zoonk/core/schools/teaching/plan-news";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import {
  CircleAlertIcon,
  ClipboardListIcon,
  FileTextIcon,
  KeyRoundIcon,
  UserPlusIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

/** What waits for a teacher beside their classes. */
export function ToCheck({
  fixedTests,
  newcomers,
  news,
  toRead,
  untaken,
}: Pick<Today, "fixedTests" | "newcomers"> & {
  news: readonly PlanNews[];
  toRead: number;
  untaken: TodayMeeting[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <PageSection>
      <PageSectionTitle>{t("To check")}</PageSectionTitle>
      <ListGroup>
        {news.map(({ className, id, kind, title }) => (
          <ListRowLink href={getPlanPath(id)} key={id}>
            <ListRowIcon>
              {kind === "corrected" ? <CircleAlertIcon /> : <FileTextIcon />}
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {kind === "corrected"
                  ? t({
                      description:
                        "A mistake was fixed in a class somebody planned. {title} is its topic.",
                      message: "Mistake fixed: {title}",
                      values: { title },
                    })
                  : t({
                      description:
                        "Zoonk finished writing a class somebody planned. {title} is its topic.",
                      message: "Ready: {title}",
                      values: { title },
                    })}
              </ListRowTitle>
            </ListRowContent>
            <ListRowTrailing className="font-sans">{className}</ListRowTrailing>
          </ListRowLink>
        ))}
        {toRead > 0 && (
          <ListRowLink href="/plans">
            <ListRowIcon>
              <FileTextIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("Plans to read")}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>{toRead}</ListRowTrailing>
          </ListRowLink>
        )}
        {untaken.map((meeting) => (
          <ListRowLink
            href={getRollPath({
              classId: meeting.classId,
              day: meeting.day,
              slot: meeting.roll?.slot,
            })}
            key={`${meeting.classId}:${meeting.day}:${meeting.starts}`}
          >
            <ListRowIcon>
              <ClipboardListIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description: "A class whose attendance nobody took yet. {name} is the class.",
                  message: "Attendance not taken, {name}",
                  values: { name: meeting.className },
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        ))}
        {fixedTests.map(({ assignmentId, className, title }) => (
          <ListRowLink href={getTestPath(assignmentId)} key={assignmentId}>
            <ListRowIcon>
              <KeyRoundIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description:
                    "A question of a test had a wrong answer key, and every student got its point. {title} is the test and {name} the class.",
                  message: "We corrected a question in “{title}”, {name}",
                  values: { name: className, title },
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        ))}
        {newcomers.map(({ className, enrollmentId, name, startsOn }) => (
          <ListRowLink href={getNewcomerPath(enrollmentId)} key={enrollmentId}>
            <ListRowIcon>
              <UserPlusIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description: "{name} is a new student and {className} the class.",
                  message: "{name} joins {className}",
                  values: { className, name },
                })}
              </ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>
              {formatIsoDate({ isoDate: startsOn, locale, today: startsOn })}
            </ListRowTrailing>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  );
}
