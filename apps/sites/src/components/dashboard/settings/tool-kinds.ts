import { type BrandConnection } from "@zoonk/core/brands/connections/list-connections";
import { type AIToolKind, findAIToolKind } from "@zoonk/ui/components/ai-tool-icon";

export function getConnectionKind({
  address,
  kind,
}: Pick<BrandConnection, "address" | "kind">): AIToolKind | null {
  return kind === "cli" ? "commandLine" : findAIToolKind(address ? [address] : []);
}
