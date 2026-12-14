import { describeModels } from "./describe-models";
import { staffRead } from "./read";

export function getStaffModels() {
  return staffRead({
    call: { verb: "models" },
    run: () => {
      const models = describeModels();
      return Promise.resolve({ data: { models }, rows: models.length });
    },
  });
}
