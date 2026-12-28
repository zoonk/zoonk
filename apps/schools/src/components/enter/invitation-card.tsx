"use client";

import { useRelationName, useRoleName } from "@/components/people/role-name";
import { StepPage } from "@/components/setup/step-page";
import { sendInvitation } from "@/lib/enter/enter-requests";
import {
  type InvitationProof,
  type SeenInvitation,
} from "@zoonk/core/schools/invitations/join-school";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { BriefcaseIcon, HeartIcon, type LucideIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { CodeBoxes } from "../family/family-code";
import { type JoinProblem } from "./join-school";
import { keepJoining, takeJoining } from "./pending-join";

function Fact({ icon: Icon, words }: { icon: LucideIcon; words: string }) {
  return (
    <ListRow className="items-center">
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{words}</ListRowTitle>
      </ListRowContent>
    </ListRow>
  );
}

/** Who it's for and what they'll be there, before anything is saved. */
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
  const nameRole = useRoleName();
  const nameRelation = useRelationName();
  const onFailed = useChangeSaveFailed();
  const [isJoining, startTransition] = useTransition();
  /** Where the code went, once the school asked for one, and what was wrong with the last try. */
  const [asked, setAsked] = useState<{ problem: "gone" | "wrong" | null; sentTo: string } | null>(
    null,
  );

  const { children, isSignedIn, person, roles, school } = invitation;

  function join(code: string | null = null) {
    startTransition(async () => {
      if (!isSignedIn) {
        keepJoining(proof);
        location.assign(getLoginPath({ locale, next: "/join" }));
        return;
      }

      const { data: answer } = await safeAsync(() => sendInvitation({ code, proof }));

      if (answer?.status === "ready") {
        location.replace(getPathname({ href: "/today", locale }));
      } else if (answer?.status === "codeNeeded") {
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

  const joinAfterLogin = useEffectEvent(() => {
    if (isSignedIn && takeJoining(proof)) {
      join();
    }
  });

  // oxlint-disable-next-line zoonk/no-effect-navigation -- Their press came before the login, and this tab remembers it once: a reload or a link alone joins nothing.
  useEffect(() => joinAfterLogin(), []);

  if (asked) {
    return (
      <StepPage
        school={school}
        title={t("Type the code we sent to {address}", { address: asked.sentTo })}
      >
        <CodeBoxes busy={isJoining} onTyped={(code) => join(code)} problem={asked.problem} />
        <Button
          busy={isJoining}
          className="self-start"
          edge="start"
          onClick={() => join()}
          variant="ghost"
        >
          {t("Send a new code")}
        </Button>
      </StepPage>
    );
  }

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions
            secondary={
              <Button
                disabled={isJoining}
                onClick={onLeave}
                size="xl"
                type="button"
                variant="outline"
              >
                {t({
                  description: "The invitation is for someone else.",
                  message: "That’s not me",
                })}
              </Button>
            }
          >
            <EnterButton busy={isJoining} onClick={() => join()}>
              {isSignedIn
                ? t({ description: "Joins the school named on this screen.", message: "Join" })
                : t("Log in to join")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      school={school}
      title={t("Are you {name}?", { name: person })}
    >
      <ListGroup>
        {roles.map(({ name, role }) => (
          <Fact icon={BriefcaseIcon} key={role} words={name ?? nameRole(role)} />
        ))}
        {children.map(({ name, relation }) => (
          <Fact
            icon={HeartIcon}
            key={name}
            words={t({
              description: "Who an adult is to a child, such as “Ava · Mother”.",
              message: "{child} · {relation}",
              values: { child: name, relation: nameRelation(relation) },
            })}
          />
        ))}
      </ListGroup>
    </StepPage>
  );
}
