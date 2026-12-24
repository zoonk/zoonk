import { type GuideBuilder, finish, freeTool, tool } from "../guide-turns";

export const notationPlayerGuide: GuideBuilder<"notationPlayer"> = ({ content }) => ({
  turns: [freeTool(content.prompt), finish(content, [tool()])],
});
