"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { Door, Doors } from "@/components/look/doors";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useState } from "react";

const MAX_WORDS = 1000;

/** What somebody found out, in their own words. It's the last word about a child, so it says where or why. */
export function OwnWords({
  busy,
  onClose,
  onSay,
  title,
}: {
  busy: boolean;
  onClose: () => void;
  onSay: (words: string) => void;
  title: string;
}) {
  const t = useExtracted();
  const [words, setWords] = useState("");

  return (
    <FormSheet
      action={t({
        description: "[button] Ends what a person was doing and closes it.",
        message: "Done",
      })}
      busy={busy}
      canSave={words.trim() !== ""}
      onClose={onClose}
      onSubmit={() => onSay(words.trim())}
      title={title}
    >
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

  const title = t({
    description: "A child was missing and has been found. Asks where.",
    message: "Where is {name}?",
    values: { name: firstName },
  });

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
