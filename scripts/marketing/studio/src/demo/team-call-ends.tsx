"use client";

import { useMoney } from "@/components/billing/use-money";
import { ComesBackRow, LessonRow, ShowRow } from "@/components/practice/after-rows";
import { PracticeResult } from "@/components/practice/practice-result";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { TaskActions } from "@zoonk/learn/_components/task-layout";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { DemoHost } from "./demo-host";
import { ADDRESS, TODAY, toId } from "./team-frame";
import { useHotelGoals, useSofaGoals } from "./team-goals";
import { useBillCurrency } from "./team-local";

type ResultProps = ComponentProps<typeof PracticeResult>;
type Side = ResultProps["practice"]["lines"][number]["side"];

/** The day somebody new calls about the same thing. */
const COMES_BACK = "2027-01-11";

const ignore = () => null;

/** How it ended, the moment that turned it, and the way back into that moment. */
function CallEnd({
  goals,
  how,
  lead,
  lesson,
  met,
  name,
  review,
  said,
  title,
}: {
  goals: readonly string[];
  how: "agreed" | "fedUp";
  /** Who asked to be shown one. */
  lead: string;
  lesson: string;
  met: readonly boolean[];
  /** Whoever called. */
  name: string;
  review: { note: string; title: string; tryThis: string };
  /** What was said up to the line that turned it, which is the last one. */
  said: readonly { side: Side; words: string }[];
  title: string;
}) {
  const t = useExtracted("teamDemo");
  const isWon = how === "agreed";

  const lines = said.map((line, position) => ({
    ...line,
    isDropped: false,
    position,
    requestId: null,
  }));

  return (
    <DemoHost fullScreen>
      <TaskFrame
        exitHref="#"
        footer={
          <TaskActions>
            <Button variant="outline">{isWon ? t("Make it harder") : t("Start again")}</Button>
            <TaskMainButton onClick={ignore}>
              {isWon ? t("Done") : t("Go back to it")}
            </TaskMainButton>
          </TaskActions>
        }
        headerTitle={title}
      >
        <PracticeResult
          end={{
            counts: true,
            danger: null,
            goals: goals.map((goal, index) => ({ goal, isDone: met[index] ?? false, line: null })),
            hid: null,
            how,
            review: { ...review, knowsTheRest: false, lessons: [], moment: lines.length - 1 },
          }}
          isReviewing={false}
          note={t("Only you see how it went")}
          onReview={ignore}
          practice={{
            channel: "phone",
            code: null,
            comesBack: null,
            courseId: null,
            end: null,
            goals: [...goals],
            help: null,
            isHard: false,
            language: "en",
            lines,
            offer: "",
            partner: null,
            person: { about: "", name, relation: "" },
            side: null,
            situationId: null,
            story: "",
            title,
            tryOf: null,
            whoAsked: lead,
            workId: null,
          }}
        >
          <ListGroup>
            <LessonRow
              company={ADDRESS}
              lesson={{ givenId: toId(1), lessonId: toId(2), minutes: 5, title: lesson }}
            />
            <ComesBackRow byPhone day={new Date(COMES_BACK)} today={new Date(TODAY)} />
            <ShowRow company={ADDRESS} runId={toId(3)} whoAsked={lead} />
          </ListGroup>
        </PracticeResult>
      </TaskFrame>
    </DemoHost>
  );
}

export function SofaCallEnd() {
  const t = useExtracted("teamDemo");

  return (
    <CallEnd
      goals={useSofaGoals()}
      how="fedUp"
      lead="Leo Martins"
      lesson={t("Say no and still help")}
      met={[false, true, false]}
      name="Diane Foster"
      review={{
        note: t("She was telling you there’s a date. Nobody asked which one."),
        title: "",
        tryThis: t("When someone says no, ask what would work."),
      }}
      said={[
        { side: "other", words: t("Ten days. No. No, that doesn’t work.") },
        { side: "person", words: t("It’s the earliest we have.") },
      ]}
      title={t("The sofa arrived torn")}
    />
  );
}

/** What came off the hotel's price, in cents: with nobody asking, and in all. */
const HOTEL_DEAL = { fell: 300_000, off: 700_000 } as const;

/** A deal that closed, and the price that fell without anybody asking. */
export function HotelCallEnd() {
  const t = useExtracted("teamDemo");
  const money = useMoney(useBillCurrency());

  return (
    <CallEnd
      goals={useHotelGoals()}
      how="agreed"
      lead="Sam Okafor"
      lesson={t("Say your price and wait")}
      met={[true, false, true]}
      name="Helen Marsh"
      review={{
        note: t("She didn’t say no. Your price fell {amount} anyway.", {
          amount: money(HOTEL_DEAL.fell),
        }),
        title: t("{name} signed, with {amount} off", {
          amount: money(HOTEL_DEAL.off),
          name: "Helen",
        }),
        tryThis: t("After you say a number, wait."),
      }}
      said={[
        { side: "person", words: t("I could do forty-four.") },
        { side: "other", words: t("Hmm.") },
        { side: "person", words: t("Okay. Forty-one, and we close today.") },
      ]}
      title={t("A hotel wants {share} off", { share: "20%" })}
    />
  );
}
