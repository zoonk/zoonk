"use client";

import { useRelationName } from "@/components/people/role-name";
import { useJobWords } from "@/components/people/use-job-words";
import { sendInvitation } from "@/lib/enter/enter-requests";
import {
  type InvitationProof,
  type SeenInvitation,
} from "@zoonk/core/schools/invitations/join-school";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { CodeBoxes } from "../family/family-code";
import { Entering } from "./entering";
import { type JoinProblem } from "./join-school";
import { forgetJoining, isJoining, keepJoining } from "./pending-join";
import { SchoolDoor } from "./school-door";

/** Who it's for and what they'll be there, before anything is saved. Back from a login they asked for, they're let in. */
export function InvitationCard({
  invitation,
  onLeave,
  onProblem,
  proof,
}: {
  invitation: SeenInvitation;
  onLeave: () => void;
  onProblem: (problem: JoinProblem) => void;
  proof: InvitationProof;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const nameJobs = useJobWords();
  const nameRelation = useRelationName();
  const onFailed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();
  const { children, jobs, needsLogin, person, school } = invitation;
  const [isBack, setIsBack] = useState(() => !needsLogin && isJoining(proof));
  /** Where the code went, once one was asked for, and what was wrong with the last try. */
  const [asked, setAsked] = useState<{ problem: "gone" | "wrong" | null; sentTo: string } | null>(
    null,
  );

  function join(code: string | null = null) {
    startTransition(async () => {
      if (needsLogin) {
        keepJoining(proof);
        location.assign(getLoginPath({ locale, next: "/join" }));
        return;
      }

      const { data: answer } = await safeAsync(() => sendInvitation({ code, locale, proof }));

      if (answer?.status === "ready") {
        location.replace(getPathname({ href: "/today", locale }));
        return;
      }

      setIsBack(false);

      if (answer?.status === "codeNeeded") {
        setAsked({ problem: null, sentTo: answer.sentTo });
      } else if (answer?.status === "codeGone" || answer?.status === "codeWrong") {
        const problem = answer.status === "codeGone" ? "gone" : "wrong";
        setAsked((earlier) => earlier && { ...earlier, problem });
      } else if (answer) {
        onProblem(answer.status);
      } else {
        onFailed();
      }
    });
  }

  /** What they'll be there: their work, or whose family they are. */
  const facts = [
    ...nameJobs(jobs),
    ...children.map(({ name, relation }) =>
      t({
        description: "Who an adult is to a child, such as “Ava · Mother”.",
        message: "{child} · {relation}",
        values: { child: name, relation: nameRelation(relation) },
      }),
    ),
  ];

  const joinAfterLogin = useEffectEvent(() => {
    if (!needsLogin && isJoining(proof)) {
      forgetJoining();
      join();
    }
  });

  // oxlint-disable-next-line zoonk/no-effect-navigation -- Their press came before the login, and this tab remembers it once: a reload or a link alone joins nothing.
  useEffect(() => joinAfterLogin(), []);

  if (isBack) {
    return <Entering label={t("Opening {school}", { school: school.name })} />;
  }

  if (asked) {
    return (
      <SchoolDoor
        actions={
          <Button busy={pending} onClick={() => join()} size="lg" variant="ghost">
            {t("Send a new code")}
          </Button>
        }
        school={school}
        title={t("Check your email")}
      >
        <p className="text-muted-foreground -mt-5 text-sm text-balance">
          {t("Type the code we sent to {email}.", { email: asked.sentTo })}
        </p>
        <CodeBoxes busy={pending} onTyped={(code) => join(code)} problem={asked.problem} />
      </SchoolDoor>
    );
  }

  return (
    <SchoolDoor
      actions={
        <>
          <EnterButton busy={pending} onClick={() => join()} size="lg">
            {needsLogin
              ? t("Log in to join")
              : t({ description: "Joins the school named on this screen.", message: "Join" })}
          </EnterButton>
          {person && (
            <Button disabled={pending} onClick={onLeave} size="lg" type="button" variant="ghost">
              {t({ description: "The invitation is for someone else.", message: "That’s not me" })}
            </Button>
          )}
        </>
      }
      school={school}
    >
      {person && (
        <div className="flex flex-col gap-1">
          <p className="text-lg font-medium text-balance wrap-anywhere">{person}</p>
          {facts.map((words) => (
            <p className="text-muted-foreground text-sm" key={words}>
              {words}
            </p>
          ))}
        </div>
      )}
    </SchoolDoor>
  );
}
