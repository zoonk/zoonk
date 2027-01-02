import { getExampleTopics } from "@/lib/public/examples/example-goals";
import { type ExamWorth } from "@zoonk/core/exams/exam-worth-contract";
import { SubjectPile } from "@zoonk/learn/how-it-works/subject-pile";
import { WorthList } from "@zoonk/learn/how-it-works/worth-list";
import { Drawing, Scene } from "@zoonk/ui/components/poster";
import { keepDashes } from "@zoonk/utils/spaced-marks";
import { getExtracted } from "next-intl/server";
import { DrawnCard, Piece } from "../poster-art";
import { getUsualWords } from "../usual-words";

/** An exam's subjects in its notice's order, and what each counts, the most first; empty when it doesn't say. */
export type WeighedExam = {
  /** The one of its jobs, phases or papers this is the order of; null when it's everyone's. */
  job: string | null;
  subjects: readonly string[];
  worth: ExamWorth;
};

/** In line with the names in the list under it. */
const JOB_ROOM = { padding: "1.1em 1.4em 0" };

async function OrderScene({ exam }: { exam: WeighedExam | null }) {
  const subjects = exam ? exam.subjects : await getExampleTopics();

  return (
    <Scene height={800} phone={520}>
      <Drawing at={[-10, 40, 440, -3]} phone={[6, 8, 270, -3]}>
        <SubjectPile subjects={subjects} />
      </Drawing>
      {exam ? (
        <DrawnCard at={[170, 300, 440, 3]} layer={3} phone={[76, 186, 296, 3]}>
          {exam.job && (
            <p className="text-muted-foreground truncate font-semibold" style={JOB_ROOM}>
              {keepDashes(exam.job)}
            </p>
          )}
          <WorthList worth={exam.worth} />
        </DrawnCard>
      ) : (
        <Piece at={[200, 220, 390, 3]} layer={3} name="planExam" phone={[104, 136, 266, 3]} />
      )}
    </Scene>
  );
}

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
