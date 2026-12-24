"use client";

import { useCompany } from "@/components/app/company-context";
import { FreshVisit } from "@/components/app/fresh-visit";
import { GiveMonthSheet } from "@/components/path/give-month";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type GiveChoices, openGiveAction } from "./give-actions";
import { GiveForm } from "./give-form";
import { GiveWhat } from "./give-what";
import { type GiveFrom, type NamedThing } from "./giving";

/** What's picked to give belongs to one opening of its page. */
export function Give(props: React.ComponentProps<typeof GiveSheet>) {
  return (
    <FreshVisit>
      <GiveSheet {...props} />
    </FreshVisit>
  );
}

/**
 * The one sheet that gives something: a course, a conversation, a language, something to do or somebody to meet.
 * Opened from a course it asks who, and from a person or a team it asks what.
 */
function GiveSheet({
  busy = false,
  disabled = false,
  isMain = false,
  size,
  ...given
}: Given & {
  /** What it gives is still being made. */
  busy?: boolean;
  disabled?: boolean;
  /** The page's main action, in its bottom bar. */
  isMain?: boolean;
  size?: React.ComponentProps<typeof Button>["size"];
}) {
  const t = useExtracted();
  const { press, sheet } = useGive(given);

  const { group, people } = given.from;

  const words =
    group || people
      ? t({
          description:
            "A button. On the page of a person or a team at work: opens what they can be given to learn or do.",
          message: "Give a course",
        })
      : t({
          description:
            "A button. Opens who gets a course, a conversation to practice or a language.",
          message: "Give it to…",
        });

  return (
    <>
      {isMain ? (
        <EnterButton busy={busy} disabled={disabled} onClick={press}>
          {words}
        </EnterButton>
      ) : (
        <Button busy={busy} disabled={disabled} onClick={press} size={size} variant="outline">
          {words}
        </Button>
      )}
      {sheet}
    </>
  );
}

type Given = {
  company: string;
  from: GiveFrom;
  /** Once somebody has it. */
  onGiven?: () => void;
  today: Date;
};

/** The same sheet for whatever opens it, such as a menu: what a press does, and what it opens. */
export function useGive({ company, from, onGiven, today }: Given) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const [choices, setChoices] = useState<GiveChoices | null>(null);
  const [picked, setPicked] = useState<NamedThing | null>(null);
  const [month, setMonth] = useState<{ id: string; title: string } | null>(null);
  const [person] = from.people?.length === 1 ? from.people : [];
  const what = from.what ?? picked;
  const title = useSheetTitle({ from, what });

  const open = async () => {
    setIsOpen(true);
    const { data: answer } = await safeAsync(() => openGiveAction({ company }));

    if (answer?.status === "ready") {
      setChoices(answer.data);
      return;
    }

    setIsOpen(false);
    showErrorToast(t("Something went wrong. Try again."));
  };

  const press = () => {
    if (!from.take) {
      void open();
      return;
    }

    from.take((made) => {
      setPicked(made);
      void open();
    });
  };

  const sheet = (
    <>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          {what ? (
            <GiveForm
              choices={choices}
              company={company}
              from={from}
              onBack={from.what || from.take ? undefined : () => setPicked(null)}
              onDone={() => {
                setIsOpen(false);
                setPicked(null);
                onGiven?.();
              }}
              today={today}
              what={what}
            />
          ) : (
            <GiveWhat
              onMonth={
                person || from.group
                  ? (path) => {
                      setMonth(path);
                      setIsOpen(false);
                    }
                  : undefined
              }
              onPick={setPicked}
              things={choices?.things ?? null}
            />
          )}
        </DrawerPopup>
      </Drawer>
      {month && (
        <GiveMonthSheet
          company={company}
          group={from.group}
          onClose={() => setMonth(null)}
          path={month}
          person={person}
          targets={choices?.targets ?? null}
          today={today}
        />
      )}
    </>
  );

  return { press, sheet };
}

function useSheetTitle({ from, what }: { from: GiveFrom; what: NamedThing | null }): string {
  const t = useExtracted();
  const company = useCompany()?.current.name ?? "";
  const { group, people = [] } = from;

  if (what) {
    return what.title;
  }

  const name = group?.name ?? (people.length === 1 ? people[0]?.name : undefined);

  if (name) {
    return t({
      description:
        "Title of a sheet that gives a person or a team something to learn or do. {name} is that person or team.",
      message: "Give {name}",
      values: { name },
    });
  }

  return people.length > 0
    ? t("{count, plural, one {Give # person} other {Give # people}}", { count: people.length })
    : t({
        description:
          "Title of a sheet that gives people at a company something to learn or do. {name} is the company.",
        message: "Give at {name}",
        values: { name: company },
      });
}
