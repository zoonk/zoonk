import { normalizeString } from "@zoonk/utils/string";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { type ExamWords } from "../../library/exams/words/exam-words";
import { namesMatchInFull } from "../_utils/name-match";
import { type ExamPicks } from "./exam-choices";

type Subject = ExamStructure["subjects"][number];

function labels(subject: Subject) {
  return [subject.name, subject.shortName].flatMap((name) => (name ? [normalizeString(name)] : []));
}

function unique<T>(items: readonly T[]) {
  return items.length === 1 ? items[0] : undefined;
}

function matchSubject(subject: Subject, candidates: readonly Subject[]) {
  const exact = unique(candidates.filter((item) => item.name === subject.name));

  if (exact) {
    return exact;
  }

  const names = labels(subject);
  const matches = candidates.filter((item) => labels(item).some((name) => names.includes(name)));

  if (matches.length > 0) {
    return unique(matches);
  }

  if (subject.choiceGroup) {
    const expanded = candidates.filter(
      (item) => item.choiceGroup && namesMatchInFull(subject.name, item.name),
    );

    if (expanded.length > 0) {
      return unique(expanded);
    }
  }

  // A single broad topic like reading can be shared by a replacement language.
  if (subject.topics.length < 2) {
    return null;
  }

  return unique(
    candidates.filter(
      (item) =>
        Boolean(item.choiceGroup) === Boolean(subject.choiceGroup) &&
        item.topics.length === subject.topics.length &&
        item.topics.every((topic) => subject.topics.includes(topic)),
    ),
  );
}

export function examSubjectRenames({
  before,
  after,
}: {
  before: ExamStructure;
  after: ExamStructure;
}) {
  const names = new Map<string, string>();
  const groups = new Map<string, Set<string>>();

  before.subjects.forEach((subject) => {
    const next = matchSubject(subject, after.subjects);

    if (!next || matchSubject(next, before.subjects) !== subject) {
      return;
    }

    if (subject.name !== next.name) {
      names.set(subject.name, next.name);
    }

    if (subject.choiceGroup && next.choiceGroup) {
      const mapped = groups.get(subject.choiceGroup) ?? new Set<string>();
      mapped.add(next.choiceGroup);
      groups.set(subject.choiceGroup, mapped);
    }
  });

  for (const [old, mapped] of groups) {
    const next = unique([...mapped]);

    if (next && next !== old && !after.subjects.some((subject) => subject.choiceGroup === old)) {
      names.set(old, next);
    }
  }

  return names;
}

export function linkedExamRenames({
  before,
  after,
  picks,
}: {
  before?: ExamStructure | null;
  after: ExamStructure;
  picks: ExamPicks;
}) {
  const names = before ? examSubjectRenames({ after, before }) : new Map<string, string>();

  picks.examChoices.forEach((choice) => {
    const group = names.get(choice.group) ?? choice.group;
    const inGroup = after.subjects.filter((subject) => subject.choiceGroup === group);

    const candidates =
      inGroup.length > 0 ? inGroup : after.subjects.filter((subject) => subject.choiceGroup);

    const picked = choice.subjects.map((name) => {
      const value = names.get(name) ?? name;

      return (
        candidates.find((subject) => subject.name === value) ??
        unique(candidates.filter((subject) => labels(subject).includes(normalizeString(value))))
      );
    });

    const target = picked[0]?.choiceGroup;

    if (!target || !picked.every((subject) => subject?.choiceGroup === target)) {
      return;
    }

    if (target !== choice.group) {
      names.set(choice.group, target);
    }

    choice.subjects.forEach((name, index) => {
      const next = picked[index]?.name;

      if (next && next !== name) {
        names.set(name, next);
      }
    });
  });

  return names;
}

export function translatedExamRenames({
  after,
  before,
  official,
  words,
}: {
  after: ExamStructure;
  before: ExamStructure;
  official: Map<string, string>;
  words: ExamWords | null;
}) {
  if (!words) {
    return official;
  }

  const translated = new Set(Object.values(words));
  const areas = new Map<string, string>();

  for (const [old, next] of official) {
    const from = words[old];
    const to = words[next];

    if (from && to && from !== to) {
      areas.set(from, to);
    }
  }

  for (const [from, to] of examSubjectRenames({ after, before })) {
    if (!areas.has(from) && translated.has(to)) {
      areas.set(from, to);
    }
  }

  return areas;
}
