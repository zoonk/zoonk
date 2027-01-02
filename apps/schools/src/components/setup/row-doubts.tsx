"use client";

import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type Asking, ListQuestion } from "./list-question";

type Doubt = SeenImport["doubts"]["rows"][number];

function useWhere() {
  const t = useExtracted();

  return ({ row, sheet }: Doubt) => {
    const line = String(row);

    return sheet
      ? t({
          description: "Where a person is in the file: {sheet} is a spreadsheet tab's name.",
          message: "{sheet}, line {line}",
          values: { line, sheet },
        })
      : t("Line {line}", { line });
  };
}

/** A line whose name only somebody who knows them can say. */
export function NameDoubt({
  asking,
  doubt,
  left,
}: {
  asking: Asking;
  doubt: Doubt;
  /** How many more like it come after. */
  left: number;
}) {
  const t = useExtracted();
  const toWhere = useWhere();
  const formId = useId();
  const { id, name, problem, row, value } = doubt;
  // "Sofia07" isn't her name, and one with a letter lost is there but for that letter.
  const [typed, setTyped] = useState(problem === "name" ? "" : value);

  const title =
    name && problem !== "short"
      ? t({
          description:
            "Asks for a student's real name. {name} is what the list has, such as “Sofia07”.",
          message: "What’s {name}’s name?",
          values: { name },
        })
      : t("Who is on line {line}?", { line: String(row) });

  return (
    <ListQuestion
      asking={asking}
      line={
        <FactSegments
          facts={[
            toWhere(doubt),
            left > 0 &&
              t({
                description: "How many more questions like this one come after it.",
                message: "{count, number} more after this",
                values: { count: left },
              }),
          ]}
        />
      }
      send={{ form: formId, isReady: typed.trim() !== "" }}
      title={title}
    >
      <form
        className="flex flex-col gap-3"
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();

          if (typed.trim()) {
            asking.onAnswer({ rows: { [id]: { name: typed.trim() } } });
          }
        }}
      >
        <Input
          aria-label={title}
          autoComplete="off"
          autoFocus
          className="keep-touch-size h-14 rounded-xl px-4 text-lg md:text-lg"
          enterKeyHint="next"
          onChange={(event) => setTyped(event.target.value)}
          spellCheck={false}
          value={typed}
        />
        <Button
          className="self-center"
          onClick={() => asking.onAnswer({ rows: { [id]: { skip: true } } })}
          size="lg"
          variant="ghost"
        >
          {name
            ? t({
                description:
                  "[button] Leaves one student of a list out of what's brought in. {name} is what the list has, such as “Sofia07”.",
                message: "Don’t add {name}",
                values: { name },
              })
            : t({
                description: "[button] Leaves one line of a list out of what's brought in.",
                message: "Don’t add this line",
              })}
        </Button>
      </form>
    </ListQuestion>
  );
}

/** Birth dates written in a way nobody can read. A whole column often is, so they're one page, and none has to be filled. */
export function BirthDatesDoubt({ asking, doubts }: { asking: Asking; doubts: Doubt[] }) {
  const t = useExtracted();
  const formId = useId();
  const [typed, setTyped] = useState<Partial<Record<string, string>>>({});

  return (
    <ListQuestion
      asking={asking}
      send={{ form: formId, isReady: true }}
      title={t("When were they born?")}
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();

          asking.onAnswer({
            rows: Object.fromEntries(
              doubts.map(({ id }) => [id, { birthDate: typed[id] || null }]),
            ),
          });
        }}
      >
        <ListGroup>
          {doubts.map(({ id, name, value }) => (
            <ListRow className="items-center" key={id}>
              <ListRowContent>
                <ListRowTitle>{name}</ListRowTitle>
                <ListRowDescription>
                  {t({
                    description:
                      "Under a student's name: the birth date exactly as their list has it, which we couldn't read.",
                    message: "Your list says {value}",
                    values: { value },
                  })}
                </ListRowDescription>
              </ListRowContent>
              <Input
                aria-label={t("When {name} was born", { name })}
                className="w-40 shrink-0"
                onChange={(event) => setTyped({ ...typed, [id]: event.target.value })}
                type="date"
                value={typed[id] ?? ""}
              />
            </ListRow>
          ))}
        </ListGroup>
      </form>
    </ListQuestion>
  );
}
