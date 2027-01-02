import { describe, expect, it } from "vitest";
import { getFirstName } from "./first-name";

describe(getFirstName, () => {
  it.each([
    ["Célia Ramos", "Célia"],
    ["Dona Célia", "Dona Célia"],
    ["Dr. Ana Souza", "Dr. Ana"],
    ["Frau Dr. Müller", "Frau Dr. Müller"],
    ["Mrs. Diane Cole", "Mrs. Diane"],
    ["Diane", "Diane"],
    ["Doña", "Doña"],
  ])("calls “%s” “%s”", (name, called) => {
    expect(getFirstName(name)).toBe(called);
  });
});
