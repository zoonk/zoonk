"use client";

import { useDayWords, useDueWords } from "@/components/given/day";
import { toFacePerson } from "@/components/look/to-face-person";
import { Signed } from "@/components/results/signed";
import { listProgressAction } from "@/lib/actions/going-actions";
import { getPersonPath } from "@/lib/lead-paths";
import { type listProgress } from "@zoonk/core/teams/results/list-progress";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { type z } from "zod";
import { FACE_STATES } from "./seen-progress";

type Listed = z.output<typeof listProgress.output>;

const PAUSE_MS = 250;

function PersonRow({
  company,
  person,
  today,
}: {
  company: string;
  person: Listed["people"][number];
  today: Date;
}) {
  const toDay = useDayWords(today);
  const toDue = useDueWords(today);
  const { doneOn, dueOn, id, name, signed, state } = person;
  const day = state === "done" ? doneOn && toDay(doneOn) : dueOn && toDue(dueOn);

  return (
    <PictureRow
      art={
        <PersonFace
          isNamed
          person={toFacePerson(person)}
          size="100cqw"
          state={FACE_STATES[state]}
        />
      }
      open={{ href: getPersonPath(company, id) }}
      title={
        <>
          {name}
          {signed && <Signed {...signed} />}
        </>
      }
    >
      {day && <span className="font-mono text-xs tabular-nums">{day}</span>}
    </PictureRow>
  );
}

/** Everybody a number counts, by name, more of them as somebody asks. */
export function EverybodySheet({
  about,
  company,
  groupId,
  onClose,
  title,
  today,
  trainingId,
}: {
  /** Who knows what changed, and not who finished. */
  about?: "news";
  company: string;
  /** One team's. Null: whoever is in none. Left out, everybody. */
  groupId?: string | null;
  onClose: () => void;
  title: string;
  today: Date;
  trainingId: string;
}) {
  const t = useExtracted();
  const failed = useChangeSaveFailed();
  const [listed, setListed] = useState<Pick<Listed, "next" | "people"> | null>(null);
  const [search, setSearch] = useState("");
  const [isMore, startMore] = useTransition();
  const latest = useRef("");

  const read = async (words: string, after?: string) => {
    latest.current = words;

    const { data: answer } = await safeAsync(() =>
      listProgressAction({
        company,
        input: { about, after, groupId, search: words || undefined, trainingId },
      }),
    );

    // An answer to words they already changed is dropped.
    if (latest.current !== words) {
      return;
    }

    if (answer?.status !== "ready") {
      failed();
      return;
    }

    const { next, people } = answer.data;

    setListed((before) => ({
      next,
      people: after ? [...(before?.people ?? []), ...people] : people,
    }));
  };

  const readNow = useEffectEvent((words: string) => void read(words));

  useEffect(() => {
    const timer = setTimeout(() => readNow(search.trim()), search ? PAUSE_MS : 0);
    return () => clearTimeout(timer);
  }, [search]);

  const label = t({
    description: "A field over a list of people at a company.",
    message: "Somebody by name",
  });

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-4 pt-2 pb-6">
          <Input
            aria-label={label}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={label}
            type="search"
            value={search}
          />
          <div aria-live="polite">
            {!listed && <RowsSkeleton lead />}
            {listed?.people.length === 0 && (
              <p className="text-muted-foreground text-sm">{t("Nobody here")}</p>
            )}
            {listed && listed.people.length > 0 && (
              <ListGroup>
                {listed.people.map((person) => (
                  <PersonRow company={company} key={person.id} person={person} today={today} />
                ))}
              </ListGroup>
            )}
          </div>
          {listed?.next && (
            <Button
              busy={isMore}
              className="w-fit"
              onClick={() =>
                startMore(async () => {
                  await safeAsync(() => read(search.trim(), listed.next ?? undefined));
                })
              }
              variant="outline"
            >
              {t({ description: "Shows the next people of a long list.", message: "Show more" })}
            </Button>
          )}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
