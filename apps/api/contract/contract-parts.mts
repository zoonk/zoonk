import { type Node, isObject } from "./native-union-names.mts";

const REFERENCE = "#/components/schemas/";

export function schemasIn(contract: Node): Node {
  const components = isObject(contract.components) ? contract.components : {};
  return isObject(components.schemas) ? components.schemas : {};
}

/** The operations of a contract, each with the key it sits at. */
export function operationsIn(contract: Node): { method: string; operation: Node; path: Node }[] {
  return Object.values(isObject(contract.paths) ? contract.paths : {})
    .filter((path) => isObject(path))
    .flatMap((path) =>
      Object.entries(path).flatMap(([method, operation]) =>
        isObject(operation) && isObject(operation.responses) ? [{ method, operation, path }] : [],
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
  const parts = isObject(components) ? { ...components, schemas: kept } : {};
  const used = reachable([rest, parts], schemas);

  for (const name of candidates.difference(used)) {
    Reflect.deleteProperty(schemas, name);
  }
}

function isDeprecated(value: unknown): boolean {
  return isObject(value) && value.deprecated === true;
}

function dropDeprecatedItems(list: unknown[]): unknown[] {
  const dropped = list.filter((item) => isDeprecated(item));
  list.splice(0, list.length, ...list.filter((item) => !isDeprecated(item)));
  return dropped;
}

/**
 * Takes out the fields and the choices of a union marked `deprecated`, which the API still takes or
 * sends and no new build may use.
 */
function dropDeprecatedParts(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return [...dropDeprecatedItems(value), ...value.flatMap((item) => dropDeprecatedParts(item))];
  }

  if (!isObject(value)) {
    return [];
  }

  const { properties, required } = value;

  const fields = isObject(properties)
    ? Object.entries(properties).filter(([, field]) => isDeprecated(field))
    : [];

  if (isObject(properties) && fields.length > 0) {
    const names = new Set(fields.map(([name]) => name));
    names.forEach((name) => Reflect.deleteProperty(properties, name));

    if (Array.isArray(required)) {
      value.required = required.filter((name) => !names.has(String(name)));
    }
  }

  return [
    ...fields.map(([, field]) => field),
    ...Object.values(value).flatMap((child) => dropDeprecatedParts(child)),
  ];
}

function dropDeprecatedOperations(contract: Node): unknown[] {
  const dropped = operationsIn(contract).filter(({ operation }) => isDeprecated(operation));
  dropped.forEach(({ method, path }) => Reflect.deleteProperty(path, method));

  const { paths } = contract;

  if (isObject(paths)) {
    contract.paths = Object.fromEntries(
      Object.entries(paths).filter(([, path]) => isObject(path) && Object.keys(path).length > 0),
    );
  }

  return dropped.map(({ operation }) => operation);
}

function copyOf(contract: object): Node {
  const copy: unknown = structuredClone(contract);
  return isObject(copy) ? copy : {};
}

/** The contract a build made today reads: what's `deprecated` stays only for older builds. */
export function withoutDeprecated(contract: object): Node {
  const copy = copyOf(contract);
  removeOrphans(copy, [...dropDeprecatedOperations(copy), ...dropDeprecatedParts(copy)]);
  return copy;
}

/** A push notification answers no request, so its data is named here instead of on an operation. */
export const PUSH_EVENTS = ["StudyReminderPush"];

/** The apps decode events by hand, so their clients are generated without them. */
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
