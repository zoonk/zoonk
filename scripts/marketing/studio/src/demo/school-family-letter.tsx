"use client";

import { SchoolProviders } from "@/components/app/school-providers";
import { OfferedTimes } from "@/components/family/meeting-times";
import { MessageView } from "@/components/family/message-view";
import { QuestionPanel } from "@/components/family/question-panel";
import { StepPage } from "@/components/setup/step-page";
import { type FamilyWords } from "@zoonk/core/schools/messages/family-words/family-words";
import { type SeenMessage } from "@zoonk/core/schools/messages/see-message";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { TODAY, toId } from "./school-data";

type School = { color: string; crestUrl: null; name: string };

/** The page a message's link opens, in the language of whoever it was sent to. */
export function FamilyLetter({
  message,
  school,
  sender,
  words,
}: {
  message: Partial<SeenMessage> & Pick<SeenMessage, "kind" | "language" | "title">;
  school: School;
  sender: string;
  words: FamilyWords;
}) {
  return (
    <SchoolProviders>
      <StepPage school={school}>
        <MessageView
          address={{ link: "" }}
          message={{
            answer: null,
            calledBy: null,
            choices: [],
            id: toId(1),
            lines: [],
            mayAnswer: true,
            original: null,
            ours: words,
            reportOf: null,
            school,
            schoolId: toId(1),
            sender,
            senderId: toId(4),
            sentAt: `${TODAY}T08:12:00.000Z`,
            state: null,
            timeZone: "UTC",
            words: "",
            writtenIn: message.language,
            ...message,
          }}
          onAnswered={() => Promise.resolve()}
        />
      </StepPage>
    </SchoolProviders>
  );
}

const OFFERED = [
  "2027-03-16T16:00",
  "2027-03-16T16:20",
  "2027-03-16T16:40",
  "2027-03-17T08:00",
  "2027-03-17T16:00",
  "2027-03-17T16:20",
  "2027-03-18T07:40",
  "2027-03-18T08:00",
] as const;

const PICKED = 5;

export function PickTime({
  asker,
  school,
  title,
}: {
  asker: string;
  school: School;
  title: string;
}) {
  const t = useExtracted("schoolDemo");
  const language = useAppLocale();

  return (
    <SchoolProviders>
      <StepPage school={school}>
        <QuestionPanel
          asker={asker}
          from={{ id: toId(4), name: asker }}
          heading="h1"
          heard={[]}
          language={language}
          question={title}
          school={school}
        >
          <OfferedTimes
            busy={false}
            onBook={() => null}
            onPick={() => null}
            picked={toId(PICKED)}
            timeZone="UTC"
            times={OFFERED.map((time, index) => ({
              how: "inPerson",
              id: toId(index),
              place: t("Room 12"),
              startsAt: `${time}:00.000Z`,
            }))}
          />
        </QuestionPanel>
      </StepPage>
    </SchoolProviders>
  );
}
