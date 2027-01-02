"use client";

import { PersonPicker } from "@/components/people/person-picker";
import { useChange } from "@/components/use-change";
import { useRequestId } from "@/components/use-request-id";
import { changePathAction } from "@/lib/actions/path-actions";
import { findColleaguesAction } from "@/lib/actions/training-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";
import {
  type Choices,
  type Kind,
  PickKind,
  PickThing,
  PickWhen,
  PickWho,
  WordsField,
} from "./row-fields";
import { type PathRow, type PathThing, usePathRefusals, useRowTitle } from "./row-words";

type Draft = { thing: PathThing; whoName: string | null };

function holds(row: PathRow | null): { id: string; title: string } | null {
  const id =
    (row?.thing.kind === "learn" && row.thing.trainingId) ||
    (row?.thing.kind === "practice" && row.thing.situationId);

  return id && row?.picked ? { id, title: row.picked } : null;
}

const START = { at: null, day: 1 } as const;

const FIRST: Record<Kind, PathThing> = {
  do: { ...START, kind: "do", who: null, words: "" },
  learn: { ...START, kind: "learn", trainingId: null },
  meet: { ...START, kind: "meet", who: { kind: "buddy" }, words: "" },
  practice: { ...START, kind: "practice", situationId: null },
  say: { at: null, day: 20, kind: "say", who: { kind: "lead" }, words: "" },
};

function RowFields({
  choices,
  draft,
  onChange,
  onSomebody,
  people,
  row,
}: {
  choices: Choices;
  draft: Draft;
  onChange: (draft: Draft) => void;
  onSomebody: () => void;
  people: number;
  row: PathRow | null;
}) {
  const t = useExtracted();
  const { thing, whoName } = draft;
  const setThing = (next: PathThing) => onChange({ ...draft, thing: next });

  return (
    <DrawerContent className="flex flex-col gap-6 pt-2">
      {"words" in thing ? (
        <>
          <WordsField
            onChange={(words) => "words" in thing && setThing({ ...thing, words })}
            thing={thing}
          />
          <PickWho
            draft={{ thing, whoName }}
            onPick={(who) => {
              if (thing.kind === "do") {
                setThing({ ...thing, who });
              } else if (who && "words" in thing) {
                setThing({ ...thing, who });
              }
            }}
            onSomebody={onSomebody}
          />
        </>
      ) : (
        <PickThing choices={choices} held={holds(row)} onChange={setThing} thing={thing} />
      )}
      <PickWhen onChange={(when) => setThing({ ...thing, ...when })} thing={thing} />
      {people > 0 && (
        <p className="text-muted-foreground text-sm">
          {t({
            description: "In a sheet that changes a new person's first month: who else it changes.",
            message:
              "{count, plural, one {# person is in it now. It changes what they haven’t started.} other {# people are in it now. It changes what they haven’t started.}}",
            values: { count: people },
          })}
        </p>
      )}
    </DrawerContent>
  );
}

export function RowSheet({
  choices,
  company,
  day,
  onClose,
  pathId,
  people,
  row,
}: {
  choices: Choices;
  company: string;
  onClose: () => void;
  pathId: string;
  people: number;
  /** Null: a new one. */
  row: PathRow | null;
  /** When a new one starts, until somebody picks another day. */
  day?: number;
}) {
  const t = useExtracted();
  const titleOf = useRowTitle();
  const refusals = usePathRefusals();
  const saving = useChange();
  const takingOut = useChange();
  const { toRequestId } = useRequestId();
  const [draft, setDraft] = useState<Draft | null>(row);
  const [isPicking, setIsPicking] = useState(false);
  const busy = saving.pending || takingOut.pending;

  const title = row
    ? titleOf(row)
    : t({
        description: "Title of a sheet that adds something to a new person's first month.",
        message: "Add to the month",
      });

  if (draft && isPicking && "words" in draft.thing) {
    const { thing } = draft;

    return (
      <PersonPicker
        busy={false}
        company={company}
        find={findColleaguesAction}
        onClose={() => setIsPicking(false)}
        onPick={({ id: personId, name }) => {
          setDraft({ thing: { ...thing, who: { kind: "person", personId } }, whoName: name });
          setIsPicking(false);
        }}
        title={t({
          description: "[button] Title of a sheet that picks one person of a company by name.",
          message: "Pick somebody",
        })}
      />
    );
  }

  const save = () =>
    draft &&
    saving.change(
      () =>
        changePathAction(company, {
          change: {
            kind: "row",
            newId: toRequestId(draft.thing),
            rowId: row?.id,
            thing: draft.thing,
          },
          pathId,
        }),
      { onReady: onClose, refusals },
    );

  return (
    <Drawer onOpenChange={(open) => !open && !busy && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        {draft ? (
          <>
            <RowFields
              choices={choices}
              draft={draft}
              onChange={setDraft}
              onSomebody={() => setIsPicking(true)}
              people={people}
              row={row}
            />
            <DrawerFooter>
              {row && (
                <Button
                  busy={takingOut.pending}
                  disabled={saving.pending}
                  onClick={() =>
                    takingOut.change(
                      () =>
                        changePathAction(company, {
                          change: { kind: "takeOut", rowId: row.id },
                          pathId,
                        }),
                      { onReady: onClose, refusals },
                    )
                  }
                  size="lg"
                  variant="outline"
                >
                  {t({
                    description:
                      "[button] A button. Takes something out of a new person's first month.",
                    message: "Take it out",
                  })}
                </Button>
              )}
              <EnterButton
                busy={saving.pending}
                disabled={
                  takingOut.pending || ("words" in draft.thing && draft.thing.words.trim() === "")
                }
                onClick={save}
                size="lg"
              >
                {row ? t("Save") : t("Add")}
              </EnterButton>
            </DrawerFooter>
          </>
        ) : (
          <PickKind
            onPick={(kind) =>
              setDraft({
                thing: { ...FIRST[kind], ...(day !== undefined && { day }) },
                whoName: null,
              })
            }
          />
        )}
      </DrawerPopup>
    </Drawer>
  );
}
