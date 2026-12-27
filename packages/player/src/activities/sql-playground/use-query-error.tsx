import { useExtracted } from "next-intl";
import { RunText } from "../_sandbox/run-failure";

/** SQLite's own words for what a first query gets wrong. */
const NO_COLUMN = /^no such column: (?<name>.+)$/u;
const NO_TABLE = /^no such table: (?<name>.+)$/u;
const UNFINISHED = "incomplete input";
const SYNTAX = /^near "(?<word>[^"]+)": syntax error$/u;

function named(pattern: RegExp, message: string): string | undefined {
  return Object.values(pattern.exec(message)?.groups ?? {})[0];
}

/** Why a query didn't run, in the learner's language when it's a mistake a beginner makes. */
export function useQueryError() {
  const t = useExtracted();

  function queryError(message: string): React.ReactNode {
    if (message === UNFINISHED) {
      return t("The query isn’t finished yet.");
    }

    const column = named(NO_COLUMN, message);

    if (column) {
      return t("The query can’t find a column called {name}. Check its name and FROM.", {
        name: column,
      });
    }

    const table = named(NO_TABLE, message);

    if (table) {
      return t("There’s no table called {name}.", { name: table });
    }

    const word = named(SYNTAX, message);

    return word ? (
      t("The query stops making sense at {word}.", { word })
    ) : (
      <RunText>{message}</RunText>
    );
  }

  return queryError;
}
