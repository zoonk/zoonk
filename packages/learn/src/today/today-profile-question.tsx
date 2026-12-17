"use client";

import { UserRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { type ProfileQuestion } from "../profile-questions/profile-draft";
import { useProfileQuestionTitle } from "../profile-questions/profile-question-copy";
import { useTodayScreen } from "./today-context";

/** These change how every lesson is written; the rest pick what its examples are about. */
const LESSON_QUESTIONS = new Set<ProfileQuestion>(["addressForm", "conditions", "learningSupport"]);

function QuestionRow({ question }: { question: ProfileQuestion }) {
  const t = useExtracted();
  const { actions } = useTodayScreen();
  const title = useProfileQuestionTitle(question);

  return (
    <ListRowLink href={actions.profileQuestionHref(question)}>
      <ListRowLeading>
        <ListRowIcon>
          <UserRoundIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        <ListRowDescription>
          {LESSON_QUESTIONS.has(question)
            ? t({
                description:
                  "Under a question about the learner: what the answer is used for, how lessons are written.",
                message: "For your lessons",
              })
            : t({
                description:
                  "Under a question about the learner: what the answer is used for, picking the examples in lessons.",
                message: "For your examples",
              })}
        </ListRowDescription>
      </ListRowContent>
    </ListRowLink>
  );
}

/** One question about the learner, left for after their first lessons. */
export function TodayProfileQuestion() {
  const { profileQuestion } = useTodayScreen().today;
  return profileQuestion && <QuestionRow question={profileQuestion} />;
}
