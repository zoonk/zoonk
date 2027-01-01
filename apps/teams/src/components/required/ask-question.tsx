"use client";

import { useChange } from "@/components/use-change";
import { useRequestId } from "@/components/use-request-id";
import { askAboutTrainingAction } from "@/lib/actions/finish-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useState } from "react";

type Person = { id: string; name: string };

const MAX_WORDS = 2000;

/** Who reads it is said before it goes, and there's somebody else to ask, since it may be about the first. */
export function AskQuestion({
  answerers,
  company,
  trainingId,
}: {
  answerers: readonly Person[];
  company: string;
  trainingId: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { change, pending } = useChange();
  const { renew, toRequestId } = useRequestId();
  const [asking, setAsking] = useState<Person | null>(null);
  const [words, setWords] = useState("");
  const [showsName, setShowsName] = useState(true);

  const send = ({ id: toId }: Person) => {
    const question = { showsName, toId, trainingId, words: words.trim() };

    change(
      () =>
        askAboutTrainingAction({ company, input: { ...question, noteId: toRequestId(question) } }),
      {
        onReady: ({ answerBy }) => {
          renew();
          setAsking(null);
          setWords("");

          showSuccessToast(
            t({
              description:
                "Somebody sent a question to a colleague. “They” is that colleague. {day} is a date.",
              message: "Sent. They’re asked to answer by {day}.",
              values: {
                day: formatIsoDate({
                  isoDate: answerBy,
                  locale,
                  role: "sentence",
                  today: answerBy,
                }),
              },
            }),
          );
        },
        refusals: {
          yourself: t({
            description: "Somebody asked a question to themselves.",
            message: "That’s you. Ask the other person.",
          }),
        },
      },
    );
  };

  return (
    <>
      <ListGroup>
        {answerers.map((person) => (
          <ListRowButton key={person.id} onClick={() => setAsking(person)}>
            <ListRowLeading>
              <PersonFace isNamed person={person} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description: "Row that writes a question about a course to somebody at work.",
                  message: "Ask {name} a question",
                  values: { name: person.name },
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        ))}
      </ListGroup>
      <Drawer onOpenChange={(open) => !open && setAsking(null)} open={asking !== null}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>
              {t({
                description: "Title of a sheet to write a question. Only {name} reads it.",
                message: "Only {name} reads this",
                values: { name: asking?.name ?? "" },
              })}
            </DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-4 pt-2">
            <Textarea
              aria-label={t({ description: "A field for a question.", message: "Your question" })}
              className="min-h-32"
              maxLength={MAX_WORDS}
              onChange={(event) => setWords(event.target.value)}
              value={words}
            />
            <SwitchSettingRow
              checked={showsName}
              label={t({
                description: "A switch: whether a question goes with the name of who asks.",
                message: "Send my name with it",
              })}
              onCheckedChange={setShowsName}
            />
          </DrawerContent>
          <DrawerFooter>
            <EnterButton
              busy={pending}
              disabled={words.trim() === ""}
              onClick={() => asking && send(asking)}
              size="lg"
            >
              {t({ description: "A button. Sends a question.", message: "Send" })}
            </EnterButton>
          </DrawerFooter>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
