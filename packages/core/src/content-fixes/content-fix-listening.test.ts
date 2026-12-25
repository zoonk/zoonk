import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { listeningContent, listeningSetFixture } from "@zoonk/testing/fixtures/listening";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { pickListeningSets } from "../exams/listening/pick-listening-sets";
import { listItemSetsForSkills } from "../library/items/item-sets";
import { LIBRARY_BANK } from "../library/items/question-bank";
import { applyChanges } from "./_test-utils/content-fix-steps";

describe("listening set corrections", () => {
  it("picks the replacement listening set for a new mock", async () => {
    const user = await userFixture();
    const blueprint = await examBlueprintFixture({ language: "en" });
    const skill = await skillFixture();
    const recording = await mediaAssetFixture();
    const content = listeningContent();

    const set = await listeningSetFixture({
      content,
      examBlueprintId: blueprint.id,
      mediaAssetId: recording.id,
    });

    const item = await itemFixture({
      content: choiceItemContent("What day does Tom book?"),
      examBlueprintId: blueprint.id,
      setId: set.id,
      setPosition: 0,
      skillId: skill.id,
    });

    const part = { count: 1, plays: 1 as const, sectionName: "Listening", task: content.task };

    const { fix } = await applyChanges([
      {
        id: set.id,
        model: "ItemSet",
        replace: {
          content,
          questions: [
            { content: choiceItemContent("Which day does Tom finally book?"), id: item.id },
          ],
        },
      },
    ]);

    const change = fix.changes[0];
    const replacementId = change && "replacementId" in change ? change.replacementId : null;

    const [picked] = await pickListeningSets({
      examBlueprintId: blueprint.id,
      language: set.language,
      parts: [part],
      scriptLanguage: "en",
      userId: user.id,
    });

    const listed = await listItemSetsForSkills({
      bank: LIBRARY_BANK,
      examBlueprintId: blueprint.id,
      skillIds: [skill.id],
      userId: user.id,
    });

    expect({
      listed: listed.map((entry) => ({
        items: entry.items.length,
        which: entry.id === set.id ? "old" : "replacement",
      })),
      picked: picked?.setId,
    }).toStrictEqual({ listed: [{ items: 1, which: "replacement" }], picked: replacementId });
  });
});
