"use client";

import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { DetailAsideSection } from "../_components/detail-page";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { type Subject } from "../_components/subject-label";
import { AreaDot, getAreaSubjects } from "./exam-areas";
import { useExamScreen } from "./exam-context";

const PERCENT = 100;

function SubjectTrendRow({
  name,
  percents,
  subject,
}: {
  name: string;
  percents: number[];
  subject: Subject;
}) {
  const latest = percents.at(-1) ?? 0;

  return (
    <ListRow role="listitem">
      <ListRowLeading>
        <AreaDot subject={subject} />
      </ListRowLeading>
      <ListRowBody className="flex-nowrap">
        <ListRowContent>
          <ListRowTitle className="font-normal">{name}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing className="gap-4">
          <Meter className="w-20 sm:w-28">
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
  const trends = exam.progress?.subjects ?? [];
  const subjects = getAreaSubjects(trends.map(({ name }) => name));

  if (trends.length === 0) {
    return null;
  }

  return (
    <DetailAsideSection title={t("By subject")} titleId="exam-subjects-title">
      <ListGroup data-slot="exam-subjects" role="list">
        {trends.map((trend) => (
          <SubjectTrendRow
            key={trend.name}
            name={trend.name}
            percents={trend.percents}
            subject={subjects.get(trend.name) ?? "general"}
          />
        ))}
      </ListGroup>
    </DetailAsideSection>
  );
}
