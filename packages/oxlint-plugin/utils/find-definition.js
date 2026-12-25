export function findDefinition({ node, sourceCode }) {
  for (let scope = sourceCode.getScope(node); scope; scope = scope.upper) {
    const definition = scope.set.get(node.name)?.defs[0];

    if (definition) {
      return definition;
    }
  }

  return null;
}
