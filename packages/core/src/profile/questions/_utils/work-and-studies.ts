import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { PROFILE_CONTENT } from "../profile-options";
import { type ProfileQuestionState, savedProfileAnswer } from "./profile-question-state";

export type WorkAndStudies = {
  job: string | null;
  studies: string[];
  workStatus: "neither" | "student" | "work" | "workAndStudy" | null;
};

export function readWorkAndStudies({
  locale,
  state,
}: {
  locale: string;
  state: ProfileQuestionState;
}): WorkAndStudies {
  const work = savedProfileAnswer({ question: "work", state });
  const studied = savedProfileAnswer({ question: "studies", state });
  const labels = PROFILE_CONTENT[getSupportedLocaleFromLanguage(locale)].options.studies;

  const job = work.question === "work" && !work.answer.declined ? work.answer.job : null;
  const workStatus = work.question === "work" && !work.answer.declined ? work.answer.status : null;

  const studies =
    studied.question === "studies" && !studied.answer.declined
      ? studied.answer.studies.flatMap(({ field, subject }) => {
          if ((field === "school" || field === "other") && !subject) {
            return [];
          }

          const label = labels[field]?.label ?? field;
          return [subject ? `${label}: ${subject}` : label];
        })
      : [];

  return { job, studies, workStatus };
}
