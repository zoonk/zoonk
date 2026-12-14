import { type ExamFormatPick } from "../../lookahead/exam-format-skills";

export type WritingPick = Omit<ExamFormatPick, "answerFormat"> & {
  answerFormat:
    | ExamFormatPick["answerFormat"]
    | { format: "trueFalse" | "typed"; entry: null; options: null; select: null };
};

export function getExam({ answerFormat, skill, style }: WritingPick) {
  return (
    skill.exam && {
      ...skill.exam,
      optionCount: answerFormat.options ?? skill.exam.optionCount,
      style: style ?? skill.exam.style,
    }
  );
}
