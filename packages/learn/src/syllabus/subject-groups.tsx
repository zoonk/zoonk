import { type ExamChoiceView } from "@zoonk/core/exams/choices/exam-choice-contract";
import { CircleDashedIcon } from "lucide-react";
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
                    <PendingChoice name={subject.choice} />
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

function PendingChoice({ name }: { name: string }) {
  const t = useExtracted();

  return (
    <ListRow>
      <ListRowTitle className="flex-1">{name}</ListRowTitle>
      <ListRowDescription className="flex items-center gap-1.5">
        <CircleDashedIcon aria-hidden className="size-4" />
        {t("Not set")}
      </ListRowDescription>
    </ListRow>
  );
}
