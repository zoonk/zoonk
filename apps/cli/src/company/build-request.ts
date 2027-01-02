import { readFileSync } from "node:fs";
import { isJsonObject } from "../../../../packages/utils/src/json.ts";
import { usageError } from "../errors.ts";
import { type ApiRequest, parseJson } from "../http.ts";
import { COMPANY } from "../program.ts";
import { type CompanyCommand, type CompanyOption, type Group, toFlag } from "./commands.ts";
import { describeUsage } from "./help.ts";

const STANDARD_INPUT = 0;

type Given = Record<string, boolean | string | undefined>;

type Asked = { command: CompanyCommand; group: Group };

function wrongUsage(asked: Asked, problem: string) {
  return usageError(`${problem} Usage: ${describeUsage(asked)}`, COMPANY.command);
}

function readRequestFile(asked: Asked, file: string): Record<string, unknown> {
  const text = (() => {
    try {
      return readFileSync(file === "-" ? STANDARD_INPUT : file, "utf8");
    } catch {
      throw wrongUsage(asked, `Can't read ${file}.`);
    }
  })();

  const body = parseJson(text);

  if (!isJsonObject(body)) {
    throw wrongUsage(asked, `${file} isn't a JSON object.`);
  }

  return body;
}

function fillPath(command: CompanyCommand, args: readonly string[]): string {
  return command.arguments.reduce(
    (path, name, index) => path.replace(`{${name}}`, encodeURIComponent(args[index] ?? "")),
    command.path,
  );
}

/** `Number("")` is 0, which takes a monthly limit away, so only digits are read as a number. */
function readValue(asked: Asked, { name, type }: CompanyOption, value: boolean | string) {
  if (type !== "integer") {
    return value;
  }

  if (!/^\d+$/u.test(String(value))) {
    throw wrongUsage(asked, `--${toFlag(name)} takes a whole number.`);
  }

  return Number(value);
}

/** What a command asks, at its address under the company's own. */
export function buildRequest({
  args,
  given,
  ...asked
}: Asked & { args: string[]; given: Given }): ApiRequest {
  const { command } = asked;
  const expected = command.arguments.length + (command.request ? 1 : 0);

  if (args.length !== expected) {
    throw wrongUsage(asked, `"${command.command}" takes ${expected} argument(s).`);
  }

  const known = new Map(command.options.map((option) => [toFlag(option.name), option]));
  const unknown = Object.keys(given).find((flag) => given[flag] !== undefined && !known.has(flag));

  if (unknown) {
    throw wrongUsage(asked, `"${command.command}" has no --${unknown} option.`);
  }

  const values = Object.fromEntries(
    [...known].flatMap(([flag, option]) => {
      const value = given[flag];
      return value === undefined ? [] : [[option.name, readValue(asked, option, value)]];
    }),
  );

  const path = fillPath(command, args);

  if (command.method === "POST") {
    const body = command.request ? readRequestFile(asked, args.at(-1) ?? "") : values;
    return { body, method: "POST", path };
  }

  const query = new URLSearchParams(
    Object.entries(values).map(([name, value]) => [name, String(value)]),
  ).toString();

  return { method: "GET", path: query ? `${path}?${query}` : path };
}
