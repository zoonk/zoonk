export type Node = Record<string, unknown>;

export function isNode(value: unknown): value is Node {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const REFERENCE = "#/components/schemas/";

export function schemasIn(contract: Node): Node {
  const components = isNode(contract.components) ? contract.components : {};
  return isNode(components.schemas) ? components.schemas : {};
}

/** The operations of a contract, each with the key it sits at. */
export function operationsIn(contract: Node): { method: string; operation: Node; path: Node }[] {
  return Object.values(isNode(contract.paths) ? contract.paths : {})
    .filter((path) => isNode(path))
    .flatMap((path) =>
      Object.entries(path).flatMap(([method, operation]) =>
        isNode(operation) && isNode(operation.responses) ? [{ method, operation, path }] : [],
      ),
    );
}

function referencedNames(value: unknown): string[] {
  return [...JSON.stringify(value ?? null).matchAll(/"#\/components\/schemas\/(?<name>[^"]+)"/gu)]
    .map((match) => match.groups?.name)
    .filter((name) => name !== undefined);
}

function reachable(roots: unknown, schemas: Node): Set<string> {
  const found = new Set<string>();
  const waiting = referencedNames(roots);

  for (const name of waiting) {
    if (!found.has(name)) {
      found.add(name);
      waiting.push(...referencedNames(schemas[name]));
    }
  }

  return found;
}

/** Removes from `contract` the schemas nothing uses once `dropped` is gone; one that was never used stays. */
function removeOrphans(contract: Node, dropped: unknown[]) {
  const schemas = schemasIn(contract);
  const candidates = reachable(dropped, schemas);

  const kept = Object.fromEntries(
    Object.entries(schemas).filter(([name]) => !candidates.has(name)),
  );

  const { components, ...rest } = contract;
  const parts = isNode(components) ? { ...components, schemas: kept } : {};
  const used = reachable([rest, parts], schemas);

  for (const name of candidates.difference(used)) {
    Reflect.deleteProperty(schemas, name);
  }
}

function isDeprecated(value: unknown): boolean {
  return isNode(value) && value.deprecated === true;
}

/** Takes out the fields marked `deprecated`, which the API still sends and no new build may read. */
function dropDeprecatedFields(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => dropDeprecatedFields(item));
  }

  if (!isNode(value)) {
    return [];
  }

  const { properties, required } = value;

  const fields = isNode(properties)
    ? Object.entries(properties).filter(([, field]) => isDeprecated(field))
    : [];

  if (isNode(properties) && fields.length > 0) {
    const names = new Set(fields.map(([name]) => name));
    names.forEach((name) => Reflect.deleteProperty(properties, name));

    if (Array.isArray(required)) {
      value.required = required.filter((name) => !names.has(String(name)));
    }
  }

  return [
    ...fields.map(([, field]) => field),
    ...Object.values(value).flatMap((child) => dropDeprecatedFields(child)),
  ];
}

function dropDeprecatedOperations(contract: Node): unknown[] {
  const dropped = operationsIn(contract).filter(({ operation }) => isDeprecated(operation));
  dropped.forEach(({ method, path }) => Reflect.deleteProperty(path, method));

  const { paths } = contract;

  if (isNode(paths)) {
    contract.paths = Object.fromEntries(
      Object.entries(paths).filter(([, path]) => isNode(path) && Object.keys(path).length > 0),
    );
  }

  return dropped.map(({ operation }) => operation);
}

function copyOf(contract: object): Node {
  const copy: unknown = structuredClone(contract);
  return isNode(copy) ? copy : {};
}

/** The contract a build made today reads: `deprecated` fields and operations stay only for older builds. */
export function withoutDeprecated(contract: object): Node {
  const copy = copyOf(contract);
  removeOrphans(copy, [...dropDeprecatedOperations(copy), ...dropDeprecatedFields(copy)]);
  return copy;
}

/** A push notification answers no request, so its data is named here instead of on an operation. */
export const PUSH_EVENTS = ["StudyReminderPush"];

/** The apps decode events by hand, so the contracts their clients are generated from leave them out. */
export function withoutEvents(contract: object): Node {
  const copy = copyOf(contract);
  const streams = operationsIn(copy).filter(({ operation }) => "x-events" in operation);

  const events = [
    ...PUSH_EVENTS,
    ...streams.map(({ operation }) => String(operation["x-events"])),
  ].map((name) => ({ $ref: `${REFERENCE}${name}` }));

  streams.forEach(({ operation }) => delete operation["x-events"]);
  removeOrphans(copy, events);
  return copy;
}
