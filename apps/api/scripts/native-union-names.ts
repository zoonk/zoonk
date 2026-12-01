export type Node = Record<string, unknown>;
export type Resolve = (value: unknown) => Node | undefined;

export type NativeDocument = {
  components?: { schemas?: Node; responses?: object };
  paths?: object;
};

export function isObject(value: unknown): value is Node {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function object(value: unknown): Node | undefined {
  return isObject(value) ? value : undefined;
}

function namePart(value: string) {
  return value.replaceAll(
    /(?:^|[^a-z0-9]+)(?<first>[a-z0-9])|[^a-z0-9]+$/giu,
    (_, first?: string) => first?.toUpperCase() ?? "",
  );
}

function tagSuffix(key: string, values: unknown[]) {
  const literals = values.filter(
    (value): value is string | boolean =>
      (typeof value === "string" && value !== "__unknown_api_value__") ||
      typeof value === "boolean",
  );

  if (literals.length !== 1) {
    return;
  }

  const [literal] = literals;

  return typeof literal === "boolean"
    ? namePart(key) + namePart(String(literal))
    : namePart(String(literal));
}

const TAG_FIELDS = [
  "kind",
  "status",
  "format",
  "template",
  "question",
  "field",
  "decision",
  "mode",
  "rule",
  "variant",
  "measure",
  "mock",
  "isExample",
];

const SHAPE_NAMES: Record<string, (branch: Node, required: string[]) => string> = {
  AnytimeMockInputShape: () => "Practice",
  CoursePlanEstimate: (_, required) => (required.includes("firstDay") ? "Calendar" : "Areas"),
  LibraryLessonStartInputOpening: () => "Day",
  MistakePracticeAnswerInput: (_, required) => (required.includes("stepId") ? "Step" : "Item"),
  OnboardingDraftEdit: (fields) => {
    const names = object(fields.field)?.enum;
    return Array.isArray(names) && names.includes("title") ? "Name" : "Details";
  },
  PlayableLibraryStep: () => "LanguageExercise",
  TutorToolOffer: () => "Country",
};

function branchName({
  owner,
  branch,
  fallback,
}: {
  owner: string;
  branch: Node;
  fallback: boolean;
}) {
  if (fallback) {
    return "Unknown";
  }

  if (typeof branch.title === "string") {
    return namePart(branch.title);
  }

  const fields = object(branch.properties) ?? {};

  const required = Array.isArray(branch.required)
    ? branch.required.filter((field): field is string => typeof field === "string")
    : [];

  const mockTag = object(fields.mock)?.enum;

  if ((owner === "StudyCheckpoint" || owner === "StudyCheckpointRef") && Array.isArray(mockTag)) {
    return mockTag[0] === true ? "Mock" : "Lesson";
  }

  for (const key of TAG_FIELDS) {
    const values = object(fields[key])?.enum;

    const suffix =
      Array.isArray(values) && required.includes(key) ? tagSuffix(key, values) : undefined;

    if (suffix) {
      return suffix;
    }
  }

  const shape = Object.hasOwn(SHAPE_NAMES, owner) ? SHAPE_NAMES[owner] : undefined;

  return (
    shape?.(fields, required) ??
    (required.length > 0
      ? required
          .toSorted()
          .map((key) => namePart(key))
          .join("")
      : "Empty")
  );
}

function nestedSchema({
  value,
  owner,
  visit,
}: {
  value: unknown;
  owner: string;
  visit: (value: unknown, owner: string) => void;
}) {
  const node = object(value);

  if (!node) {
    return;
  }

  if (object(node.schema)) {
    visit(node.schema, owner);
    return;
  }

  for (const [key, child] of Object.entries(node)) {
    if (key !== "examples" && key !== "example") {
      nestedSchema({ owner: owner + namePart(key), value: child, visit });
    }
  }
}

export function nameNativeUnionBranches(document: NativeDocument, fallbackBranches: Set<Node>) {
  document.components ??= {};
  const { components } = document;
  components.schemas ??= {};
  const { schemas } = components;

  function visit(value: unknown, owner: string) {
    const schema = object(value);

    if (!schema) {
      return;
    }

    const branches = schema.oneOf ?? schema.anyOf;

    if (Array.isArray(branches)) {
      branches.forEach((candidate: unknown, index) => {
        const branch = object(candidate);

        if (branch?.type !== "object" || branch.$ref) {
          return;
        }

        const name = owner + branchName({ branch, fallback: fallbackBranches.has(branch), owner });

        if (Object.hasOwn(schemas, name)) {
          throw new Error(
            `Native union branch name already exists: ${name}. Give the branch an explicit schema ID.`,
          );
        }

        schemas[name] = branch;
        branches[index] = { $ref: `#/components/schemas/${name}` };
        visit(branch, name);
      });
    }

    for (const [key, property] of Object.entries(object(schema.properties) ?? {})) {
      visit(property, owner + namePart(key));
    }

    visit(schema.items, `${owner}Item`);
    visit(schema.additionalProperties, `${owner}Value`);

    if (Array.isArray(schema.allOf)) {
      schema.allOf.forEach((part: unknown, index) => visit(part, `${owner}${index || ""}`));
    }
  }

  for (const [name, schema] of Object.entries(schemas)) {
    visit(schema, name);
  }

  for (const path of Object.values(document.paths ?? {})) {
    for (const operation of Object.values(object(path) ?? {})) {
      const id = object(operation)?.operationId;

      if (typeof id === "string") {
        nestedSchema({ owner: namePart(id), value: operation, visit });
      }
    }
  }

  for (const [name, response] of Object.entries(components.responses ?? {})) {
    nestedSchema({ owner: name, value: response, visit });
  }
}
