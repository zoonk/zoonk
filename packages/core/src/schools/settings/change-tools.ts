import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type SchoolArea } from "../access/areas";
import { defineSchoolChange, defineSchoolRead } from "../access/define-school-capability";
import { checkPlan, hasLessons } from "../plans/school-plan";
import { hasFamilies } from "../schools/has-families";
import { changeSettings } from "./change-settings";
import { type SchoolTool, isToolOn } from "./tools";

const areaTools = z.enum(["attendance", "marks", "messages"] satisfies SchoolTool[]);
/** Off until a school says someone reads its teachers' plans before class. */
const READS_PLANS = "readsPlans" as const;
const toolSchema = z.enum([...areaTools.options, READS_PLANS]);
const toolsSchema = z.object({ tools: z.array(z.object({ on: z.boolean(), tool: toolSchema })) });

/** Only what its plan has. */
export const seeSchoolTools = defineSchoolRead({
  area: "settings",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeSchoolTools",
  output: toolsSchema,
  run: async ({ school }) => {
    const { kind, plan, settings } = school;

    const has = (area: SchoolArea) =>
      checkPlan(plan, { action: "see", area }) === "open" &&
      (area !== "messages" || hasFamilies(school));

    return {
      tools: [
        ...areaTools.options
          .filter((tool) => has(tool))
          .map((tool) => ({ on: isToolOn({ settings, tool }), tool })),
        // A teacher alone has nobody to read theirs, and without our plans there are none to read.
        ...(kind === "solo" || !hasLessons(plan)
          ? []
          : [{ on: settings.readsPlans, tool: READS_PLANS }]),
      ],
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** Off means it's gone from every menu, for everyone, and its records stay. */
export const switchSchoolTool = defineSchoolChange({
  alsoChanges: ["attendance", "marks", "messages", "results", "teaching"],
  area: "settings",
  input: z.strictObject({ on: z.boolean(), schoolId: uuidSchema(), tool: toolSchema }),
  name: "switchSchoolTool",
  output: z.object({}),
  run: async ({ db, school }, { on, tool }) => {
    const { before } = await changeSettings(db, {
      schoolId: school.id,
      toNext: ({ toolsOff }) =>
        tool === READS_PLANS
          ? { readsPlans: on }
          : { toolsOff: [...toolsOff.filter((one) => one !== tool), ...(on ? [] : [tool])] },
    });

    return {
      after: { [tool]: on },
      before: {
        [tool]: tool === READS_PLANS ? before.readsPlans : isToolOn({ settings: before, tool }),
      },
      output: {},
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
