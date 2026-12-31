"use client";

import { useMoney } from "@/components/billing/use-money";
import { PracticeEndScreen } from "@/components/practice/practice-end";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { DemoHost } from "./demo-host";
import { DIANE, HELEN } from "./team-calls";
import { ADDRESS, toId } from "./team-day";
import { useHotelGoals, useSofaGoals } from "./team-goals";
import { useBillCurrency } from "./team-local";

type ResultProps = ComponentProps<typeof PracticeEndScreen>;
type Side = ResultProps["practice"]["lines"][number]["side"];

const ignore = () => null;

function CallEnd({
  goals,
  how,
  lead,
  lesson,
  met,
  person,
  review,
  said,
  title,
}: {
  goals: readonly string[];
  how: "agreed" | "fedUp";
  lead: string;
  lesson: string;
  met: readonly boolean[];
  person: ResultProps["practice"]["person"];
  review: { note: string; title: string; tryThis: string };
  said: readonly { side: Side; words: string }[];
  title: string;
}) {
  const lines = said.map((line, position) => ({
    ...line,
    isDropped: false,
    position,
    requestId: null,
  }));

  return (
    <DemoHost fullScreen>
      <PracticeEndScreen
        company={ADDRESS}
        end={{
          counts: true,
          danger: null,
          goals: goals.map((goal, index) => ({ goal, isDone: met[index] ?? false, line: null })),
          hid: null,
          how,
          review: {
            ...review,
            knowsTheRest: false,
            lessons: [{ givenId: toId(1), lessonId: toId(2), minutes: 5, title: lesson }],
            moment: lines.length - 1,
          },
        }}
        exitHref="#"
        isReviewing={false}
        onReview={ignore}
        practice={{
          channel: "phone",
          code: null,
          courseId: null,
          end: null,
          goals: [...goals],
          help: null,
          isHard: false,
          language: "en",
          lines,
          mood: how === "agreed" ? "warm" : "gone",
          offer: "",
          partner: null,
          person,
          side: null,
          situationId: toId(1),
          story: "",
          title,
          tryOf: null,
          whoAsked: lead,
          workId: null,
        }}
        runId={toId(3)}
      />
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
      person={DIANE}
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
      person={HELEN}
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
