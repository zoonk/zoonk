import { getAllowance } from "../get-allowance";

export async function lessonAllowance() {
  const allowance = await getAllowance();
  return allowance?.items.find((item) => item.kind === "lessonStart");
}
