import { type CodeSnippet } from "../_utils/insert-at-cursor";

type Table = { columns: readonly { name: string }[]; name: string };
type NamedSnippet = CodeSnippet & { label: string; name: string };

/** Every query needs these, so they're always there. */
const FIRST_WORDS = ["SELECT", "FROM"];

const OTHER_WORDS = ["WHERE", "AND", "OR", "ORDER BY", "DESC", "GROUP BY", "COUNT(*)"];

/** The words this query takes, then the tables' and columns' names: a phone types them in one press. */
export function sqlSnippets({
  solution,
  tables,
}: {
  solution: string;
  tables: readonly Table[];
}): NamedSnippet[] {
  const query = ` ${solution.toUpperCase().replaceAll(/\s+/gu, " ")} `;
  const words = [...FIRST_WORDS, ...OTHER_WORDS.filter((word) => query.includes(` ${word}`))];

  const all = [
    ...words.map((word) => ({ before: `${word} `, label: word, name: word })),
    ...tables.flatMap((table) => [
      { before: `${table.name} `, label: table.name, name: table.name },
      ...table.columns.map(({ name }) => ({ before: `${name} `, label: name, name })),
    ]),
  ];

  return all.filter(
    (snippet, index) => all.findIndex((item) => item.label === snippet.label) === index,
  );
}
