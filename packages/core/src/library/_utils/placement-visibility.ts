import { type LibraryVisibility } from "@zoonk/db";

type Placed = {
  organizationId: string | null;
  ownerId: string | null;
  visibility: LibraryVisibility;
};

function assertSameOrganization({ child, container }: { child: Placed; container: Placed }): void {
  if (child.organizationId !== container.organizationId) {
    throw new Error("Content can only be placed in content of the same organization.");
  }
}

export function assertPlacementVisibility({
  child,
  container,
}: {
  child: Placed;
  container: Placed;
}): void {
  assertSameOrganization({ child, container });

  if (child.visibility === "public") {
    return;
  }

  const hasOwner = child.ownerId !== null || child.organizationId !== null;

  if (container.visibility !== "private" || container.ownerId !== child.ownerId || !hasOwner) {
    throw new Error("Private content can only be placed in its owner's private content.");
  }
}

/** Canonical homes must match owner, organization and visibility exactly; use `assertPlacementVisibility` for reused placements. */
export function assertHomeVisibility({ child, home }: { child: Placed; home: Placed }): void {
  assertSameOrganization({ child, container: home });
  const sameOwner = child.visibility === "public" || child.ownerId === home.ownerId;

  if (child.visibility !== home.visibility || !sameOwner) {
    throw new Error("Content's home must have the same visibility and owner as the content.");
  }
}
