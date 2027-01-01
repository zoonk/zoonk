import { type ExamWorth } from "@zoonk/core/exams/exam-worth-contract";
import { WorthList } from "@zoonk/learn/how-it-works/order-picture";
import { NoticePaper } from "@zoonk/learn/how-it-works/papers";
import { PaperSheet, Scene, placeStyle } from "@zoonk/ui/components/poster";
import { getExtracted } from "next-intl/server";
import { Piece } from "../poster-art";
import { getUsualWords } from "../usual-words";

/** An exam's subjects in its notice's order, and what each counts, the most first. */
export type WeighedExam = { subjects: readonly string[]; worth: ExamWorth };

function OrderScene({ weighed }: { weighed: WeighedExam | null }) {
  return (
    <Scene height={780} phone={470}>
      <PaperSheet at={[-20, 90, 400, -6]} phone={[4, 20, 262, -6]}>
        <NoticePaper subjects={weighed?.subjects} />
      </PaperSheet>
      {weighed ? (
        <div
          className="st-piece st-worth"
          style={placeStyle({ at: [150, 300, 450, 3], layer: 3, phone: [70, 170, 300, 3] })}
        >
          <WorthList worth={weighed.worth} />
        </div>
      ) : (
        <Piece at={[190, 190, 390, 3]} layer={3} name="planExam" phone={[98, 84, 268, 3]} />
      )}
    </Scene>
  );
}

/**
 * Where an exam's plan starts, over the notice that only lists its subjects: by what they count, or
 * an example's plan when no notice says it.
 */
export async function getExamOrderIdea({ weighed = null }: { weighed?: WeighedExam | null } = {}) {
  const [t, usual] = await Promise.all([getExtracted("marketing"), getUsualWords()]);

  return {
    headline: usual.order,
    lead: t(
      "We read your exam’s official documents and turn every subject into short lessons, with what counts most first.",
    ),
    scene: <OrderScene weighed={weighed} />,
  };
}
