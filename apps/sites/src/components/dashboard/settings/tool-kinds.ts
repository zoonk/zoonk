import { type BrandConnection } from "@zoonk/core/brands/connections/list-connections";
import { type AIToolKind, findAIToolKind } from "@zoonk/ui/components/ai-tool-icon";

export function getConnectionKind({
  addresses,
  kind,
}: Pick<BrandConnection, "addresses" | "kind">): AIToolKind | null {
  return kind === "cli" ? "commandLine" : findAIToolKind(addresses);
}
