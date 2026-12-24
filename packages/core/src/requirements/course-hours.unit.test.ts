import { describe, expect, it } from "vitest";
import { getWayTaught, lawCourses } from "./course-hours";
import { findLawCard } from "./requirements";

function way(cardId: string, place: { city?: string; country: string; region?: string }) {
  const card = findLawCard(cardId);
  return card && getWayTaught(card, { place });
}

describe("a law’s hours and our course", () => {
  it("is offered in Illinois outside Chicago, and nowhere its city or state asks for more than it has", () => {
    const illinois = { country: "US", region: "IL" };

    expect(way("us-harassment-illinois", { ...illinois, city: "Springfield" })).toBe("here");
    expect(way("us-harassment-illinois", { ...illinois, city: "Chicago" })).toBe("elsewhere");
    // It didn't say its city, and one of them asks for hours we don't have.
    expect(way("us-harassment-illinois", illinois)).toBe("elsewhere");

    const states = "us-harassment-connecticut-delaware-maine";

    expect(way(states, { country: "US", region: "CT" })).toBe("elsewhere");
    expect(way(states, { country: "US", region: "ME" })).toBe("here");
    expect(way("us-harassment-new-york", { country: "US", region: "NY" })).toBe("here");
  });

  it("follows the hours a company sets itself, and leaves to a person what only one can teach", () => {
    expect(way("br-machines", { country: "BR" })).toBe("here");
    expect(way("br-food", { country: "BR" })).toBe("here");
    expect(way("br-forklifts", { country: "BR" })).toBe("inPerson");
  });

  it("is written only where some company can be given it", () => {
    const written = new Set(lawCourses.map(({ id }) => id));

    for (const id of ["br-checkout", "br-call-center", "br-cipa"]) {
      expect(findLawCard(id)).not.toBeNull();
      expect(way(id, { country: "BR" })).toBe("elsewhere");
      expect(written.has(id)).toBe(false);
    }

    expect(written.has("us-harassment-illinois")).toBe(true);
  });
});
