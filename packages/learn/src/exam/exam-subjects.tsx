"use client";

import { type ExamAreaColorKey } from "@zoonk/core/exams/exam-area-colors";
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
import { AreaDot } from "./exam-areas";
import { useExamScreen } from "./exam-context";

const PERCENT = 100;

function SubjectTrendRow({
  colorKey,
  name,
  percents,
}: {
  colorKey: ExamAreaColorKey;
  name: string;
  percents: number[];
}) {
  const latest = percents.at(-1) ?? 0;

  return (
    <ListRow role="listitem">
      <ListRowLeading>
        <AreaDot colorKey={colorKey} />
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

  if (trends.length === 0) {
    return null;
  }

  return (
    <DetailAsideSection title={t("By subject")} titleId="exam-subjects-title">
      <ListGroup data-slot="exam-subjects" role="list">
        {trends.map((trend) => (
          <SubjectTrendRow
            colorKey={trend.colorKey}
            key={trend.name}
            name={trend.name}
            percents={trend.percents}
          />
        ))}
      </ListGroup>
    </DetailAsideSection>
  );
}
