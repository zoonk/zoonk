import { describe, expect, it } from "vitest";
import { getWayTaught, lawCourses } from "./course-hours";
import { findLawCard } from "./requirements";
import { type Place } from "./where";

function way(cardId: string, place: Place, schedule?: string | null) {
  const card = findLawCard(cardId);
  return card && getWayTaught(card, { place, schedule });
}

describe("a law’s hours and our course", () => {
  it("is offered in Illinois outside Chicago, and nowhere its city or state asks for more than it has", () => {
    const illinois = { country: "US", region: "IL" };

    expect(way("us-harassment-illinois", illinois, "illinois")).toBe("here");
    expect(way("us-harassment-illinois", illinois, "chicago")).toBe("elsewhere");
    // They were asked and don't know, so it may be the city's. Nobody was asked before it's on a list.
    expect(way("us-harassment-illinois", illinois, null)).toBe("elsewhere");
    expect(way("us-harassment-illinois", illinois)).toBe("here");

    const states = "us-harassment-connecticut-delaware-maine";

    expect(way(states, { country: "US", region: "CT" })).toBe("elsewhere");
    expect(way(states, { country: "US", region: "ME" })).toBe("here");
    expect(way("us-harassment-new-york", { country: "US", region: "NY" })).toBe("here");
  });

  it("follows the hours a company sets itself, and leaves to a person what only one can teach", () => {
    expect(way("br-food", { country: "BR" })).toBe("here");
    expect(way("br-machines", { country: "BR" })).toBe("inPerson");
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
