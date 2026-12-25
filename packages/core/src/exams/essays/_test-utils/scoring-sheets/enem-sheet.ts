import { localizeObject } from "@zoonk/db/seed/_utils/localize";
import { buildEnemGrading } from "../../../../../../db/src/seed/library/enem/enem-grading";
import { writtenGradingSchema } from "../../../../library/exams/written-grading";

export const ENEM_GRADING = writtenGradingSchema.parse(
  localizeObject(
    buildEnemGrading({
      handbook: "enem-cartilha",
      manual: "enem-correction-manuals",
      notice: "enem-notice",
    }),
    "pt",
  ),
);
