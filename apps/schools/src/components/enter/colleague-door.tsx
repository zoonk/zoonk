"use client";

import { CodeBoxes, type CodeProblem } from "@/components/family/family-code";
import { ClassCircle } from "@/components/look/class-circle";
import { type PictureKind, getKindPicture } from "@/components/look/kind-stickers";
import { QuestionPage } from "@/components/look/question-page";
import { seeColleagueAskAction } from "@/lib/admission-actions";
import { sendColleagueAnswer } from "@/lib/enter/enter-requests";
import { type ColleagueAsk } from "@zoonk/core/schools/alone/colleague";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { tabStorage } from "@zoonk/learn/_utils/device-storage";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { Entering } from "./entering";

/** Kept in this tab alone, so a reload is still about the same teacher. */
const KEPT = "zoonk-colleague";

function readLink(): string {
  return location.hash.slice(1) || (tabStorage.get(KEPT) ?? "");
}

type End = "ended" | "otherPerson" | "stopped" | "tooMany";

function Over({ kind, line, title }: { kind: PictureKind; line?: string; title: string }) {
  return (
    <QuestionPage line={line} picture={getKindPicture(kind)} title={title}>
      {null}
    </QuestionPage>
  );
}

function Ended({ end }: { end: End }) {
  const t = useExtracted();

  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- Anything else is a link that's over.
  switch (end) {
    case "otherPerson":
      return (
        <Over
          kind="helpers"
          line={t("Ask them to name another adult at your school.")}
          title={t("This email is already the teacher’s")}
        />
      );
    case "stopped":
      return <Over kind="nothing" title={t("Thanks for telling us")} />;
    case "tooMany":
      return <Over kind="hours" title={t("Too many tries today. Try again tomorrow.")} />;
    default:
      return (
        <Over
          kind="message"
          line={t("Ask the teacher to send it again.")}
          title={t("This link is over")}
        />
      );
  }
}

/** Who named them, for which classes, and what a yes means. Both answers weigh the same. */
function AskPage({ ask, link }: { ask: ColleagueAsk; link: string }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const onFailed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();
  const [end, setEnd] = useState<End | null>(null);
  const [asked, setAsked] = useState<{ problem: CodeProblem | null; sentTo: string } | null>(null);
  const { classes, saidYes, school, teacher } = ask;

  const sayYes = (code: string | null = null) =>
    startTransition(async () => {
      const { data } = await safeAsync(() =>
        sendColleagueAnswer({ answer: "yes", code, link, locale }),
      );

      if (!data) {
        onFailed();
        return;
      }

      if (data.status === "yes") {
        tabStorage.remove(KEPT);
        location.replace(getPathname({ href: "/today", locale }));
      } else if (data.status === "codeNeeded" && "sentTo" in data) {
        setAsked({ problem: null, sentTo: data.sentTo });
      } else if (data.status === "codeGone" || data.status === "codeWrong") {
        const problem = data.status === "codeGone" ? "gone" : "wrong";
        setAsked((earlier) => earlier && { ...earlier, problem });
      } else {
        setEnd(data.status === "otherPerson" || data.status === "tooMany" ? data.status : "ended");
      }
    });

  const sayNo = () =>
    startTransition(async () => {
      const { data } = await safeAsync(() => sendColleagueAnswer({ answer: "no", link }));

      if (!data) {
        onFailed();
        return;
      }

      tabStorage.remove(KEPT);
      setEnd(data.status === "stopped" ? "stopped" : "ended");
    });

  if (end) {
    return <Ended end={end} />;
  }

  if (asked) {
    return (
      <QuestionPage
        line={t("Type the code we sent to {email}.", { email: asked.sentTo })}
        picture={getKindPicture("message")}
        title={t("Check your email")}
      >
        <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-4">
          <CodeBoxes busy={pending} onTyped={sayYes} problem={asked.problem} />
          <Button disabled={pending} onClick={() => sayYes()} size="lg" variant="ghost">
            {t("Send a new code")}
          </Button>
        </div>
      </QuestionPage>
    );
  }

  return (
    <QuestionPage
      line={t("If one of these students asks for an adult, we tell you both.")}
      picture={getKindPicture("helpers")}
      title={
        saidYes
          ? t("You answer with {name}", { name: teacher.name })
          : t("Can {name}’s students ask for you too?", { name: teacher.name })
      }
    >
      {classes.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-3">
          {classes.map((name) => (
            <li key={name}>
              <ClassCircle name={name} />
            </li>
          ))}
        </ul>
      )}
      <p className="text-muted-foreground text-center text-sm wrap-anywhere">
        {teacher.email}
        <br />
        {school}
      </p>
      <div className="mx-auto flex w-full max-w-sm flex-col gap-2">
        <Button busy={pending} onClick={() => sayYes()} size="xl" variant="outline">
          {saidYes
            ? t("Log in")
            : t({
                description: "[pass-option] An answer to a question on the screen.",
                message: "Yes",
              })}
        </Button>
        <Button disabled={pending} onClick={sayNo} size="xl" variant="outline">
          {saidYes
            ? t({
                description:
                  "[button] An adult who students can ask for doesn't want to be that anymore.",
                message: "Stop answering",
              })
            : t("That’s not me")}
        </Button>
      </div>
    </QuestionPage>
  );
}

function ColleagueFlow() {
  const t = useExtracted();

  const [opened, setOpened] = useState<{
    link: string;
    seen: Awaited<ReturnType<typeof seeColleagueAskAction>> | null;
  }>(() => ({ link: readLink(), seen: null }));

  const { link, seen } = opened;

  useEffect(() => {
    tabStorage.set(KEPT, link);
    history.replaceState(history.state, "", location.pathname);

    void safeAsync(() => seeColleagueAskAction(link)).then(({ data }) =>
      setOpened({ link, seen: data ?? { status: "notFound" } }),
    );
  }, [link]);

  if (!seen) {
    return <Entering label={t("Opening it")} />;
  }

  return seen.status === "ready" ? <AskPage ask={seen.ask} link={link} /> : <Ended end="ended" />;
}

/** From the email a teacher's colleague got. Nothing is answered by opening it: only a press does. */
export function ColleagueDoor() {
  const t = useExtracted();

  const isHere = useBrowserValue(
    () => true,
    () => false,
  );

  return isHere ? <ColleagueFlow /> : <Entering label={t("Opening it")} />;
}
