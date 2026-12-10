import { existsSync, readFileSync } from "node:fs";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { CliError } from "./errors.ts";
import { parseJson } from "./http.ts";

const EXAMPLES_FOLDER = new URL("../../main/src/lib/public/examples/mind-maps/", import.meta.url);

function readExamples(name: string): Record<string, unknown> {
  const file = new URL(name, EXAMPLES_FOLDER);
  const body = existsSync(file) ? parseJson(readFileSync(file, "utf8")) : null;

  if (!isJsonObject(body)) {
    throw new CliError(`Can't read the example mind maps in ${file.pathname}.`);
  }

  return body;
}

function toPicture(picture: unknown) {
  if (!isJsonObject(picture)) {
    return null;
  }

  return { height: picture.height, path: picture.url, width: picture.width };
}

/**
 * The marketing pages' example mind maps, one per language and example, read from Main's source,
 * which the server checks before seeding them as public maps.
 */
export function exampleMindMapsCommand(_args: string[], { apply }: { apply?: boolean }) {
  const outlines = readExamples("outlines.json");
  const pictures = readExamples("pictures.json");

  const maps = Object.entries(outlines).flatMap(([language, examples]) =>
    Object.entries(isJsonObject(examples) ? examples : {}).map(([key, structure]) => {
      const localePictures = pictures[language];
      const picture = isJsonObject(localePictures) ? localePictures[key] : null;

      return { key, language, picture: toPicture(picture), structure };
    }),
  );

  return {
    name: "request",
    request: {
      body: { apply: apply === true, maps },
      method: "POST",
      path: "/staff/mind-map-examples",
    },
  } as const;
}
