import { mapRegions, regionName } from "../../map-regions";
import { type GuideBuilder, finish, look, row, rows, tap, tool } from "../guide-turns";

export const mapExplorerGuide: GuideBuilder<"mapExplorer"> = ({ content, language, words }) => {
  const { check, fields, prompt } = content;
  const { baseMapId, places, target } = fields;

  if (!target) {
    return {
      opening: [tool()],
      turns: [
        ...places.map(({ id }) =>
          look(`place:${id}`, null, [tool({ work: { selectedId: id, visited: [id] } })]),
        ),
        finish(content, [
          tool({ work: { visited: places.map(({ id }) => id) } }),
          rows(
            "number",
            places.map(({ id, label, reveals }) => row(id, label, "plain", { note: reveals })),
          ),
        ]),
      ],
    };
  }

  const names = new Intl.DisplayNames([language], { type: "region" });
  const why = "explanation" in check ? check.explanation : null;

  return {
    opening: [tool()],
    turns: [
      {
        ask: prompt,
        id: "regions",
        move: tap(
          mapRegions(baseMapId).map((region) => {
            const isCorrect = target.ids.includes(region.id);
            const name = regionName(region, names);

            return {
              id: region.id,
              isCorrect,
              line: isCorrect ? why : words.thatIs(name),
              text: name,
            };
          }),
          words.notHere,
          target.count,
        ),
        scene: [tool()],
        tell: null,
      },
    ],
  };
};
