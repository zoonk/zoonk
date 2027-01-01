"use client";

import { StepPage } from "@/components/setup/step-page";
import { seeInvitationAction } from "@/lib/join-actions";
import {
  type InvitationProof,
  type SeenInvitation,
} from "@zoonk/core/schools/invitations/join-school";
import { INVITATION_LENGTH } from "@zoonk/core/schools/keys/key-code";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { tabStorage } from "@zoonk/learn/_utils/device-storage";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { Entering } from "./entering";
import { InvitationCard } from "./invitation-card";
import { LetterCode } from "./letter-code";
import { SchoolDoor } from "./school-door";

export type JoinProblem =
  | "ended"
  | "failed"
  | "notFound"
  | "otherPerson"
  | "signedOut"
  | "tooMany"
  | "used";

/** Kept in this tab alone while someone logs in, and gone once they joined or it wasn't theirs. */
const KEPT = "zoonk-invitation";

function readProof(): InvitationProof | null {
  const link = location.hash.slice(1);

  if (link) {
    return { link };
  }

  const kept = tabStorage.get(KEPT);
  const [kind, value = ""] = kept?.split(" ") ?? [];

  if (!value) {
    return null;
  }

  return kind === "link" ? { link: value } : { code: value };
}

function keepProof(proof: InvitationProof) {
  tabStorage.set(KEPT, "code" in proof ? `code ${proof.code}` : `link ${proof.link}`);
}

function useProblemWords(): Record<Exclude<JoinProblem, "signedOut">, string> {
  const t = useExtracted();

  return {
    ended: t("This invitation ended. Ask your school for a new one."),
    failed: t("That didn’t work. Try again."),
    notFound: t("That code isn’t right. Try again."),
    otherPerson: t(
      "You’re already at this school under another record. Ask the office to join both.",
    ),
    tooMany: t("Too many tries today. Try again tomorrow."),
    used: t("Someone already used this code. Ask your school for a new one."),
  };
}

function CodeStep({
  isLooking,
  onTyped,
  problem,
}: {
  isLooking: boolean;
  onTyped: (code: string) => void;
  problem: Exclude<JoinProblem, "signedOut"> | null;
}) {
  const t = useExtracted();
  const words = useProblemWords();
  const [code, setCode] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const shown = isTyping ? null : problem;

  return (
    <StepPage picture="loginCode" title={t("What’s your code?")}>
      <div aria-busy={isLooking} className="flex flex-col gap-3">
        <LetterCode
          autoFocus
          code={code}
          disabled={isLooking}
          isWrong={shown === "notFound"}
          label={t("The code on your invitation")}
          length={INVITATION_LENGTH}
          onChange={(typed) => {
            setCode(typed);
            setIsTyping(true);
          }}
          onComplete={(typed) => {
            setCode("");
            setIsTyping(false);
            onTyped(typed);
          }}
        />
        <p className="text-destructive-text min-h-5 text-sm" role="status">
          {shown && words[shown]}
        </p>
      </div>
    </StepPage>
  );
}

/** A typed code is only looked up for an account, so nobody can try them all. */
function LogInFirst() {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions>
            <PendingLink
              className={buttonVariants({ size: "xl" })}
              href={getLoginPath({ locale, next: "/join" })}
            >
              {t("Continue")}
            </PendingLink>
          </BottomBarActions>
        </BottomBar>
      }
      title={t("Log in or create an account to open it")}
    />
  );
}

function AlreadyIn({ invitation: { person, school } }: { invitation: SeenInvitation }) {
  const t = useExtracted();

  return (
    <SchoolDoor
      actions={
        <EnterLink href="/today" size="lg">
          {t({
            description: "On a button. Opens the school somebody is already in.",
            message: "Go to your school",
          })}
        </EnterLink>
      }
      school={school}
    >
      <div className="flex flex-col gap-1">
        <p className="text-lg font-medium text-balance wrap-anywhere">{person}</p>
        <p className="text-muted-foreground text-sm">{t("You’re already in")}</p>
      </div>
    </SchoolDoor>
  );
}

function JoinFlow() {
  const [proof, setProof] = useState(readProof);
  const [invitation, setInvitation] = useState<SeenInvitation | null>(null);
  const [problem, setProblem] = useState<JoinProblem | null>(null);
  const [isLooking, startTransition] = useTransition();

  useEffect(() => {
    if (!proof) {
      return;
    }

    keepProof(proof);
    history.replaceState(history.state, "", location.pathname);

    startTransition(async () => {
      const { data } = await safeAsync(() => seeInvitationAction(proof));

      if (data?.status === "ready") {
        setInvitation(data.invitation);
        setProblem(null);
      } else {
        setProblem(data?.status ?? "failed");
      }
    });
  }, [proof]);

  function forget(next: JoinProblem | null) {
    tabStorage.remove(KEPT);
    setInvitation(null);
    setProof(null);
    setProblem(next);
  }

  if (invitation?.isIn) {
    return <AlreadyIn invitation={invitation} />;
  }

  if (invitation && proof) {
    return (
      <InvitationCard
        invitation={invitation}
        onLeave={() => forget(null)}
        onProblem={forget}
        proof={proof}
      />
    );
  }

  if (problem === "signedOut") {
    return <LogInFirst />;
  }

  if (proof && !problem) {
    return <Looking />;
  }

  return (
    <CodeStep
      isLooking={isLooking}
      onTyped={(code) => {
        setProblem(null);
        setProof({ code });
      }}
      problem={problem}
    />
  );
}

function Looking() {
  const t = useExtracted();
  return <Entering label={t("Opening your invitation")} />;
}

/** Someone invited on paper or by email. It opens on who they are and where, before anything is saved. */
export function JoinSchool() {
  const isHere = useBrowserValue(
    () => true,
    () => false,
  );

  return isHere ? <JoinFlow /> : <Looking />;
}
