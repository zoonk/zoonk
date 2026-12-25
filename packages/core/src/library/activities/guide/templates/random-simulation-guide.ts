import { type GuideBuilder, finish, freeTool, tool } from "../guide-turns";

/** In `chance` the question is the learner's guess, so it comes before the first run, after what is run. */
export const randomSimulationGuide: GuideBuilder<"randomSimulation"> = ({ content }) =>
  content.fields.mode === "chance"
    ? { turns: [{ ...finish(content, []), tell: content.prompt }, freeTool(content.prompt)] }
    : { opening: [tool()], turns: [freeTool(content.prompt), finish(content, [tool()])] };
