"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { safeAsync } from "@zoonk/utils/error";
import { PhoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { type Talk as TalkView } from "./read-talk";
import { askForPersonAction, readTalkAction } from "./talk-actions";

const LOOK_AGAIN_MS = 20_000;

/** While someone is on their way, the page says who, without the student doing anything. */
function useFresh(first: TalkView): [TalkView, (talk: TalkView) => void] {
  const [talk, setTalk] = useState(first);
  const isWaiting = talk.asked !== null;

  const look = useEffectEvent(async () => {
    const { data } = await safeAsync(() => readTalkAction());

    if (data) {
      setTalk(data);
    }
  });

  useEffect(() => {
    if (!isWaiting) {
      return;
    }

    const timer = globalThis.setInterval(() => void look(), LOOK_AGAIN_MS);
    return () => globalThis.clearInterval(timer);
  }, [isWaiting]);

  return [talk, setTalk];
}

function Asked({ asked: { coming, known } }: { asked: NonNullable<TalkView["asked"]> }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const names = new Intl.ListFormat(locale, { type: "conjunction" }).format(known);

  return (
    <p className="flex items-center justify-center gap-2.5 text-lg font-medium" role="status">
      <DoneMark className="size-5" />
      {coming
        ? t({
            description: "To a student who asked for a person. {name} is an adult at school.",
            message: "{name} is coming to find you",
            values: { name: coming },
          })
        : t({
            description:
              "To a student who asked for a person. {names} are the adults at school who know now, one or more.",
            message: "{count, plural, one {{names} knows} other {{names} know}}",
            values: { count: known.length, names },
          })}
    </p>
  );
}

/** One person, one press, no reason asked. The country's own free line is always under it. */
export function Talk({ first }: { first: TalkView }) {
  const t = useExtracted();
  const [{ asked, helper, lines }, setTalk] = useFresh(first);
  const [hasFailed, setHasFailed] = useState(false);
  const [isAsking, startAsking] = useTransition();

  const ask = () =>
    startAsking(async () => {
      const { data } = await safeAsync(() => askForPersonAction());
      setHasFailed(!data);

      if (data) {
        setTalk(data);
      }
    });

  return (
    <>
      {helper && (
        <div className="bg-muted/50 flex flex-col items-center gap-5 rounded-3xl px-6 py-10 text-center">
          <span
            aria-hidden="true"
            className="bg-background flex size-24 items-center justify-center rounded-full text-3xl font-medium"
          >
            {helper.initials}
          </span>
          <span className="flex flex-col gap-1">
            <span className="text-2xl font-semibold wrap-anywhere">{helper.name}</span>
            {helper.place && (
              <span className="text-muted-foreground text-base">{helper.place}</span>
            )}
          </span>
          {asked && <Asked asked={asked} />}
        </div>
      )}
      {lines.length > 0 && (
        <ListGroup>
          {lines.map(({ allDay, name, phone }) => (
            <a className={LIST_ROW_INTERACTIVE_CLASS} href={`tel:${phone}`} key={phone}>
              <ListRowIcon>
                <PhoneIcon />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{phone}</ListRowTitle>
                <ListRowDescription>
                  {allDay
                    ? t({
                        description:
                          "Under a country's free help line. {name} is what it's called.",
                        message: "{name}, any time, free",
                        values: { name },
                      })
                    : t({
                        description:
                          "Under a country's free help line. {name} is what it's called.",
                        message: "{name}, free",
                        values: { name },
                      })}
                </ListRowDescription>
              </ListRowContent>
              <RowChevron />
            </a>
          ))}
        </ListGroup>
      )}
      {helper && !asked && (
        <BottomBar note={hasFailed && <ChangeSaveError />}>
          <EnterButton busy={isAsking} onClick={ask}>
            {t({
              description:
                "[button] A student asks an adult at school to come and talk. {name} is the adult.",
              message: "Ask {name} to find me",
              values: { name: helper.shortName },
            })}
          </EnterButton>
        </BottomBar>
      )}
    </>
  );
}
