import { type BrandConnection } from "@zoonk/core/brands/connections/list-connections";
import { type AIToolKind, findAIToolKind } from "@zoonk/ui/components/ai-tool-icon";

export function getConnectionKind({
  address,
  kind,
}: Pick<BrandConnection, "address" | "kind">): AIToolKind | null {
  return kind === "cli" ? "commandLine" : findAIToolKind(address ? [address] : []);
}

/** The tools this person connected themselves; a teammate's works only for the teammate. */
export function getOwnToolKinds(connections: readonly BrandConnection[], personId: string) {
  return connections
    .filter((connection) => connection.person.id === personId)
    .map((connection) => getConnectionKind(connection));
}
