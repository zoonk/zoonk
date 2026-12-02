"use client";

import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { AreaDot, getAreaSubjects } from "./exam-areas";
import { useExamScreen } from "./exam-context";

const PERCENT = 100;

/** Each subject's share right in the latest mock that asked it: what to work on, drawn. */
export function ExamSubjects() {
  const t = useExtracted();
  const { exam } = useExamScreen();
  const trends = exam.progress?.subjects ?? [];
  const subjects = getAreaSubjects(trends.map(({ name }) => name));

  if (trends.length === 0) {
    return null;
  }

  return (
    <ListGroup aria-label={t("By subject")} data-slot="exam-subjects" role="list">
      {trends.map((trend) => {
        const latest = trend.percents.at(-1) ?? 0;
        const subject = subjects.get(trend.name) ?? "general";

        return (
          <ListRow key={trend.name} role="listitem">
            <ListRowLeading>
              <AreaDot subject={subject} />
            </ListRowLeading>
            <ListRowBody className="flex-nowrap">
              <ListRowContent>
                <ListRowTitle className="font-normal">{trend.name}</ListRowTitle>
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
      })}
    </ListGroup>
  );
}
