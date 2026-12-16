"use client";

import { type ExamMockSummary } from "@zoonk/core/exams/view/exam-view-contract";
import { useExtracted } from "next-intl";
import {
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { StatusMark } from "../_components/status-mark";
import { useFormatMomentDate } from "../_utils/iso-date";
import { getMockSubject, useMockNumber, useMockTitle } from "./mock-labels";

function useMeasureText() {
  const t = useExtracted();
  const points = useMockNumber();

  return (mock: ExamMockSummary): string => {
    if (mock.scoring === "net") {
      return t("Net {score} of {total}", {
        score: points(mock.measure),
        total: points(mock.total),
      });
    }

    return t(
      "{correct, plural, =0 {# of {total} right} one {# of {total} right} other {# of {total} right}}",
      {
        // `#` shows up to three decimals; partial credit reads to the hundredth, as `points` does.
        correct: Math.round(mock.correct * 100) / 100,
        total: points(mock.total),
      },
    );
  };
}

export function MockSummaryRow({ href, mock }: { href: string | null; mock: ExamMockSummary }) {
  const title = useMockTitle();
  const formatDay = useFormatMomentDate();
  const measure = useMeasureText();
  const date = formatDay(mock.finishedAt);
  const subject = getMockSubject(mock);
  const score = mock.total > 0 && mock.shape?.kind !== "written" ? measure(mock) : null;

  const detail = [score, subject].filter(Boolean).join(" · ");

  const content = (
    <>
      <ListRowLeading>
        <StatusMark status="done" />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{title(mock)}</ListRowTitle>
          {detail && <ListRowDescription className="tabular-nums">{detail}</ListRowDescription>}
        </ListRowContent>
        <ListRowTrailing>{date}</ListRowTrailing>
      </ListRowBody>
    </>
  );

  return href ? <ListRowLink href={href}>{content}</ListRowLink> : <ListRow>{content}</ListRow>;
}
