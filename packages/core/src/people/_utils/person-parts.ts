import { calculateBeltLevel } from "@zoonk/utils/belt-level";
import { readSocialLink } from "@zoonk/utils/social-links";
import { hasUserLearningProgress } from "../../progress/user-progress";
import { type InterestProducts, type PageRows } from "./page-rows";

export function toBelt(progress: PageRows["progress"]) {
  if (!hasUserLearningProgress(progress)) {
    return null;
  }

  const { color, level } = calculateBeltLevel(Number(progress.totalBrainPower));
  return { color, level };
}

export function toLink(url: string) {
  return { network: readSocialLink(url)?.network ?? null, url };
}

export function toInterest({
  interest,
  products,
}: {
  interest: PageRows["interests"][number];
  products: InterestProducts;
}) {
  const { id, line, productId, title, verb } = interest;
  return { id, line, product: (productId && products.get(productId)) || null, title, verb };
}

export function toProject({ id, imageUrl, line, title }: PageRows["projects"][number]) {
  return { id, imageUrl, line, title };
}
