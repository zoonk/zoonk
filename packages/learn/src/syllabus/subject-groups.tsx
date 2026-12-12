import { type ExamChoiceView } from "@zoonk/core/exams/choices/exam-choice-contract";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { ListGroup, ListRow, ListRowDescription, ListRowTitle } from "../_components/list-group";
import { groupSubjects } from "./group-subjects";
import { SubjectGroupHeading } from "./syllabus-notes";
import { type SyllabusSectionSubject, type SyllabusSectionView } from "./syllabus-section-view";

export function SubjectGroups<Subject extends SyllabusSectionSubject>({
  choices,
  renderSubject,
  syllabus,
  titleId,
}: {
  choices: readonly ExamChoiceView[];
  renderSubject: (subject: Subject) => ReactNode;
  syllabus: Pick<SyllabusSectionView, "examDocument" | "hasNotice" | "kind"> & {
    subjects: readonly Subject[];
  };
  titleId: string;
}) {
  const t = useExtracted();

  const waiting = choices.flatMap((choice) =>
    choice.section && choice.subjects.length === 0
      ? [{ choice: choice.group, group: choice.section }]
      : [],
  );

  const groups = groupSubjects([...syllabus.subjects, ...waiting], {
    modules: syllabus.kind === "modules",
  });

  return (
    <div className="divided-rows flex flex-col">
      {groups.map((group, index) => {
        const groupId = `${titleId}-group-${index}`;

        return (
          <div key={group.extra ? "extra" : (group.name ?? "all")}>
            <SubjectGroupHeading group={group} id={groupId} syllabus={syllabus} />

            <ListGroup
              as="ul"
              aria-labelledby={group.extra || group.name ? groupId : titleId}
              className="block"
            >
              {group.subjects.map((subject) =>
                "choice" in subject ? (
                  <li key={`choice:${subject.choice}`}>
                    <ListRow>
                      <ListRowTitle className="flex-1">{subject.choice}</ListRowTitle>
                      <ListRowDescription>{t("Not set")}</ListRowDescription>
                    </ListRow>
                  </li>
                ) : (
                  <li key={subject.key}>{renderSubject(subject)}</li>
                ),
              )}
            </ListGroup>
          </div>
        );
      })}
    </div>
  );
}
