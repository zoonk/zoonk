import { VideoPaper } from "@zoonk/learn/how-it-works/course-papers";
import { ChatPaper, HighlightsPaper, TimetablePaper } from "@zoonk/learn/how-it-works/desk-papers";
import { WordListPaper } from "@zoonk/learn/how-it-works/papers";
import { PaperSheet, Scene } from "@zoonk/ui/components/poster";

/** What a visitor studies with today, scattered around the first words: the plan they get lies on top of it. */
export function HomeHeroPapers() {
  return (
    <Scene height={940} phone={190} width={1440}>
      <PaperSheet at={[-34, 128, 272, -9]} phone={null}>
        <VideoPaper />
      </PaperSheet>
      <PaperSheet at={[-18, 398, 250, 7]} phone={null}>
        <WordListPaper />
      </PaperSheet>
      <PaperSheet at={[74, 668, 300, -7]} phone={[-44, 22, 196, -9]}>
        <TimetablePaper />
      </PaperSheet>
      <PaperSheet at={[1196, 112, 272, 9]} phone={[240, 16, 196, 9]}>
        <HighlightsPaper />
      </PaperSheet>
      <PaperSheet at={[1206, 382, 262, -7]} phone={null}>
        <ChatPaper />
      </PaperSheet>
    </Scene>
  );
}
