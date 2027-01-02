"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { Door, Doors } from "@/components/look/doors";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useState } from "react";

const MAX_WORDS = 1000;

/** What somebody found out, in their own words. */
export function OwnWords({
  action,
  busy,
  children,
  onClose,
  onSay,
  title,
}: {
  /** "Done" when it's left out. */
  action?: string;
  busy: boolean;
  /** What they have to read first, over the field. */
  children?: React.ReactNode;
  onClose: () => void;
  onSay: (words: string) => void;
  title: string;
}) {
  const t = useExtracted();
  const [words, setWords] = useState("");

  return (
    <FormSheet
      action={
        action ??
        t({ description: "[button] Ends what a person was doing and closes it.", message: "Done" })
      }
      busy={busy}
      canSave={words.trim() !== ""}
      onClose={onClose}
      onSubmit={() => onSay(words.trim())}
      title={title}
    >
      {children}
      <Input
        aria-label={title}
        autoComplete="off"
        maxLength={MAX_WORDS}
        onChange={(event) => setWords(event.target.value)}
        value={words}
      />
    </FormSheet>
  );
}

/** The question an alarm ends with, and the button that says so. */
export function useFoundWords(firstName: string) {
  const t = useExtracted();

  return {
    action: t({
      description: "[button] A missing child was found. It asks where next.",
      message: "{name}’s been found",
      values: { name: firstName },
    }),
    alarm: t({
      description: "A child isn't at school and nobody knows where they are. Somebody must call.",
      message: "Nobody knows where {name} is",
      values: { name: firstName },
    }),
    title: t({
      description: "A child was missing and has been found. Asks where.",
      message: "Where is {name}?",
      values: { name: firstName },
    }),
  };
}

/** Where a missing child was found. An alarm ends with a place and never with a yes. */
export function WhereFound({
  busy,
  firstName,
  onClose,
  onSay,
}: {
  busy: boolean;
  firstName: string;
  onClose: () => void;
  onSay: (words: string) => void;
}) {
  const t = useExtracted();
  const [isWriting, setIsWriting] = useState(false);

  const { title } = useFoundWords(firstName);

  if (isWriting) {
    return <OwnWords busy={busy} onClose={onClose} onSay={onSay} title={title} />;
  }

  const atSchool = t({ description: "Where a missing child was found.", message: "At school" });
  const atHome = t({ description: "Where a missing child was found.", message: "At home" });

  const say = (words: string) => ({
    onClick: () => {
      if (!busy) {
        onSay(words);
      }
    },
  });

  return (
    <Drawer onOpenChange={(next) => !next && !busy && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-4">
          <Doors>
            <Door kind="school" open={say(atSchool)} title={atSchool} />
            <Door kind="home" open={say(atHome)} title={atHome} />
            <Door
              kind="somethingElse"
              open={{ onClick: () => setIsWriting(true) }}
              title={t({
                description: "A missing child was found at no place of the list. Opens a field.",
                message: "Somewhere else",
              })}
            />
          </Doors>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
