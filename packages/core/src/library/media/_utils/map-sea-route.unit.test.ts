import { describe, expect, it } from "vitest";
import { measureRoom } from "./map-room";
import { findSeaRoute } from "./map-sea-route";

describe(findSeaRoute, () => {
  it("keeps a ship inside the enlarged part, where its line would be cut off", async () => {
    const within = { height: 200, width: 200, x: 200, y: 100 };

    // The coast ends just past the frame on the left, and inside it on the right.
    const land = await measureRoom({
      canvas: { height: 400, width: 600 },
      shapes: `<rect x="160" y="190" width="220" height="20" fill="#ffffff"/>`,
    });

    const way = findSeaRoute({
      land,
      stops: [
        { x: 220, y: 150 },
        { x: 220, y: 250 },
      ],
      within,
    });

    const across = way.map(({ x }) => x);

    expect(Math.min(...across)).toBeGreaterThanOrEqual(within.x);
    expect(Math.max(...across)).toBeGreaterThan(380);
  });
});
