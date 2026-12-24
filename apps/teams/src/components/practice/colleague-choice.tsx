"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { getFirstName } from "@/lib/first-name";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { DramaIcon, MessageCircleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { startColleagueAction } from "./practice-actions";
import { usePracticeAction } from "./use-practice-action";

/** Two people, a phone each: one is the other person, and one answers. */
export function PickSide({
  exitHref,
  isBusy = false,
  onPick,
  person,
  title,
}: {
  exitHref: string;
  isBusy?: boolean;
  onPick: (side: "answer" | "play") => void;
  person: string;
  title: string;
}) {
  const t = useExtracted();
  const name = getFirstName(person);

  return (
    <TaskFrame exitHref={exitHref} headerTitle={title}>
      <header className="flex flex-col gap-2">
        <h1 className="text-title text-balance">{t("Who are you?")}</h1>
        <p className="text-muted-foreground">
          {t("Your colleague opens the other one on their phone")}
        </p>
      </header>
      <ListGroup>
        <ListRowButton disabled={isBusy} onClick={() => onPick("answer")}>
          <ListRowIcon>
            <MessageCircleIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Me")}</ListRowTitle>
            <ListRowDescription>{t("You answer {name}", { name })}</ListRowDescription>
          </ListRowContent>
        </ListRowButton>
        <ListRowButton disabled={isBusy} onClick={() => onPick("play")}>
          <ListRowIcon>
            <DramaIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{name}</ListRowTitle>
            <ListRowDescription>{t("You get what {name} hides", { name })}</ListRowDescription>
          </ListRowContent>
        </ListRowButton>
      </ListGroup>
    </TaskFrame>
  );
}

export function ColleagueChoice({
  company,
  person,
  situationId,
  title,
  workId,
}: {
  company: string;
  person: string;
  situationId: string;
  title: string;
  workId: string | null;
}) {
  const start = usePracticeAction();

  return (
    <PickSide
      exitHref={getCompanyPath(company, `/practice/${situationId}`)}
      isBusy={start.isBusy}
      onPick={(side) =>
        start.run(() => startColleagueAction({ company, isHard: false, side, situationId, workId }))
      }
      person={person}
      title={title}
    />
  );
}
