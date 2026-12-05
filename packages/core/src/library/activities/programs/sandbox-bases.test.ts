import { describe, expect, it, vi } from "vitest";
import { SANDBOX_LANGUAGE_IDS } from "./program-languages";
import { baseRecipe, sandboxBaseName } from "./sandbox-bases";
import { AS_LEARNER, SANDBOX_WRAPPER } from "./sandbox-wrapper";
import type * as Wrapper from "./sandbox-wrapper";

const BASE_NAME = /^code-[a-z0-9]+(?:-[a-z0-9]+)*-[0-9a-f]{12}$/u;

describe(sandboxBaseName, () => {
  it("names each language's base by a hash of what the build puts in it", () => {
    const names = SANDBOX_LANGUAGE_IDS.map((language) => sandboxBaseName(language));

    expect(names.every((name) => BASE_NAME.test(name))).toBe(true);
    expect(new Set(names).size).toBe(names.length);
  });

  it("builds a new base when the wrapper changes", async () => {
    vi.resetModules();

    vi.doMock("./sandbox-wrapper", async (original) => ({
      ...(await original<typeof Wrapper>()),
      SANDBOX_WRAPPER: "#!/bin/bash\nexit 0\n",
    }));

    const changed = await import("./sandbox-bases");

    expect(changed.sandboxBaseName("cpp")).not.toBe(sandboxBaseName("cpp"));

    vi.doUnmock("./sandbox-wrapper");
  });
});

describe(baseRecipe, () => {
  it("warms go's build cache as the learner its compiles run as, once the learner exists", () => {
    const recipe = baseRecipe("go");
    const warm = recipe.indexOf(`${AS_LEARNER} go build std`);

    expect(SANDBOX_WRAPPER).toContain(`${AS_LEARNER} "$@"`);
    expect(warm).toBeGreaterThan(recipe.indexOf("useradd"));
  });
});
