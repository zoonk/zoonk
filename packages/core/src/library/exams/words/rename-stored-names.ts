import { isJsonObject } from "@zoonk/utils/json";

/** An exam's names as plans stored them, by the name each now has. */
export type ExamRenames = ReadonlyMap<string, string>;

type Json = Record<string, unknown>;

const GRAPH_SKILL_LISTS = ["skills", "optionSkills", "extraSkills"] as const;

const SETTING_NAME_LISTS = [
  "examSubjects",
  "focusAreas",
  "pastBasicsAreas",
  "reducedAreas",
  "skippedAreas",
] as const;

function renameText(value: unknown, names: ExamRenames): unknown {
  return typeof value === "string" ? (names.get(value) ?? value) : value;
}

function renameList(value: unknown, names: ExamRenames): unknown {
  return Array.isArray(value) ? value.map((item: unknown) => renameText(item, names)) : value;
}

/** Rewrites only the keys a record has, so a rename adds nothing to what was stored. */
function renameKeys({
  change,
  keys,
  record,
}: {
  change: (value: unknown) => unknown;
  keys: readonly string[];
  record: Json;
}): Json {
  const changed = new Map<string, unknown>(
    keys.flatMap((key) => (key in record ? [[key, change(record[key])] as const] : [])),
  );

  return { ...record, ...Object.fromEntries(changed) };
}

function renameEach(value: unknown, change: (record: Json) => Json): unknown {
  return Array.isArray(value)
    ? value.map((item: unknown) => (isJsonObject(item) ? change(item) : item))
    : value;
}

function renameRecord(value: unknown, change: (record: Json) => Json): unknown {
  return isJsonObject(value) ? change(value) : value;
}

function renameSkill(skill: Json, names: ExamRenames): Json {
  const named = renameKeys({
    change: (value) => renameText(value, names),
    keys: ["area", "subject"],
    record: skill,
  });

  const withTopics = renameKeys({
    change: (value) => renameList(value, names),
    keys: ["topics"],
    record: named,
  });

  return renameKeys({
    change: (domain) =>
      isJsonObject(domain)
        ? renameKeys({
            change: (value) => renameText(value, names),
            keys: ["name"],
            record: domain,
          })
        : domain,
    keys: ["domain"],
    record: withTopics,
  });
}

/**
 * A plan graph, or an exam's shared one, with each area, subject, topic and syllabus heading under
 * its new name: taken, set-aside and extra skills alike.
 */
export function renameGraphNames(graph: unknown, names: ExamRenames): unknown {
  return isJsonObject(graph)
    ? renameKeys({
        change: (skills) => renameEach(skills, (skill) => renameSkill(skill, names)),
        keys: GRAPH_SKILL_LISTS,
        record: graph,
      })
    : graph;
}

function renameChoice(choice: Json, names: ExamRenames): Json {
  const grouped = renameKeys({
    change: (value) => renameText(value, names),
    keys: ["group"],
    record: choice,
  });

  return renameKeys({
    change: (value) => renameList(value, names),
    keys: ["subjects"],
    record: grouped,
  });
}

/** A plan's settings with its picks and its focused, skipped and reduced areas renamed. */
export function renameSettingNames(settings: unknown, names: ExamRenames): unknown {
  if (!isJsonObject(settings)) {
    return settings;
  }

  const listed = renameKeys({
    change: (value) => renameList(value, names),
    keys: SETTING_NAME_LISTS,
    record: settings,
  });

  const picked = renameKeys({
    change: (choices) => renameEach(choices, (choice) => renameChoice(choice, names)),
    keys: ["examChoices"],
    record: listed,
  });

  return renameKeys({
    change: (parts) =>
      renameEach(parts, (part) =>
        renameKeys({ change: (value) => renameText(value, names), keys: ["area"], record: part }),
      ),
    keys: ["focusParts"],
    record: picked,
  });
}

function renameCriteria(record: Json, key: string, names: ExamRenames): Json {
  return renameKeys({
    change: (criteria) =>
      renameEach(criteria, (criterion) =>
        renameKeys({ change: (value) => renameText(value, names), keys: [key], record: criterion }),
      ),
    keys: ["criteria"],
    record,
  });
}

function renameWritingPlacement(writing: Json, names: ExamRenames): Json {
  const named = renameKeys({
    change: (value) => renameText(value, names),
    keys: ["part", "subject"],
    record: writing,
  });

  return renameKeys({
    change: (value) =>
      Array.isArray(value) && value.every((subject) => typeof subject === "string")
        ? value.map((subject) => names.get(subject) ?? subject).toSorted()
        : value,
    keys: ["chosenSubjects"],
    record: named,
  });
}

export function renameWritingNames(content: unknown, names: ExamRenames): unknown {
  return renameRecord(content, (item) => {
    const withRubric = renameKeys({
      change: (rubric) =>
        renameEach(rubric, (entry) =>
          renameKeys({
            change: (value) => renameText(value, names),
            keys: ["criterion", "description"],
            record: entry,
          }),
        ),
      keys: ["rubric"],
      record: item,
    });

    return renameKeys({
      change: (value) =>
        renameRecord(value, (writing) =>
          renameKeys({
            change: (grading) =>
              renameRecord(grading, (sheet) => renameCriteria(sheet, "text", names)),
            keys: ["grading"],
            record: renameCriteria(renameWritingPlacement(writing, names), "name", names),
          }),
        ),
      keys: ["writing"],
      record: withRubric,
    });
  });
}

/** An exam's name as a result kept it: the name alone, or the name and the role after a comma. */
export function renameResultName(examName: string, names: ExamRenames): string {
  const whole = names.get(examName);

  if (whole !== undefined) {
    return whole;
  }

  const [name, ...role] = examName.split(", ");
  const rest = role.join(", ");

  return name !== undefined && rest
    ? `${names.get(name) ?? name}, ${names.get(rest) ?? rest}`
    : examName;
}
