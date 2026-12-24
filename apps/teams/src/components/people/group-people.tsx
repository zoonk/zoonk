"use client";

import { useChange } from "@/components/use-change";
import { changeGroupPeopleAction, findGroupPeopleAction } from "@/lib/actions/company-actions";
import { ROW_FOLD_CLASS } from "@zoonk/learn/_components/list-group";
import { Input } from "@zoonk/ui/components/input";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { PeopleChecks } from "./people-checks";
import { SaveSheet } from "./save-sheet";

const PAUSE_MS = 200;

type Found = { id: string; isIn: boolean; name: string };

/** Everybody a name finds, with whoever is in the team first. Null while they're looked for. */
function useFound({
  company,
  groupId,
  search,
}: {
  company: string;
  groupId: string;
  search: string;
}): readonly Found[] | null {
  const [found, setFound] = useState<readonly Found[] | null>(null);

  useEffect(() => {
    let isCurrent = true;

    const timer = setTimeout(async () => {
      const { data } = await safeAsync(() => findGroupPeopleAction(company, { groupId, search }));

      if (isCurrent) {
        setFound(data ?? []);
      }
    }, PAUSE_MS);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [company, groupId, search]);

  return found;
}

/** Who's in a team, each with a tick. Ticking puts somebody in, and unticking takes them out. */
export function GroupPeople({
  company,
  group: { id: groupId, name },
  onClose,
}: {
  company: string;
  group: { id: string; name: string };
  onClose: () => void;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [search, setSearch] = useState("");
  const [changed, setChanged] = useState<ReadonlyMap<string, boolean>>(new Map());
  const found = useFound({ company, groupId, search });
  const people = found ?? [];

  const listChanged = (isAdded: boolean) =>
    [...changed].flatMap(([id, isIn]) => (isIn === isAdded ? [id] : []));

  return (
    <SaveSheet
      busy={pending}
      className="h-[80dvh] sm:h-auto"
      description={t({
        description: "Under a list of a team's people with ticks: what being in it does.",
        message:
          "Whoever comes in gets what {team} gets. Whoever leaves keeps only what they started.",
        values: { team: name },
      })}
      disabled={changed.size === 0}
      onClose={onClose}
      onSave={() =>
        change(
          () =>
            changeGroupPeopleAction(company, {
              groups: [{ add: listChanged(true), groupId, remove: listChanged(false) }],
            }),
          { onReady: onClose },
        )
      }
      title={t({
        description: "Title of a list of the people of a team. {team} is its name.",
        message: "People in {team}",
        values: { team: name },
      })}
    >
      <Input
        aria-label={t("Search people")}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t("Search people")}
        type="search"
        value={search}
      />
      <div aria-busy={found === null} className={cn(ROW_FOLD_CLASS, "sm:h-80 sm:overflow-y-auto")}>
        {found?.length === 0 ? (
          <p className="text-muted-foreground py-3 text-sm">{t("Nobody by that name")}</p>
        ) : (
          <PeopleChecks
            label={t("People")}
            onChange={(ids) =>
              setChanged((before) => {
                const next = new Map(before);

                for (const { id, isIn } of people) {
                  if (ids.includes(id) === isIn) {
                    next.delete(id);
                  } else {
                    next.set(id, !isIn);
                  }
                }

                return next;
              })
            }
            people={people}
            value={people.flatMap(({ id, isIn }) => ((changed.get(id) ?? isIn) ? [id] : []))}
          />
        )}
      </div>
    </SaveSheet>
  );
}
