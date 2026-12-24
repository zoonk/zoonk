"use client";

import {
  getClassWorkPath,
  getGivenPath,
  getNewcomerPath,
  getPlanPath,
  getRollPath,
  getTestPath,
} from "@/lib/school-paths";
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
  InboxIcon,
  KeyRoundIcon,
  UserPlusIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { getMeetingKey } from "./pick-now";
import { type WaitingLine } from "./use-waiting-lines";
import { WaitingRow } from "./waiting-card";

/** What waits besides the card: the school's own lines first, then this person's classes. */
export function AlsoWaiting({
  fixedTests,
  isAlone,
  lines,
  newcomers,
  news,
  toCheck,
  untaken,
}: Pick<Today, "fixedTests" | "newcomers" | "toCheck"> & {
  /** Nothing more urgent is above it. */
  isAlone: boolean;
  lines: readonly WaitingLine[];
  /** What changed in the classes this person planned. */
  news: readonly PlanNews[];
  untaken: TodayMeeting[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  const waiting = [fixedTests, lines, newcomers, news, toCheck, untaken];

  if (waiting.every((some) => some.length === 0)) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{isAlone ? t("To check") : t("Also waiting")}</PageSectionTitle>
      <ListGroup>
        {lines.map((line) => (
          <WaitingRow key={line.key} line={line} />
        ))}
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
        {untaken.map((meeting) => (
          <ListRowLink
            href={getRollPath({
              classId: meeting.classId,
              day: meeting.day,
              slot: meeting.roll?.slot,
            })}
            key={getMeetingKey(meeting)}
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
        {toCheck.map(({ assignmentId, classId, className, count }) => (
          <ListRowLink
            href={assignmentId ? getGivenPath(assignmentId) : getClassWorkPath(classId)}
            key={classId}
          >
            <ListRowIcon>
              <InboxIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description:
                    "On a teacher's day: how many students handed in something the teacher hasn't read yet.",
                  message:
                    "{count, plural, one {# student handed in work} other {# students handed in work}}",
                  values: { count },
                })}
              </ListRowTitle>
            </ListRowContent>
            <ListRowTrailing className="font-sans">{className}</ListRowTrailing>
          </ListRowLink>
        ))}
        {fixedTests.map(({ assignmentId, className, isWaiting, title }) => (
          <ListRowLink href={getTestPath(assignmentId)} key={assignmentId}>
            <ListRowIcon>
              <KeyRoundIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {isWaiting
                  ? t({
                      description:
                        "A question of a test in a closed term has a wrong answer key, and somebody has to decide. {title} is the test and {name} the class.",
                      message: "A question in “{title}” has a wrong answer key, {name}",
                      values: { name: className, title },
                    })
                  : t({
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
