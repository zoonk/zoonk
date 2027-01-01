"use client";

import { type PictureKind, getKindPicture } from "@/components/look/kind-stickers";
import { QuestionPage } from "@/components/look/question-page";
import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { type Admission } from "@zoonk/core/schools/alone/see-admission";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { type LearnLink } from "@zoonk/learn/learn-link";
import { PlaceBack } from "@zoonk/learn/shell/place-back";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

/** Where it stands, with one way on and nothing to fill in. */
function Standing({
  action,
  children,
  href,
  kind,
  line,
  title,
}: {
  action: string;
  children?: React.ReactNode;
  href: React.ComponentProps<typeof LearnLink>["href"];
  kind: PictureKind;
  line?: string;
  title: string;
}) {
  return (
    <QuestionPage
      bar={
        <BottomBar>
          <BottomBarActions>
            <EnterLink href={href}>{action}</EnterLink>
          </BottomBarActions>
        </BottomBar>
      }
      line={line}
      picture={getKindPicture(kind)}
      title={title}
    >
      {children}
    </QuestionPage>
  );
}

/** The law where they teach asks a school, or a parent, and never one teacher. */
export function NotHere() {
  const t = useExtracted();

  return (
    <Standing
      action={t("Add my school")}
      href={NEW_SCHOOL_PATH}
      kind="school"
      line={t("Where you teach, students log in once the school says yes.")}
      title={t("Your school signs up first")}
    />
  );
}

export function TooYoung({ from }: { from: number }) {
  const t = useExtracted();

  return (
    <Standing
      action={t("Add my school")}
      href={NEW_SCHOOL_PATH}
      kind="school"
      line={t("Without it, only classes where everyone is {age, number} or older can log in.", {
        age: from,
      })}
      title={t("Your school signs up first")}
    />
  );
}

export function WaitingForColleague({
  busy,
  colleague: { email, name },
  isSent,
  onAgain,
  onAnother,
}: {
  busy: boolean;
  colleague: NonNullable<Admission["colleague"]>;
  /** False once the letter didn't leave. */
  isSent: boolean;
  onAgain: () => void;
  onAnother: () => void;
}) {
  const t = useExtracted();

  return (
    <Standing
      action={t({
        description: "[button] Ends what a person was doing and closes it.",
        message: "Done",
      })}
      href="/today"
      kind="message"
      line={
        isSent
          ? t("They say yes from the email we sent to {email}.", { email })
          : t("We couldn’t email {email}. Try again.", { email })
      }
      title={isSent ? t("Waiting for {name}", { name }) : t("The email didn’t go")}
    >
      <div className="flex flex-wrap justify-center gap-2">
        <Button disabled={busy} onClick={onAgain} size="lg" type="button" variant="outline">
          {t("Send it again")}
        </Button>
        <Button disabled={busy} onClick={onAnother} size="lg" type="button" variant="outline">
          {t("Ask someone else")}
        </Button>
      </div>
    </Standing>
  );
}

/** The letter reached somebody else, so only the colleague is asked for again. */
export function SaidNo({
  busy,
  colleague: { email, name },
  onAnother,
}: {
  busy: boolean;
  colleague: NonNullable<Admission["colleague"]>;
  onAnother: () => void;
}) {
  const t = useExtracted();

  return (
    <QuestionPage
      bar={
        <BottomBar>
          <BottomBarActions>
            <EnterButton busy={busy} onClick={onAnother}>
              {t("Ask someone else")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      line={t("Whoever reads {email} told us it isn’t them.", { email })}
      picture={getKindPicture("message")}
      title={t("We didn’t reach {name}", { name })}
      top={<PlaceBack href="/today" label={t("Today")} />}
    />
  );
}

export function Checking() {
  const t = useExtracted();

  return (
    <Standing
      action={t({
        description: "[button] Ends what a person was doing and closes it.",
        message: "Done",
      })}
      href="/today"
      kind="hours"
      line={t("Everything but logging in works now. We email you when it’s ready.")}
      title={t("We’re checking")}
    />
  );
}

export function LetIn() {
  const t = useExtracted();

  return (
    <Standing
      action={t("Print their login cards")}
      href="/classes"
      kind="loginCard"
      title={t("Your students can log in")}
    />
  );
}
