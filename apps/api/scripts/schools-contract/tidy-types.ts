type Schemas = Record<string, unknown>;
type Document = { components?: { responses?: unknown; schemas?: Schemas }; paths?: unknown };

/**
 * What the generator puts after a type's name for how it's answered. No name of ours ends like it: with
 * `Output`, `ActivityExpected` as answered took the name of our own `ActivityExpectedOutput`.
 */
export const ANSWERED = "WhenAnswered";

const REFERENCE = /"#\/components\/schemas\/(?<name>[^"]+)"/gu;

function listNames(value: unknown): string[] {
  return [...JSON.stringify(value ?? null).matchAll(REFERENCE)].flatMap(
    ({ groups }) => groups?.name ?? [],
  );
}

function findUsed({ components, paths }: Document): Set<string> {
  const used = new Set<string>();
  const waiting = listNames([components?.responses, paths]);

  for (const name of waiting) {
    if (!used.has(name)) {
      used.add(name);
      waiting.push(...listNames(components?.schemas?.[name]));
    }
  }

  return used;
}

/** Whether both say the same: an answer is only written as closed to what isn't declared. */
function isSame(first: unknown, second: unknown): boolean {
  const [one, other] = [first, second].map((schema) =>
    JSON.stringify(schema).replaceAll(',"additionalProperties":false', ""),
  );

  return one === other;
}

/**
 * The generator writes what we name by hand as if it were sent and answered, so what's only answered comes out
 * twice. This keeps one of what's the same, under its own name, and calls the answered one of two `…Output`.
 */
export function tidyTypes<Made extends Document>(document: Made): Made {
  const schemas = document.components?.schemas ?? {};
  const used = findUsed(document);

  const names = new Map(
    [...used].map((name) => {
      if (!name.endsWith(ANSWERED)) {
        return [name, name];
      }

      const plain = name.slice(0, -ANSWERED.length);
      const isOne = !used.has(plain) || isSame(schemas[plain], schemas[name]);
      return [name, isOne ? plain : `${plain}Output`];
    }),
  );

  const kept = Object.fromEntries(
    [...used].toSorted().map((name) => [names.get(name) ?? name, schemas[name]]),
  );

  const text = JSON.stringify({
    ...document,
    components: { ...document.components, schemas: kept },
  }).replaceAll(
    REFERENCE,
    (_, name: string) => `"#/components/schemas/${names.get(name) ?? name}"`,
  );

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The same document, with fewer names.
  return JSON.parse(text) as Made;
}
