import { describe, expect, it, vi } from "vitest";
import { baseRecipe, sandboxBaseName } from "./sandbox-bases";
import { AS_LEARNER, SANDBOX_WRAPPER } from "./sandbox-wrapper";
import type * as Wrapper from "./sandbox-wrapper";

describe(sandboxBaseName, () => {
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
