import { type Node, type Resolve, isObject } from "./native-union-names";

function requiredOutside({ left, right }: { left: Node; right: Node }) {
  const fields = right.properties;

  return (
    Array.isArray(left.required) &&
    isObject(fields) &&
    left.required.some((key) => typeof key === "string" && !Object.hasOwn(fields, key))
  );
}

function closedObjects(variants: unknown[], resolve: Resolve) {
  const objects = variants.map((variant) => resolve(variant));
  return objects.every((node): node is Node => node?.additionalProperties === false) ? objects : [];
}

function exclusiveObjects(branches: Node[]) {
  return (
    branches.length > 0 &&
    branches.every((left) =>
      branches.every((right) => left === right || requiredOutside({ left, right })),
    )
  );
}

function hasOverlappingBranches(branches: Node[]) {
  return branches.some((left) =>
    branches.some(
      (right) =>
        left !== right &&
        !requiredOutside({ left, right }) &&
        requiredOutside({ left: right, right: left }),
    ),
  );
}

function prepareAppleUnion({
  node,
  resolve,
  isTagged,
  schemas,
  swiftDispatchOverrides,
}: {
  node: Node;
  resolve: Resolve;
  isTagged: (node: Node) => boolean;
  schemas: Node;
  swiftDispatchOverrides: Set<unknown>;
}) {
  const variants = node.oneOf ?? node.anyOf;

  if (!Array.isArray(variants)) {
    return;
  }

  const tagged = isTagged(node);
  const branches = closedObjects(variants, resolve);

  if (!tagged && !swiftDispatchOverrides.has(node) && hasOverlappingBranches(branches)) {
    const name = Object.keys(schemas).find((key) => schemas[key] === node);

    throw new Error(
      `Overlapping response union ${name ?? "(inline)"}. Use a disjoint required string tag or an explicit Swift decoder before opening its objects.`,
    );
  }

  if (node.anyOf && (tagged || exclusiveObjects(branches))) {
    node.oneOf = variants;
    delete node.anyOf;
  }
}

export function openAppleResponses({
  responseNodes,
  resolve,
  isTagged,
  schemas,
}: {
  responseNodes: Set<Node>;
  resolve: Resolve;
  isTagged: (node: Node) => boolean;
  schemas: Node;
}) {
  const swiftDispatchOverrides = new Set([
    schemas.StudyDay,
    schemas.StudyCheckpoint,
    schemas.StudyCheckpointRef,
  ]);

  for (const node of responseNodes) {
    prepareAppleUnion({ isTagged, node, resolve, schemas, swiftDispatchOverrides });
  }

  for (const node of responseNodes) {
    if (node.additionalProperties === false) {
      delete node.additionalProperties;
    }
  }
}

function booleanLiteral(field: Node | undefined) {
  const values = field?.enum;

  return field?.type === "boolean" &&
    Array.isArray(values) &&
    values.length === 1 &&
    typeof values[0] === "boolean"
    ? values[0]
    : undefined;
}

function markBooleanTag(field: Node, value: boolean) {
  const serializer = value ? "TrueLiteralSerializer" : "FalseLiteralSerializer";
  field["x-field-extra-annotation"] = `@Serializable(with = com.zoonk.api.${serializer}::class)`;
}

function markBooleanUnion(node: Node, resolve: Resolve) {
  const variants = node.oneOf ?? node.anyOf;

  if (!Array.isArray(variants) || variants.length !== 2) {
    return;
  }

  const left = resolve(variants[0]);
  const right = resolve(variants[1]);

  if (
    !isObject(left?.properties) ||
    !isObject(right?.properties) ||
    !Array.isArray(left.required) ||
    !Array.isArray(right.required)
  ) {
    return;
  }

  for (const key of left.required) {
    if (typeof key === "string" && right.required.includes(key)) {
      const field = resolve(left.properties[key]);
      const other = resolve(right.properties[key]);
      const first = booleanLiteral(field);
      const second = booleanLiteral(other);

      if (field && other && first !== undefined && second !== undefined && first !== second) {
        markBooleanTag(field, first);
        markBooleanTag(other, second);
      }
    }
  }
}

export function markAndroidBooleanTags(responseNodes: Set<Node>, resolve: Resolve) {
  for (const node of responseNodes) {
    markBooleanUnion(node, resolve);
  }
}
