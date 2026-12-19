import { listExamParts } from "@zoonk/ai/tasks/research/exam-parts";
import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { isValidTimeZone } from "@zoonk/utils/time-zone";
import { type ChoiceGroup, listChoiceGroups } from "../../exams/choices/choice-groups";
import { type ReusePolicy } from "../sources/source-contract";
import { findConfirmedChoices, toChoiceGroups } from "./blueprint-choices";
import { type BlueprintContent, type ExamStructure, examDateSchema } from "./blueprint-contract";
import { type FactEntry } from "./blueprint-fact-claims";
import { type KeptFacts, keptOr, toKeptFacts } from "./blueprint-kept";
import { toTestedLanguage } from "./blueprint-language";
import { toMock } from "./blueprint-mock-content";
import { type ExtractionDocument } from "./blueprint-passages";
import { findKeptGroups, toSubject } from "./blueprint-subject-content";
import { toChoiceGroup } from "./choice-counts";
import { keepExamParts } from "./format-sections";
import {
  getFormatShares,
  isFormatShare,
  isObjectiveFormat,
  toFormatDetails,
} from "./format-shares";
import { isObjectiveTestUnread } from "./objective-test";

type Extraction = BlueprintExtraction;

const CLOCK_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/u;

function keepItems<T>({ items, kept, prefix }: { items: T[]; kept: KeptFacts; prefix: string }) {
  return items.flatMap((item, index) => {
    const id = `${prefix}.${index}`;
    const found = kept.get(id)?.[0];
    return found ? [{ found, id, item }] : [];
  });
}

/** The stored contract's own check, which also refuses a day the month doesn't have. */
export function isValidDate(value: string): boolean {
  return examDateSchema.shape.date.safeParse(value).success;
}

function toStartTime(value: string | null): string | null {
  return value && CLOCK_TIME_PATTERN.test(value) ? value : null;
}

function toTimeZone(value: string | null): string | null {
  return value && isValidTimeZone(value) ? value : null;
}

function keepRealChoices({
  choiceGroups,
  subjects,
}: Pick<ExamStructure, "choiceGroups" | "subjects">): Pick<
  ExamStructure,
  "choiceGroups" | "subjects"
> {
  const choices = listChoiceGroups({ choiceGroups, subjects });
  const names = new Set(subjects.map((subject) => subject.name));
  const isReal = (name: string) => choices.some((choice) => choice.name === name);

  return {
    choiceGroups: choiceGroups?.flatMap((group) => {
      const fixedPicks = choices.find((choice) => choice.name === group.name)?.fixedPicks;
      return isReal(group.name) ? [toChoiceGroup({ ...group, fixedPicks })] : [];
    }),
    subjects: subjects.map(({ choiceGroup, onlyFor, partOf, ...subject }) => {
      const options = choiceGroup ? [] : keepRealOptions({ choices, onlyFor: onlyFor ?? [] });

      return {
        ...subject,
        ...(choiceGroup && isReal(choiceGroup) && { choiceGroup }),
        ...(options.length > 0 && { onlyFor: options }),
        ...(partOf && partOf !== subject.name && names.has(partOf) && { partOf }),
      };
    }),
  };
}

/** Options of the exam's choices only, and none when they name every option: then every candidate sits it. */
function keepRealOptions({
  choices,
  onlyFor,
}: {
  choices: readonly ChoiceGroup<ExamStructure["subjects"][number]>[];
  onlyFor: readonly string[];
}): string[] {
  const named = new Set(onlyFor);
  const touched = choices.filter((choice) => choice.options.some(({ name }) => named.has(name)));
  const options = touched.flatMap((choice) => choice.options.map(({ name }) => name));
  const isEveryone = options.every((name) => named.has(name));

  return isEveryone ? [] : options.filter((name) => named.has(name));
}

function withFormatShares({ extraction, kept }: { extraction: Extraction; kept: KeptFacts }) {
  const shares = getFormatShares(
    extraction.formats.map((format, index) => ({
      count:
        kept.has(`formats.${index}`) && kept.has(`formats.${index}.count`)
          ? (format.count ?? null)
          : null,
      kind: format.kind,
      sections: format.sections,
    })),
  );

  return extraction.formats.map((format, index) => ({ ...format, share: shares[index] }));
}

function countFormatQuestions({ extraction, kept }: { extraction: Extraction; kept: KeptFacts }) {
  const counts = extraction.formats.flatMap((format, index) => {
    if (!isObjectiveFormat(format.kind)) {
      return [];
    }

    const { count } = format;
    const citations = kept.has(`formats.${index}`) ? kept.get(`formats.${index}.count`) : undefined;
    const isTotal = count?.per === "exam" && count.unit === "questions";

    return [isTotal && citations ? { citations, value: count.value } : null];
  });

  if (counts.length === 0 || counts.includes(null)) {
    return null;
  }

  const citations = counts.flatMap((count) => count?.citations ?? []);

  return {
    citations: [...new Map(citations.map((item) => [JSON.stringify(item), item])).values()],
    questions: counts.reduce((sum, count) => sum + (count?.value ?? 0), 0),
  };
}

/** A section stored as its modules is named by them, so a format tied to it stays tied. */
function toModuleParts({
  mock,
  sections,
}: {
  mock: ExamStructure["mock"];
  sections: readonly string[];
}): string[] {
  return sections.flatMap((name) => {
    const modules = (mock?.sections ?? [])
      .map((section) => section.name)
      .filter((section) => section.startsWith(`${name}, module `));

    return modules.length > 0 ? modules : [name];
  });
}

