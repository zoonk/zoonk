import {
  type OwnCapability,
  type TeamsCapability,
  type defineOwnChange,
  type defineOwnRead,
  type defineTeamsChange,
  type defineTeamsRead,
} from "../access/define-teams-capability";

type Defines = {
  defineOwnChange: typeof defineOwnChange;
  defineOwnRead: typeof defineOwnRead;
  defineTeamsChange: typeof defineTeamsChange;
  defineTeamsRead: typeof defineTeamsRead;
};

type Capability = OwnCapability | TeamsCapability;

const recorded = new Map<string, Capability>();

function recording<Define extends (spec: never) => Capability>(define: Define): Define {
  const record = (spec: never) => {
    const capability = define(spec);
    recorded.set(capability.name, capability);
    return capability;
  };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- It takes and returns what `define` does.
  return record as Define;
}

/** The same functions, which also keep whatever they make, so a test reaches what its file doesn't export. */
export function recordDefines(defines: Defines): Defines {
  return {
    ...defines,
    defineOwnChange: recording(defines.defineOwnChange),
    defineOwnRead: recording(defines.defineOwnRead),
    defineTeamsChange: recording(defines.defineTeamsChange),
    defineTeamsRead: recording(defines.defineTeamsRead),
  };
}

export function listRecorded(): Capability[] {
  return [...recorded.values()].toSorted((a, b) => a.name.localeCompare(b.name));
}
