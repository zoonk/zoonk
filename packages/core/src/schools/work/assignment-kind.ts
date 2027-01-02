import { AssignmentKind } from "@zoonk/db/enums";
import { z } from "zod";

export const assignmentKindSchema = z.enum(AssignmentKind).meta({ id: "AssignmentKind" });
