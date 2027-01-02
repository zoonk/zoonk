"use client";

import { SureDialog, useSure } from "@/components/app/sure-dialog";
import { saveRoleAction } from "@/lib/access-actions";
import { useSettingChange } from "@/lib/use-setting-change";
import { type SchoolArea } from "@zoonk/core/schools/access/areas";
import { type RoleAccess } from "@zoonk/core/schools/access/roles";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { LEVEL_RANK, type Level, LevelChoice } from "./level-choice";
import { type SeenRole } from "./role-table";
import { useAreaNames } from "./use-area-names";
import { useRoleProblems } from "./use-role-problems";

type Group = { areas: readonly SchoolArea[]; title: string };

/** Every part of the records, the ones a school day needs first. Each saves as it's picked. */
export function RoleAreas({
  hasFamilies,
  isTheirs,
  marks,
  own,
  role: { access: saved, name, reach, role },
  schoolId,
}: {
  hasFamilies: boolean;
  /** The reader has this role, so what it loses they lose too. */
  isTheirs: boolean;
  marks: string;
  /** What this reader has, since nobody gives what they don't. */
  own: RoleAccess;
  role: SeenRole;
  schoolId: string;
}) {
  const t = useExtracted();
  const areaNames = useAreaNames(marks);

  // A student at a university answers for themselves, so what's kept of how to reach them is their own.
  const names = hasFamilies
    ? areaNames
    : {
        ...areaNames,
        contacts: t({
          description: "How a school reaches its students and staff.",
          message: "Phones and addresses",
        }),
      };

  const { change } = useSettingChange(useRoleProblems());
  const [access, show] = useOptimistic(saved);
  const { ask, asked, dialog } = useSure(save);

  const groups: Group[] = [
    {
      areas: ["teaching", "work", "learning", "attendance", "marks", "results"],
      title: t({ description: "What happens in the classroom.", message: "In class" }),
    },
    { areas: ["notes", "care", "health"], title: t("About each student") },
    hasFamilies
      ? {
          areas: ["people", "classes", "contacts", "custody", "messages", "keys"],
          title: t("People and families"),
        }
      : {
          areas: ["people", "classes", "contacts", "keys"],
          title: t({
            description: "[school-people] Everyone at a school.",
            id: "schoolPeople",
            message: "People",
          }),
        },
    {
      areas: ["settings", "roles", "history", "exports", "money", "rounds"],
      title: t({ description: "How the school itself is run.", message: "The school" }),
    },
  ];

  function save({ area, level }: { area: SchoolArea; level: Level }) {
    const { [area]: _before, ...rest } = access;
    const next: RoleAccess = level === "none" ? rest : { ...rest, [area]: level };

    change(
      () =>
        saveRoleAction({
          access: next,
          own: name === null ? null : { name, reach },
          role,
          schoolId,
        }),
      { show: () => show(next) },
    );
  }

  function pick(area: SchoolArea, level: Level) {
    const before = LEVEL_RANK[access[area] ?? "none"];
    const isLess = LEVEL_RANK[level] < before;

    // Nobody gives what they don't have, so taking this away can't be put back with another press.
    if (isLess && (isTheirs || before > LEVEL_RANK[own[area] ?? "none"])) {
      ask({ area, level });
    } else {
      save({ area, level });
    }
  }

  return (
    <div className="flex flex-col gap-9">
      {groups.map(({ areas, title }) => (
        <PageSection key={title}>
          <PageSectionTitle>{title}</PageSectionTitle>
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
        </PageSection>
      ))}
      <SureDialog
        action={t({ description: "Ends someone's role at a school.", message: "Take away" })}
        description={t({
          description:
            "Under the question of taking part of a school's records away from a role: whoever does it won't be allowed to undo it.",
          message: "You may not be able to give it back.",
        })}
        {...dialog}
        title={t({
          description:
            "Asked before a role at a school sees or changes less of one part of its records, such as Health.",
          message: "Take away “{part}”?",
          values: { part: asked ? names[asked.area] : "" },
        })}
        variant="destructive"
      />
    </div>
  );
}
