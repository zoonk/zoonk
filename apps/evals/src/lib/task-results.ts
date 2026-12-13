import path from "node:path";
import { entries } from "./comparisons/storage";

const RESULTS_DIR = path.join(process.cwd(), "eval-results", "results");

export async function countScoredModels(taskId: string): Promise<number> {
  const files = await entries(path.join(RESULTS_DIR, taskId));

  return files.filter((file) => file.isFile() && file.name.endsWith(".json")).length;
}