function toStructure({
  documents,
  extraction,
  kept,
}: {
  documents: ExtractionDocument[];
  extraction: Extraction;
  kept: KeptFacts;
}): ExamStructure {
  const groups = findKeptGroups({ extraction, kept });

  const counted = toChoiceGroups({ extraction, kept });
  const choices = findConfirmedChoices({ extraction, kept });

  const { choiceGroups, subjects } = keepRealChoices({
    choiceGroups: counted,
    subjects: keepItems({ items: extraction.subjects, kept, prefix: "subjects" }).map(
      ({ found, id, item }) => toSubject({ choices, documents, found, groups, id, item, kept }),
    ),
  });

  const mock = toMock({
    extraction,
    kept,
    partNames: [
      ...groups,
      ...subjects.flatMap((subject) => [subject.name, ...(subject.otherGroups ?? [])]),
    ],
    subjects,
  });

  const parts = listExamParts({ mock, subjects });

  return {
    ...(choiceGroups && choiceGroups.length > 0 && { choiceGroups }),
    formats: keepItems({
      items: withFormatShares({ extraction, kept }),
      kept,
      prefix: "formats",
    }).map(({ found, id, item }) => ({
      citation: found,
      description:
        item.kind === "other"
          ? item.description
          : keptOr({ gap: "", id: `${id}.description`, kept, value: item.description }),
      kind: item.kind,
      options: keptOr({ gap: null, id: `${id}.options`, kept, value: item.options }),
      ...toFormatDetails({
        ...item,
        sections: keepExamParts({
          parts,
          sections: toModuleParts({ mock, sections: item.sections }),
        }),
      }),
      ...(item.partialCredit && kept.has(`${id}.partialCredit`)
        ? { partialCredit: item.partialCredit }
        : {}),
      ...(isFormatShare(item.share) ? { share: item.share } : {}),
    })),
    mock,
    rules: keepItems({ items: extraction.rules, kept, prefix: "rules" }).map(({ found, item }) => ({
      citation: found,
      kind: item.kind,
      text: item.text,
    })),
    subjects,
    testedLanguage: toTestedLanguage({ extraction, kept }),
  };
}

export function toBlueprintContent({
  documents,
  extraction,
  facts,
  noticeUrl,
  sourceHash,
  supportedIds,
}: {
  documents: ExtractionDocument[];
  extraction: BlueprintExtraction;
  facts: FactEntry[];
  noticeUrl: string | null;
  sourceHash: string;
  supportedIds: string[];
}): BlueprintContent {
  const kept = toKeptFacts({ facts, supportedIds });
  const { edition } = extraction;

  const formatTotal = kept.has("edition.questionCount")
    ? null
    : countFormatQuestions({ extraction, kept });

  return {
    edition: {
      check: null,
      citations:
        kept.get("edition.year") ??
        kept.get("edition.questionCount") ??
        formatTotal?.citations ??
        [],
      dates: keepItems({ items: extraction.dates, kept, prefix: "dates" })
        .filter(({ item }) => isValidDate(item.date))
        .map(({ found, id, item }) => ({
          citation: found,
          date: item.date,
          kind: item.kind,
          label: item.label,
          startTime: keptOr({
            gap: null,
            id: `${id}.startTime`,
            kept,
            value: toStartTime(item.startTime),
          }),
        })),
      noticeUrl,
      oneDatePerCandidate: edition.oneDatePerCandidate,
      questionCount: keptOr({
        gap: formatTotal?.questions ?? null,
        id: "edition.questionCount",
        kept,
        value: edition.questionCount,
      }),
      sourceHash,
      sourceIds: documents.map((document) => document.sourceId),
      timeZone: toTimeZone(edition.timeZone),
      year: keptOr({ gap: null, id: "edition.year", kept, value: edition.year }),
    },
    structure: toStructure({ documents, extraction, kept }),
    topicFrequency: keepItems({
      items: extraction.topicFrequency,
      kept,
      prefix: "topicFrequency",
    }).map(({ found, item }) => ({
      appearances: item.appearances,
      basis: item.basis,
      citation: found,
      level: item.level,
      subject: item.subject,
      topic: item.topic,
    })),
  };
}

function describesExam({ edition, structure }: BlueprintContent): boolean {
  return (
    structure.formats.length > 0 ||
    structure.mock !== null ||
    structure.rules.length > 0 ||
    edition.dates.length > 0 ||
    edition.questionCount !== null ||
    structure.subjects.some((subject) => subject.questions !== null || subject.weight !== null)
  );
}

export function isUsableBlueprint({
  content,
  shared,
}: {
  content: BlueprintContent;
  shared: boolean;
}): boolean {
  const { edition, structure } = content;

  const plans =
    structure.subjects.length > 0 || (structure.mock !== null && edition.dates.length > 0);

  return plans && (!shared || (describesExam(content) && !isObjectiveTestUnread(content)));
}

export function toReusePolicy({
  extraction,
  facts,
  supportedIds,
}: {
  extraction: BlueprintExtraction;
  facts: FactEntry[];
  supportedIds: string[];
}): { policy: ReusePolicy; sourceId: string } | null {
  const citation = toKeptFacts({ facts, supportedIds }).get("reusePolicy")?.[0];
  const { pastQuestions } = extraction.reusePolicy;

  if (!citation || pastQuestions === "unknown") {
    return null;
  }

  return {
    policy: { basis: citation.passage, honorTakedowns: true, pastQuestions, termsUrl: null },
    sourceId: citation.sourceId,
  };
}
