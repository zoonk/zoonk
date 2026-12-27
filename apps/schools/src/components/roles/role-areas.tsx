"use client";

import { type SchoolArea } from "@zoonk/core/schools/access/areas";
import { type RoleAccess } from "@zoonk/core/schools/access/roles";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useExtracted } from "next-intl";
import { type Level, LevelChoice } from "./level-choice";
import { useAreaNames } from "./use-area-names";

type Group = { areas: readonly SchoolArea[]; title: string };

/** Every part of the records, the ones a school day needs first. */
export function RoleAreas({
  access,
  marks,
  onChange,
  own,
  saved,
}: {
  access: RoleAccess;
  marks: string;
  onChange: (access: RoleAccess) => void;
  /** What this reader has, since nobody gives what they don't. */
  own: RoleAccess;
  saved: RoleAccess;
}) {
  const t = useExtracted();
  const names = useAreaNames(marks);

  const groups: Group[] = [
    {
      areas: ["teaching", "work", "learning", "attendance", "marks", "results"],
      title: t({ description: "What happens in the classroom.", message: "In class" }),
    },
    { areas: ["notes", "care", "health"], title: t("About each student") },
    {
      areas: ["people", "classes", "contacts", "custody", "messages", "keys"],
      title: t("People and families"),
    },
    {
      areas: ["settings", "roles", "history", "exports", "money", "rounds"],
      title: t({ description: "How the school itself is run.", message: "The school" }),
    },
  ];

  function pick(area: SchoolArea, level: Level) {
    const { [area]: _before, ...rest } = access;
    onChange(level === "none" ? rest : { ...rest, [area]: level });
  }

  return (
    <div className="flex flex-col gap-8">
      {groups.map(({ areas, title }) => (
        <section className="flex flex-col gap-1" key={title}>
          <h2 className="text-sm font-semibold">{title}</h2>
          <ListGroup>
            {areas.map((area) => (
              <ListRow className="items-center" key={area}>
                <ListRowContent>
                  <ListRowTitle>{names[area]}</ListRowTitle>
                </ListRowContent>
                <LevelChoice
                  area={area}
                  label={names[area]}
                  most={own[area] ?? "none"}
                  onChange={(level) => pick(area, level)}
                  saved={saved[area] ?? "none"}
                  value={access[area] ?? "none"}
                />
              </ListRow>
            ))}
          </ListGroup>
        </section>
      ))}
    </div>
  );
}
