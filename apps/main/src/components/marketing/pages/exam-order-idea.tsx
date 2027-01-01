import { type ExamWorth } from "@zoonk/core/exams/exam-worth-contract";
import { WorthList } from "@zoonk/learn/how-it-works/order-picture";
import { NoticePaper } from "@zoonk/learn/how-it-works/papers";
import { PaperSheet, Scene } from "@zoonk/ui/components/poster";
import { getExtracted } from "next-intl/server";
import { DrawnCard, Piece } from "../poster-art";
import { getUsualWords } from "../usual-words";

/** An exam's subjects in its notice's order, and what each counts, the most first; empty when it doesn't say. */
export type WeighedExam = { subjects: readonly string[]; worth: ExamWorth };

function OrderScene({ exam }: { exam: WeighedExam | null }) {
  return (
    <Scene height={780} phone={470}>
      <PaperSheet at={[-20, 90, 400, -6]} phone={[4, 20, 262, -6]}>
        <NoticePaper subjects={exam?.subjects} />
      </PaperSheet>
      {exam ? (
        <DrawnCard at={[150, 270, 450, 3]} layer={3} phone={[70, 150, 300, 3]}>
          <WorthList worth={exam.worth} />
        </DrawnCard>
      ) : (
        <Piece at={[190, 190, 390, 3]} layer={3} name="planExam" phone={[98, 84, 268, 3]} />
      )}
    </Scene>
  );
}

/**
 * Where an exam's plan starts, over the notice that only lists its subjects: by what they count. A
 * page about no exam in particular shows an example's plan.
 */
export async function getExamOrderIdea({ exam = null }: { exam?: WeighedExam | null } = {}) {
  const [t, usual] = await Promise.all([getExtracted("marketing"), getUsualWords()]);

  return {
    headline: usual.order,
    lead: t(
      "We read your exam’s official documents and turn every subject into short lessons, with what counts most first.",
    ),
    scene: <OrderScene exam={exam} />,
  };
}
