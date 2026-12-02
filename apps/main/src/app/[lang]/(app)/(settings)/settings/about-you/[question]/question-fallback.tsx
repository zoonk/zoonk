"use client";

import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-contract";
import { AboutYouQuestionSkeleton } from "@zoonk/learn/profile-questions/about-you-question-screen";
import { useParams } from "next/navigation";

/** The router knows the question as soon as it's tapped, so its header shows while the answer loads. */
export function QuestionFallback() {
  const { question } = useParams<{ question: string }>();

  return <AboutYouQuestionSkeleton question={isProfileQuestion(question) ? question : null} />;
}
