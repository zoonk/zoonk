import { defineRule } from "@oxlint/plugins";

const OBJECT_TYPE_REFERENCES = new Set([
  "Array",
  "Date",
  "Map",
  "Promise",
  "ReadonlyArray",
  "Set",
  "WeakMap",
  "WeakSet",
]);

const COMPOSITE_TYPE_NODES = new Set(["TSIntersectionType", "TSUnionType"]);

const OBJECT_TYPE_NODES = new Set([
  "TSArrayType",
  "TSConstructorType",
  "TSFunctionType",
  "TSMappedType",
  "TSObjectKeyword",
  "TSTupleType",
  "TSTypeLiteral",
]);

function getTypeReferenceName(typeNode) {
  if (typeNode.type !== "TSTypeReference") {
    return null;
  }

  return typeNode.typeName.type === "Identifier" ? typeNode.typeName.name : null;
}

function isNextRouteParams(typeNode) {
  if (typeNode.type !== "TSIndexedAccessType") {
    return false;
  }

  const objectTypeName = getTypeReferenceName(typeNode.objectType);
  const indexType = typeNode.indexType;
  const indexName = indexType.type === "TSLiteralType" ? indexType.literal.value : null;

  return (
    (objectTypeName === "LayoutProps" || objectTypeName === "PageProps") && indexName === "params"
  );
}

function getTransparentType(typeNode) {
  if (typeNode.type === "TSParenthesizedType") {
    return typeNode.typeAnnotation;
  }

  if (typeNode.type === "TSTypeOperator" && typeNode.operator === "readonly") {
    return typeNode.typeAnnotation;
  }

  return null;
}

/** Imported types stay unreported: a syntax-only rule can't tell them from primitive unions. */
function isTypeReferenceObject({ typeAliases, typeNode, visitedAliases }) {
  if (typeNode.type !== "TSTypeReference") {
    return false;
  }

  const name = getTypeReferenceName(typeNode);

  if (!name) {
    return false;
  }

  if (OBJECT_TYPE_REFERENCES.has(name)) {
    return true;
  }

  const aliasedType = typeAliases.get(name);

  if (!aliasedType || visitedAliases.has(name)) {
    return false;
  }

  return isObjectType({
    typeAliases,
    typeNode: aliasedType,
    visitedAliases: new Set([...visitedAliases, name]),
  });
}

function isObjectType({ typeAliases, typeNode, visitedAliases = new Set() }) {
  const transparentType = getTransparentType(typeNode);

  if (transparentType) {
    return isObjectType({ typeAliases, typeNode: transparentType, visitedAliases });
  }

  if (COMPOSITE_TYPE_NODES.has(typeNode.type)) {
    return typeNode.types.some((member) =>
      isObjectType({ typeAliases, typeNode: member, visitedAliases }),
    );
  }

  if (OBJECT_TYPE_NODES.has(typeNode.type) || isNextRouteParams(typeNode)) {
    return true;
  }

  return isTypeReferenceObject({ typeAliases, typeNode, visitedAliases });
}

function getParamName(param) {
  if (param.type === "Identifier") {
    return param.name;
  }

  if (param.type === "ObjectPattern") {
    return "(destructured object)";
  }

  if (param.type === "AssignmentPattern" && param.left) {
    return getParamName(param.left);
  }

  return "(unknown)";
}

function isParamViolation({ param, typeAliases }) {
  if (param.type === "ObjectPattern") {
    return true;
  }

  if (param.type === "RestElement" || !param.typeAnnotation) {
    return false;
  }

  return isObjectType({ typeAliases, typeNode: param.typeAnnotation.typeAnnotation });
}

export default defineRule({
  createOnce(context) {
    let cacheImported;
    let cacheLocalName;
    let paramsToCheck;
    let typeAliases;

    return {
      before() {
        cacheImported = false;
        cacheLocalName = "cache";
        paramsToCheck = [];
        typeAliases = new Map();
      },

      after() {
        for (const param of paramsToCheck) {
          if (isParamViolation({ param, typeAliases })) {
            context.report({
              data: { name: getParamName(param) },
              loc: param.loc,
              messageId: "noObjectParams",
            });
          }
        }
      },

      TSTypeAliasDeclaration(node) {
        typeAliases.set(node.id.name, node.typeAnnotation);
      },

      ImportDeclaration(node) {
        if (node.source.value !== "react") {
          return;
        }

        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportSpecifier" && specifier.imported.name === "cache") {
            cacheImported = true;
            cacheLocalName = specifier.local?.name || "cache";
          }
        }
      },

      CallExpression(node) {
        if (!cacheImported) {
          return;
        }

        if (node.callee.type !== "Identifier" || node.callee.name !== cacheLocalName) {
          return;
        }

        const firstArg = node.arguments[0];

        if (!firstArg) {
          return;
        }

        const isFunctionArg =
          firstArg.type === "ArrowFunctionExpression" || firstArg.type === "FunctionExpression";

        if (!isFunctionArg) {
          return;
        }

        for (const param of firstArg.params) {
          const paramToCheck = param.type === "AssignmentPattern" ? param.left : param;
          paramsToCheck.push(paramToCheck);
        }
      },
    };
  },

  meta: {
    docs: {
      description:
        "Disallow object parameters in React's cache() function to prevent cache misses due to reference inequality",
    },
    messages: {
      noObjectParams:
        "Parameter '{{name}}' is an object type. React's cache() uses reference equality, so object parameters cause cache misses. Use primitive parameters instead.",
    },
    schema: [],
    type: "problem",
  },
});
