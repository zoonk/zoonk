import { getExampleTopics } from "@/lib/public/examples/example-goals";
import { type ExamWorth } from "@zoonk/core/exams/exam-worth-contract";
import { WorthList } from "@zoonk/learn/how-it-works/order-picture";
import { SubjectPile } from "@zoonk/learn/how-it-works/subject-pile";
import { Drawing, Scene } from "@zoonk/ui/components/poster";
import { getExtracted } from "next-intl/server";
import { DrawnCard, Piece } from "../poster-art";
import { getUsualWords } from "../usual-words";

/** An exam's subjects in its notice's order, and what each counts, the most first; empty when it doesn't say. */
export type WeighedExam = { subjects: readonly string[]; worth: ExamWorth };

async function OrderScene({ exam }: { exam: WeighedExam | null }) {
  const subjects = exam ? exam.subjects : await getExampleTopics();

  return (
    <Scene height={800} phone={520}>
      <Drawing at={[-10, 40, 440, -3]} phone={[6, 8, 270, -3]}>
        <SubjectPile subjects={subjects} />
      </Drawing>
      {exam ? (
        <DrawnCard at={[170, 300, 440, 3]} layer={3} phone={[76, 186, 296, 3]}>
          <WorthList worth={exam.worth} />
        </DrawnCard>
      ) : (
        <Piece at={[200, 220, 390, 3]} layer={3} name="planExam" phone={[104, 136, 266, 3]} />
      )}
    </Scene>
  );
}

/**
 * Where an exam's plan starts, by what each subject counts, over the heap of everything it covers. A
 * page about no exam in particular shows an example's topics and plan.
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
