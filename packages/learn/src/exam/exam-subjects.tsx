"use client";

import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "../_components/page";
import { useExamScreen } from "./exam-context";
import { useRightAnswers } from "./mock-columns";

const PERCENT = 100;

/** Drawn like Full plan's subject rows: a hue here would key nothing, since every bar is the same measure. */
function SubjectTrendRow({ name, percents }: { name: string; percents: number[] }) {
  const latest = percents.at(-1) ?? 0;

  return (
    <ListRow role="listitem">
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className="font-normal">{name}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing className="gap-4">
          <Meter className="w-20">
            <MeterFill className="bg-success" share={latest / PERCENT} />
          </Meter>
          <span className="text-foreground w-9 text-right">{`${latest}%`}</span>
        </ListRowTrailing>
      </ListRowBody>
    </ListRow>
  );
}

export function ExamSubjects() {
  const t = useExtracted();
  const { exam } = useExamScreen();
  const rightAnswers = useRightAnswers();
  const trends = exam.progress?.subjects ?? [];

  if (trends.length === 0) {
    return null;
  }

  return (
    <PageSection aria-labelledby="exam-subjects-title" className="gap-2.5">
      <PageSectionHeader>
        <PageSectionTitle id="exam-subjects-title">{t("Mock exams by subject")}</PageSectionTitle>
        {exam.mocks.length > 0 && exam.mocks.every((mock) => mock.scoring === "net") && (
          <PageSectionDetail>{rightAnswers}</PageSectionDetail>
        )}
      </PageSectionHeader>
      <ListGroup data-slot="exam-subjects" role="list">
        {trends.map((trend) => (
          <SubjectTrendRow key={trend.name} name={trend.name} percents={trend.percents} />
        ))}
      </ListGroup>
    </PageSection>
  );
}
