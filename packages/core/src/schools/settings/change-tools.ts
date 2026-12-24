import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead } from "../access/define-school-capability";
import { checkPlan } from "../plans/school-plan";
import { changeSettings } from "./change-settings";
import { type SchoolTool, isToolOn } from "./tools";

const toolSchema = z.enum(["attendance", "marks", "messages"] satisfies SchoolTool[]);
const toolsSchema = z.object({ tools: z.array(z.object({ on: z.boolean(), tool: toolSchema })) });

/** Only what its plan has: a teacher alone has none of them. */
export const seeSchoolTools = defineSchoolRead({
  area: "settings",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeSchoolTools",
  output: toolsSchema,
  run: async ({ school: { plan, settings } }) => ({
    tools: toolSchema.options
      .filter(
        (tool) => checkPlan(plan, { action: "see", area: tool, audiences: ["staff"] }) === "open",
      )
      .map((tool) => ({ on: isToolOn({ settings, tool }), tool })),
  }),
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** Off means it's gone from every menu, for everyone, and its records stay. */
export const switchSchoolTool = defineSchoolChange({
  alsoChanges: ["attendance", "marks", "messages", "results"],
  area: "settings",
  input: z.strictObject({ on: z.boolean(), schoolId: uuidSchema(), tool: toolSchema }),
  name: "switchSchoolTool",
  output: z.object({}),
  run: async ({ db, school }, { on, tool }) => {
    const { before } = await changeSettings(db, {
      schoolId: school.id,
      toNext: ({ toolsOff }) => ({
        toolsOff: [...toolsOff.filter((one) => one !== tool), ...(on ? [] : [tool])],
      }),
    });

    return {
      after: { [tool]: on },
      before: { [tool]: isToolOn({ settings: before, tool }) },
      output: {},
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
