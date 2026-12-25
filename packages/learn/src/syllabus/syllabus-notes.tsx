"use client";

import { type SyllabusView } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { useExtracted, useFormatter } from "next-intl";
import { PageSectionFooter } from "../_components/page";
import { QuestionsSourceText } from "../_components/questions-source-text";
import { QuietDisclosure } from "../_components/quiet-disclosure";
import { getSourceHost } from "../_utils/source-host";
import { type SubjectGroup } from "./group-subjects";
import { type SyllabusSectionSubject, type SyllabusSectionView } from "./syllabus-section-view";
import { type SyllabusSubject } from "./syllabus-types";
import { useExtraLabel } from "./use-extra-label";

/** Over a list's group of subjects: the notice's own grouping, or what the exam doesn't test. */
export function SubjectGroupHeading({
  group,
  id,
  syllabus,
}: {
  group: Pick<SubjectGroup<SyllabusSectionSubject>, "extra" | "name">;
  id: string;
  syllabus: Pick<SyllabusView, "examDocument" | "hasNotice">;
}) {
  const extraLabel = useExtraLabel();

  const name = group.extra
    ? extraLabel({ document: syllabus.examDocument, hasNotice: Boolean(syllabus.hasNotice) })
    : group.name;

  if (!name) {
    return null;
  }

  return (
    <h3
      className="text-muted-foreground flex min-h-9 items-center pt-2 text-xs font-medium"
      id={id}
    >
      {name}
    </h3>
  );
}

export function QuestionsSourceNote({ source }: { source: SyllabusView["questionsSource"] }) {
  if (!source) {
    return null;
  }

  return (
    <PageSectionFooter>
      <QuestionsSourceText source={source} />
    </PageSectionFooter>
  );
}

/** Where the "Asked a lot" marks come from, for the learner who wants to check. */
export function TopicFrequencySource({
  source,
}: {
  source: SyllabusSubject["topicFrequencySource"];
}) {
  const t = useExtracted();

  if (!source) {
    return null;
  }

  const link = (chunks: React.ReactNode) => (
    <a
      className="hover:text-foreground soft-link"
      href={source.url}
      rel="noreferrer"
      target="_blank"
    >
      {chunks}
    </a>
  );

  return (
    <QuietDisclosure
      label={t({
        description:
          "[citations] Opens where an exam's numbers come from, for someone who wants to check.",
        message: "Sources",
      })}
    >
      <PageSectionFooter className="pt-2">
        {t.rich(
          "How often past exams asked each topic: {basis}, according to <link>{publisher}</link>.",
          { basis: source.basis, link, publisher: getSourceHost(source.url) },
        )}
      </PageSectionFooter>
    </QuietDisclosure>
  );
}

function getHeavierParts({
  subjects,
  weights,
}: {
  subjects: SyllabusSectionView["subjects"];
  weights: NonNullable<SyllabusView["courseWeights"]>;
}): string[] {
  const lightest = Math.min(...weights.subjects.map((subject) => subject.weight));

  return weights.subjects
    .filter((subject) => subject.weight > lightest)
    .map((part) => subjects.find((subject) => subject.name === part.name)?.shortName ?? part.name);
}

export function CourseWeightsNote({
  subjects,
  weights,
}: {
  subjects: SyllabusSectionView["subjects"];
  weights: SyllabusView["courseWeights"];
}) {
  const t = useExtracted();
  const format = useFormatter();

  if (!weights?.source) {
    return null;
  }

  const { url } = weights.source;
  const heavier = getHeavierParts({ subjects, weights });

  const link = (chunks: React.ReactNode) => (
    <a className="hover:text-foreground soft-link" href={url} rel="noreferrer" target="_blank">
      {chunks}
    </a>
  );

  const values = {
    course: weights.course,
    institution: weights.institution,
    link,
    publisher: getSourceHost(url),
  };

  return (
    <PageSectionFooter>
      {heavier.length > 0
        ? t.rich(
            "{course} at {institution} counts {parts} more, so your plan gives them more of your time. Weights from <link>{publisher}</link>.",
            { ...values, parts: format.list(heavier, { type: "conjunction" }) },
          )
        : t.rich(
            "{course} at {institution} counts every part of the exam the same. Weights from <link>{publisher}</link>.",
            values,
          )}
    </PageSectionFooter>
  );
}
