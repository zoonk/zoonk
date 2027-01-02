import { Fragment } from "react";

const CELL = /\s*\|\s*/u;

type Block = { cells: string[][]; kind: "table" } | { kind: "line"; text: string };

/** What a writer lined up with bars is a table on the board, and any other line is itself. */
export function toBoardBlocks(text: string): Block[] {
  const blocks: Block[] = [];

  for (const line of text.split("\n")) {
    const cells = line.split(CELL);
    const last = blocks.at(-1);

    if (cells.length < 2) {
      blocks.push({ kind: "line", text: line });
    } else if (last?.kind === "table" && last.cells[0]?.length === cells.length) {
      last.cells.push(cells);
    } else {
      blocks.push({ cells: [cells], kind: "table" });
    }
  }

  return blocks;
}

/** What goes on the board, as it's written there. */
export function BoardText({ text }: { text: string }) {
  return (
    <div data-slot="board-text">
      {toBoardBlocks(text).map((block, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- What's written on a board never reorders.
        <Fragment key={index}>
          {block.kind === "line" ? (
            <p>{block.text}</p>
          ) : (
            <table>
              <tbody>
                {block.cells.map((row, at) => (
                  // oxlint-disable-next-line react/no-array-index-key -- See above.
                  <tr key={at}>
                    {row.map((cell, column) => (
                      // oxlint-disable-next-line react/no-array-index-key -- See above.
                      <td key={column}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Fragment>
      ))}
    </div>
  );
}
