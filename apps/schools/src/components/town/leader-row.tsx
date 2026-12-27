"use client";

import { type TownStart } from "@zoonk/core/schools/town/town-start";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { type TypedLeader } from "./pasted-leaders";

export type WaitingSchool = TownStart["waiting"][number];

const MAX_NAME = 120;

/** What's known of who runs it, one thing at a time: an invitation, a school opened apart, or somebody who says they work there. */
function useAbout() {
  const t = useExtracted();
  const formatDay = useFormatMomentDate();

  return ({ asked, invited, isAsked, openedApart }: WaitingSchool): string | null => {
    if (invited?.until) {
      return t("Invited until {day}", { day: formatDay(invited.until) });
    }

    if (invited?.email) {
      return t("The email didn’t go");
    }

    if (isAsked) {
      return t("Someone opened this school on their own. We asked them.");
    }

    if (openedApart) {
      return t("Someone opened this school on their own.");
    }

    return asked && t("{name} says they work here", { name: asked.name });
  };
}

/**
 * What the office may say about it with one press: that whoever says they work there runs it, which nobody assumes, or
 * that whoever opened it on their own is to be asked.
 */
function LeaderHint({
  isEmpty,
  onAsk,
  onPick,
  pending,
  school: { asked, invited, isAsked, name, openedApart },
}: {
  /** Nobody is written in the row's boxes. */
  isEmpty: boolean;
  onAsk: (lineId: string) => void;
  onPick: (leader: TypedLeader) => void;
  pending: boolean;
  school: WaitingSchool;
}) {
  const t = useExtracted();
  const button = "mt-1.5 self-start";

  if (invited || isAsked) {
    return null;
  }

  if (openedApart) {
    return (
      <Button
        aria-label={t("Ask whether {school} is yours", { school: name })}
        className={button}
        disabled={pending}
        onClick={() => onAsk(openedApart)}
        size="sm"
        type="button"
        variant="outline"
      >
        {t({
          description: "[button] A town asks whoever runs a school if it's one of the town's.",
          message: "Ask them",
        })}
      </Button>
    );
  }

  return (
    asked &&
    isEmpty && (
      <Button
        aria-label={t("{name} runs {school}", { name: asked.name, school: name })}
        className={button}
        onClick={() => onPick({ email: asked.email ?? "", name: asked.name })}
        size="sm"
        type="button"
        variant="outline"
      >
        {t({
          description:
            "[button] Beside somebody who says they work at a school: the town's office says this person runs it.",
          message: "They run it",
        })}
      </Button>
    )
  );
}

/** One school and who runs it. Left empty, it waits for another day. */
export function LeaderRow({
  leader: { email, name },
  onAsk,
  onChange,
  onPaste,
  pending,
  school,
}: {
  leader: TypedLeader;
  /** Asks the school somebody opened on their own to be this one. */
  onAsk: (lineId: string) => void;
  onChange: (leader: TypedLeader) => void;
  /** True when what was pasted went to its schools by itself. */
  onPaste: (text: string) => boolean;
  pending: boolean;
  school: WaitingSchool;
}) {
  const t = useExtracted();
  const about = useAbout()(school);
  const { id, name: schoolName } = school;

  const paste = (event: React.ClipboardEvent) => {
    if (onPaste(event.clipboardData.getData("text"))) {
      event.preventDefault();
    }
  };

  return (
    <ListRow className="flex-col items-stretch gap-y-1 pb-3 sm:flex-row sm:items-center sm:pb-0">
      <ListRowContent className="py-2.5 sm:basis-1/3">
        <ListRowTitle>{schoolName}</ListRowTitle>
        {about && <ListRowDescription>{about}</ListRowDescription>}
        <LeaderHint
          isEmpty={!name && !email}
          onAsk={onAsk}
          onPick={onChange}
          pending={pending}
          school={school}
        />
      </ListRowContent>
      <div className="grid gap-2 sm:basis-2/3 sm:grid-cols-2">
        <Input
          aria-label={t("Who runs {school}", { school: schoolName })}
          autoComplete="off"
          id={`${id}-name`}
          maxLength={MAX_NAME}
          onChange={(event) => onChange({ email, name: event.target.value })}
          onPaste={paste}
          placeholder={t("Principal’s name")}
          value={name}
        />
        <Input
          aria-label={t("Email of who runs {school}", { school: schoolName })}
          autoComplete="off"
          id={`${id}-email`}
          inputMode="email"
          onChange={(event) => onChange({ email: event.target.value, name })}
          onPaste={paste}
          placeholder={t({ description: "An empty box for an email address.", message: "Email" })}
          type="email"
          value={email}
        />
      </div>
    </ListRow>
  );
}
