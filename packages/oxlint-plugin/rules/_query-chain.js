/** Prisma's query chains: `prisma.orm.public.Goal.where(...).select(...).first()`. */

const WRITES = /^(?:create|delete|update|upsert)/u;

function methodName(call) {
  return call.callee.type === "MemberExpression" && call.callee.property.type === "Identifier"
    ? call.callee.property.name
    : null;
}

/** The model a chain starts from, when `node` is `x.orm.public.Model`. */
export function queriedModel(node) {
  return node.type === "MemberExpression" &&
    !node.computed &&
    node.object.type === "MemberExpression" &&
    node.object.property.name === "public"
    ? node.property.name
    : null;
}

/** Every call chained on `node`, in order: its method and arguments. */
export function chainedCalls(node) {
  const calls = [];
  let link = node;

  while (link.parent?.type === "MemberExpression" && link.parent.object === link) {
    const call = link.parent.parent;

    if (call?.type !== "CallExpression" || call.callee !== link.parent) {
      break;
    }

    calls.push({ args: call.arguments, name: methodName(call), node: call });
    link = call;
  }

  return calls;
}

export function isWrite(calls) {
  return calls.some(({ name }) => WRITES.test(name ?? ""));
}
