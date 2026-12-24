"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { getFirstName } from "@/lib/first-name";
import { getColleaguePath } from "@/lib/practice-paths";
import { type ColleagueInvite } from "@zoonk/core/practice/join-colleague";
import { TaskFrame, TaskMainButton, TaskMainLink } from "@zoonk/learn/shell/task-frame";
import { useExtracted } from "next-intl";
import { joinColleagueAction } from "./colleague-actions";
import { usePracticeAction } from "./use-practice-action";

export function JoinColleague({
  code,
  company,
  invite,
}: {
  code: string;
  company: string;
  invite: ColleagueInvite;
}) {
  const t = useExtracted();
  const join = usePracticeAction();
  const by = getFirstName(invite.by);
  const person = getFirstName(invite.person);

  return (
    <TaskFrame
      exitHref={getCompanyPath(company, "/practice")}
      footer={
        <TaskMainButton
          busy={join.isBusy}
          onClick={() => join.run(() => joinColleagueAction({ code, company }))}
        >
          {t("Start")}
        </TaskMainButton>
      }
      headerTitle={t("With {name}", { name: by })}
    >
      <header className="flex flex-col gap-2">
        <h1 className="text-title text-balance">
          {invite.side === "play"
            ? t("You’re {name}", { name: person })
            : t("{colleague} is {name}", { colleague: by, name: person })}
        </h1>
        <p className="text-muted-foreground">{invite.title}</p>
      </header>
    </TaskFrame>
  );
}

function NoWayIn({ company, line, title }: { company: string; line: string; title: string }) {
  const t = useExtracted();

  return (
    <TaskFrame
      exitHref={getCompanyPath(company, "/practice")}
      footer={
        <TaskMainLink href={getColleaguePath(company)}>
          {t("Practice with a colleague")}
        </TaskMainLink>
      }
    >
      <header className="flex flex-col gap-2">
        <h1 className="text-title text-balance">{title}</h1>
        <p className="text-muted-foreground">{line}</p>
      </header>
    </TaskFrame>
  );
}

export function NoSuchCode({ company }: { company: string }) {
  const t = useExtracted();

  return (
    <NoWayIn
      company={company}
      line={t("Ask your colleague to open theirs again, or start one yourself.")}
      title={t("That code doesn’t work anymore")}
    />
  );
}

export function TooManyCodes({ company }: { company: string }) {
  const t = useExtracted();

  return (
    <NoWayIn
      company={company}
      line={t("Try again in 10 minutes, or start one yourself.")}
      title={t("Too many wrong codes")}
    />
  );
}
