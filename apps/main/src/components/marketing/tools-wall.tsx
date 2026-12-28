import { getExtracted } from "next-intl/server";
import { WallGroup } from "./features-wall";
import { getToolGroupName, getToolNames } from "./marketing-names";
import { Piece } from "./poster-art";
import { MapPiece } from "./poster-map";
import { WallPoster } from "./wall-poster";

/** The tools by the names people search for, each a page with a box to use right away. */
export async function ToolsGroup() {
  const [t, tools, word] = await Promise.all([
    getExtracted("marketing"),
    getToolNames(),
    getToolGroupName(),
  ]);

  return (
    <WallGroup id="tools" line={t("Try one thing right now. No account needed.")} word={word}>
      <WallPoster name={tools["mind-maps"]} slug="mind-maps" span={4} tone="peach">
        <MapPiece
          alt={t("A mind map of percent change, drawn on one page.")}
          at={[46, 160, 295, 4]}
          id="percent"
          phone={[25, 165, 300, 4]}
        />
      </WallPoster>
      <WallPoster name={tools["short-lessons"]} slug="short-lessons" span={4} tone="mint">
        <Piece
          alt={t("A question explained step by step, as a short lesson.")}
          at={[48, 165, 290, -3]}
          name="lessonWorked"
          phone={[30, 165, 290, -3]}
        />
      </WallPoster>
      <WallPoster name={tools["study-plan"]} slug="study-plan" span={4} tone="blue">
        <Piece
          alt={t("The first lessons of a plan to become a data analyst.")}
          at={[48, 165, 290, 3]}
          name="planCareer"
          phone={[30, 165, 290, 3]}
        />
      </WallPoster>
    </WallGroup>
  );
}
