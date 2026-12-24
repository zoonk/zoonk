"use client";

import { getCompanyPath } from "@/lib/company-paths";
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
import { getFirstName } from "./practice-parts";
import { usePracticeAction } from "./use-practice-action";

/** Two people, a phone each: one is the other person, and one answers. */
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
  const t = useExtracted();
  const start = usePracticeAction();
  const name = getFirstName(person);

  const open = (side: "answer" | "play") =>
    start.run(() => startColleagueAction({ company, isHard: false, side, situationId, workId }));

  return (
    <TaskFrame exitHref={getCompanyPath(company, `/practice/${situationId}`)} headerTitle={title}>
      <header className="flex flex-col gap-2">
        <h1 className="text-title text-balance">{t("Who are you?")}</h1>
        <p className="text-muted-foreground">
          {t("Your colleague opens the other one on their phone")}
        </p>
      </header>
      <ListGroup>
        <ListRowButton disabled={start.isBusy} onClick={() => open("answer")}>
          <ListRowIcon>
            <MessageCircleIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Me")}</ListRowTitle>
            <ListRowDescription>{t("You answer {name}", { name })}</ListRowDescription>
          </ListRowContent>
        </ListRowButton>
        <ListRowButton disabled={start.isBusy} onClick={() => open("play")}>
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
