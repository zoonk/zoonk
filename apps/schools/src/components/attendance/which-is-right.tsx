"use client";

import { usePhoneRolls } from "@/offline/use-phone-rolls";
import { type WaitingRoll, answerTheirs } from "@/offline/waiting-rolls";
import { readName } from "@zoonk/core/schools/places/read-name";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { useState } from "react";

type Side = "mine" | "theirs";

function codeIn(marks: WaitingRoll["input"]["marks"], id: string): string | null {
  return marks.find(({ enrollmentId }) => enrollmentId === id)?.code ?? null;
}

function Choice({
  roll,
  theirs,
}: {
  roll: WaitingRoll;
  theirs: NonNullable<WaitingRoll["theirs"]>;
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const [sides, setSides] = useState<Partial<Record<string, Side>>>({});
  const { codes, input, languages, names } = roll;

  const different = Object.keys(names).filter(
    (id) => codeIn(input.marks, id) !== codeIn(theirs.marks, id),
  );

  const nameOf = (key: string | null) => {
    const code = codes.find((one) => one.key === key);
    return code ? readName({ language, languages, name: code.label }) : t("Here");
  };

  const settle = () => {
    const marks = Object.keys(names).flatMap((enrollmentId) => {
      const side = sides[enrollmentId] ?? "mine";
      const code = codeIn(side === "mine" ? input.marks : theirs.marks, enrollmentId);
      return code ? [{ code, enrollmentId }] : [];
    });

    void answerTheirs(roll, marks);
  };

  return (
    <>
      <SheetHeader>
        <DrawerTitle>{t("Which is right?")}</DrawerTitle>
        <DrawerDescription>
          {theirs.takenBy
            ? t("{name} also took attendance for {className}", {
                className: roll.className,
                name: theirs.takenBy,
              })
            : roll.className}
        </DrawerDescription>
      </SheetHeader>
      <DrawerContent>
        <ListGroup>
          {different.map((id) => {
            const side = sides[id] ?? "mine";

            return (
              <ListRow className="flex-wrap items-center" key={id}>
                <ListRowContent>
                  <ListRowTitle>{names[id]}</ListRowTitle>
                </ListRowContent>
                {(["mine", "theirs"] as const).map((one) => (
                  <Toggle
                    aria-label={
                      one === "mine"
                        ? t("{mark}, as you said", { mark: nameOf(codeIn(input.marks, id)) })
                        : t("{mark}, as they said", { mark: nameOf(codeIn(theirs.marks, id)) })
                    }
                    key={one}
                    onPressedChange={() => setSides({ ...sides, [id]: one })}
                    pressed={side === one}
                    size="lg"
                    variant="outline"
                  >
                    {nameOf(codeIn(one === "mine" ? input.marks : theirs.marks, id))}
                  </Toggle>
                ))}
              </ListRow>
            );
          })}
        </ListGroup>
      </DrawerContent>
      <DrawerFooter>
        <EnterButton className="w-full" onClick={settle} size="lg">
          {t("Save")}
        </EnterButton>
      </DrawerFooter>
    </>
  );
}

/** Two people said something different about the same class. Asked once, with both in sight. */
export function WhichIsRight() {
  const { waiting } = usePhoneRolls();
  const roll = waiting.find(({ theirs }) => theirs !== null);

  return (
    <Drawer open={Boolean(roll)}>
      <DrawerPopup>
        {roll?.theirs && <Choice key={roll.key} roll={roll} theirs={roll.theirs} />}
      </DrawerPopup>
    </Drawer>
  );
}
