"use client";

import { addTownSchoolsAction } from "@/lib/town-actions";
import { SCHOOLS_PATH } from "@/lib/town-paths";
import { useChange } from "@/lib/use-change";
import { type TownInvited } from "@zoonk/core/schools/town/invite-leaders";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { type CardSchool } from "@zoonk/print/print-cards";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Pager } from "../look/pager";
import { ThingHead } from "../look/thing-head";
import { InviteBar, LeaderCodes } from "./invite-bar";
import { LeaderForm, LeaderRow, type WaitingSchool } from "./leader-row";
import { type TypedLeader, readPastedLeaders } from "./pasted-leaders";
import { type Sending, sendInTurns, toKnown, toPrint, toSend } from "./send-leaders";
import { useSayInvited, useSayUnplaced } from "./use-invite-words";

/** Nobody was invited to it, nor is anybody deciding if it's the town's. */
const isOpen = ({ invited, isAsked }: WaitingSchool) => !invited && !isAsked;

/**
 * Who runs each school nobody is in yet, asked of one school at a time or pasted from a spreadsheet into all of them.
 * The rest of each school is its principal's to bring.
 */
export function InviteLeaders({
  only,
  schools,
  town,
  townId,
}: {
  /** The page is about this school alone. */
  only: string | undefined;
  schools: readonly WaitingSchool[];
  town: CardSchool;
  townId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const sayInvited = useSayInvited();
  const sayUnplaced = useSayUnplaced();
  const [typed, setTyped] = useState<ReadonlyMap<string, TypedLeader>>(new Map());
  const [isTable, setIsTable] = useState(false);

  const [atId, setAtId] = useState(
    only ?? schools.find((school) => isOpen(school))?.id ?? schools[0]?.id,
  );

  const [sentSoFar, setSentSoFar] = useState(0);
  const [printing, setPrinting] = useState<readonly TownInvited[] | null>(null);

  const { change, pending } = useChange({
    notConfirmed: t("We’re still checking who answers for your town."),
  });

  const shown = only ? schools.filter(({ id }) => id === only) : schools;

  const at = Math.max(
    0,
    shown.findIndex(({ id }) => id === atId),
  );

  const asked = shown[at];
  const after = [...shown.slice(at + 1), ...shown.slice(0, at)];
  const leaderOf = (school: WaitingSchool) => typed.get(school.id) ?? toKnown(school);
  const onPaper = shown.flatMap((school) => toPrint(school));

  const ready = shown.flatMap((school) =>
    toSend({ again: only !== undefined, leader: leaderOf(school), school }),
  );

  const sendAll = (people: readonly Sending[]) => sendInTurns({ onSent: setSentSoFar, people });

  const invite = () =>
    change(() => sendAll(ready), {
      onDone: ({ invited, skipped }) => {
        const emailed = invited.filter(({ sent }) => sent === "emailed").length;

        if (!sayInvited({ emailed, invited, skipped })) {
          return;
        }

        const sentIds = new Set(ready.map(({ schoolId }) => schoolId));
        const next = after.find((school) => isOpen(school) && !sentIds.has(school.id));

        if (next && !isTable) {
          setAtId(next.id);
        } else if (emailed > 0) {
          router.push(SCHOOLS_PATH);
        }
      },
    });

  const print = () =>
    change(() => sendAll(onPaper), { onDone: ({ invited }) => setPrinting(invited) });

  const ask = (lineId: string) =>
    change(() =>
      addTownSchoolsAction({ names: [], officialSchoolIds: [lineId], schoolId: townId }),
    );

  function paste(from: string, text: string): boolean {
    const pasted = readPastedLeaders({ from, schools: shown, text });

    if (!pasted) {
      return false;
    }

    const { leaders, unplaced } = pasted;
    setTyped(new Map([...typed, ...leaders]));

    sayUnplaced(unplaced);
    return true;
  }

  const write = (school: WaitingSchool) => (leader: TypedLeader) =>
    setTyped(new Map([...typed, [school.id, leader]]));

  return (
    <>
      {isTable ? (
        <div className="flex flex-col gap-6">
          <ThingHead title={t("Who runs each school?")} />
          <ListGroup>
            {shown.map((school) => (
              <LeaderRow
                key={school.id}
                leader={leaderOf(school)}
                onAsk={ask}
                onChange={write(school)}
                onPaste={(text) => paste(school.id, text)}
                pending={pending}
                school={school}
              />
            ))}
          </ListGroup>
        </div>
      ) : (
        asked && (
          <div className="mx-auto flex w-full max-w-md flex-col gap-6">
            <Pager
              className="-mb-3 self-end"
              current={at + 1}
              of={shown.length}
              open={{ onClick: () => setAtId(after[0]?.id) }}
            />
            <LeaderForm
              key={asked.id}
              leader={leaderOf(asked)}
              onAsk={ask}
              onChange={write(asked)}
              pending={pending}
              school={asked}
            />
            {shown.length > 1 && (
              <Button
                className="self-start"
                edge="start"
                onClick={() => setIsTable(true)}
                type="button"
                variant="ghost"
              >
                {t({
                  description:
                    "[button] Opens a table of a town's schools, where the office pastes every principal from a spreadsheet.",
                  message: "Paste everybody at once",
                })}
              </Button>
            )}
          </div>
        )
      )}
      <InviteBar
        isOne={!isTable && ready.length < 2}
        onInvite={invite}
        onPrint={print}
        pending={pending}
        sentSoFar={sentSoFar}
        toInvite={ready.length}
        toPrint={onPaper.length}
      />
      <LeaderCodes invited={printing} onDone={() => setPrinting(null)} town={town} />
    </>
  );
}
