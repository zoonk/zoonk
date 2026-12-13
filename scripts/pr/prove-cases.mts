import { parseSync } from "oxc-parser";

export type TestCase = {
  bodyEnd: number;
  bodyStart: number;
  expectLines: number[];
  /** The last line of the statement each `expect` starts, by its first line: a failure reports any of them. */
  expectEnds: Record<number, number>;
  /**
   * Lines of the `expect` calls every passing run reaches: none sits in a loop, a branch, a `try`
   * or a nested function (a `test.step` body included, since `step.skip` can end it), and no
   * `return` comes before it.
   */
  straightLines: number[];
  line: number;
  /** Describe titles, then the test's own; a describe titled by an expression is `null`. */
  titlePath: (string | null)[];
};

type Node = { [key: string]: unknown; end: number; start: number; type: string };

function isNode(value: unknown): value is Node {
  return typeof value === "object" && value !== null && "type" in value && "start" in value;
}

function children(node: Node): Node[] {
  return Object.values(node).flatMap((value) => {
    if (Array.isArray(value)) {
      return value.filter((item) => isNode(item));
    }

    return isNode(value) ? [value] : [];
  });
}

function calleeNames(callee: unknown): string[] {
  if (!isNode(callee)) {
    return [];
  }

  if (callee.type === "Identifier" && typeof callee.name === "string") {
    return [callee.name];
  }

  if (callee.type === "MemberExpression" && isNode(callee.property)) {
    return [...calleeNames(callee.object), ...calleeNames(callee.property)];
  }

  return [];
}

const TEST_NAMES = new Set(["it", "test"]);
const TEST_MODIFIERS = new Set(["concurrent", "fails", "fixme", "only", "sequential", "skip"]);

const DESCRIBE_MODIFIERS = new Set([
  "concurrent",
  "only",
  "parallel",
  "sequential",
  "serial",
  "skip",
]);

function kindOf(callee: unknown): "describe" | "test" | undefined {
  const [first, ...rest] = calleeNames(callee);

  if (first === "describe" && rest.every((name) => DESCRIBE_MODIFIERS.has(name))) {
    return "describe";
  }

  if (
    first === "test" &&
    rest[0] === "describe" &&
    rest.slice(1).every((name) => DESCRIBE_MODIFIERS.has(name))
  ) {
    return "describe";
  }

  if (first && TEST_NAMES.has(first) && rest.every((name) => TEST_MODIFIERS.has(name))) {
    return "test";
  }

  return undefined;
}

function title(argument: unknown): string | undefined {
  if (!isNode(argument)) {
    return undefined;
  }

  if (argument.type === "Literal" && typeof argument.value === "string") {
    return argument.value;
  }

  if (
    argument.type === "TemplateLiteral" &&
    Array.isArray(argument.expressions) &&
    argument.expressions.length === 0 &&
    Array.isArray(argument.quasis)
  ) {
    const quasi: unknown = argument.quasis.at(0);
    const value = isNode(quasi) ? quasi.value : undefined;

    return typeof value === "object" && value !== null && "cooked" in value
      ? String(value.cooked)
      : undefined;
  }

  return undefined;
}

const BRANCHES = new Set([
  "CatchClause",
  "ConditionalExpression",
  "DoWhileStatement",
  "ForInStatement",
  "ForOfStatement",
  "ForStatement",
  "IfStatement",
  "LogicalExpression",
  "SwitchStatement",
  "TryStatement",
  "WhileStatement",
]);

const FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionDeclaration", "FunctionExpression"]);

function isExpectCall(node: Node): boolean {
  return node.type === "CallExpression" && calleeNames(node.callee)[0] === "expect";
}

function lineAt(starts: number[], offset: number): number {
  let low = 0;
  let high = starts.length - 1;

  while (low < high) {
    const middle = Math.ceil((low + high) / 2);

    if ((starts[middle] ?? 0) <= offset) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  return low + 1;
}

/** A hook's lines fall outside every test's callback, so a failure there can't count as the test's. */
export function findTestCases(path: string, source: string): TestCase[] {
  const { errors, program } = parseSync(path, source);

  if (errors.length > 0) {
    throw new Error(`${path} doesn't parse: ${errors[0]?.message ?? "unknown error"}`);
  }

  const starts = [0, ...[...source.matchAll(/\n/gu)].map((match) => match.index + 1)];
  const cases: TestCase[] = [];

  type Found = { end: number; line: number; straight: boolean };

  function findExpects(node: Node, straight: boolean, end: number): Found[] {
    const statementEnd =
      node.type.endsWith("Statement") || node.type === "VariableDeclaration"
        ? lineAt(starts, node.end - 1)
        : end;

    const own = isExpectCall(node)
      ? [{ end: statementEnd, line: lineAt(starts, node.start), straight }]
      : [];

    const below = straight && !BRANCHES.has(node.type) && !FUNCTIONS.has(node.type);

    return [...own, ...children(node).flatMap((child) => findExpects(child, below, statementEnd))];
  }

  /** A `return` in a helper the test declares returns from the helper, not the test. */
  function returnLines(node: Node): number[] {
    const own = node.type === "ReturnStatement" ? [lineAt(starts, node.start)] : [];

    return [
      ...own,
      ...children(node).flatMap((child) => (FUNCTIONS.has(child.type) ? [] : returnLines(child))),
    ];
  }

  function visit(node: Node, describes: (string | null)[]) {
    if (node.type === "CallExpression" && Array.isArray(node.arguments)) {
      const kind = kindOf(node.callee);
      const name = title(node.arguments[0]);

      const callback = node.arguments.find(
        (argument): argument is Node =>
          isNode(argument) &&
          (argument.type === "ArrowFunctionExpression" || argument.type === "FunctionExpression"),
      );

      if (kind === "describe" && callback) {
        for (const child of children(callback)) {
          visit(child, [...describes, name ?? null]);
        }

        return;
      }

      if (kind === "test" && name !== undefined && callback) {
        const body = isNode(callback.body) ? callback.body : callback;
        const found = findExpects(body, true, lineAt(starts, callback.end - 1));
        const firstReturn = Math.min(...returnLines(body));

        cases.push({
          bodyEnd: lineAt(starts, callback.end - 1),
          bodyStart: lineAt(starts, callback.start),
          expectEnds: Object.fromEntries(found.map(({ end, line }) => [line, end])),
          expectLines: [...new Set(found.map(({ line }) => line))],
          line: lineAt(starts, node.start),
          straightLines: [
            ...new Set(
              found
                .filter(({ line, straight }) => straight && line < firstReturn)
                .map(({ line }) => line),
            ),
          ],
          titlePath: [...describes, name],
        });

        return;
      }
    }

    for (const child of children(node)) {
      visit(child, describes);
    }
  }

  for (const statement of program.body) {
    if (isNode(statement)) {
      visit(statement, []);
    }
  }

  return cases;
}

/** An unknown describe title matches any. */
export function sameTitle(reported: string[], found: (string | null)[]): boolean {
  return (
    reported.length === found.length &&
    found.every((part, index) => part === null || part === reported[index])
  );
}

export function titleText(titlePath: (string | null)[]): string {
  return titlePath.map((part) => part ?? "…").join(" › ");
}
