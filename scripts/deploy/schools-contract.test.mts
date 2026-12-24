import { describe, expect, it } from "vitest";
import { schemasIn } from "../../apps/api/contract/contract-parts.mts";
import { type Node, isObject } from "../../apps/api/contract/native-union-names.mts";
import { contractChanges } from "./contract-changes.mts";
import { plainText } from "./contract-questions.mts";
import { readFirstVersion, readSchoolsContract } from "./schools-contract.mts";

async function listBroken(current: Node): Promise<string[]> {
  const changes = await contractChanges({ current, released: readFirstVersion() });
  return changes.map((change) => `${change.operationId}: ${plainText(change)}`);
}

/** The contract with something taken away or added by hand. */
function changed(change: (contract: Node) => void): Node {
  const contract = structuredClone(readSchoolsContract());
  change(contract);
  return contract;
}

function propertiesOf(contract: Node, type: string): Node {
  const schema = schemasIn(contract)[type];

  if (!isObject(schema) || !isObject(schema.properties)) {
    throw new Error(`${type} has no fields`);
  }

  return schema.properties;
}

describe("what the schools' apps read", () => {
  it("is all still there", async () => {
    await expect(
      listBroken(readSchoolsContract()),
      "An app in a store breaks. While none is there, run `node scripts/deploy/schools-contract.mts` (.agents/guides/schools-api.md)",
    ).resolves.toStrictEqual([]);
  });

  it("notices an operation or a field that goes, and lets one join", async () => {
    const withoutOperation = changed(({ paths }) => {
      if (isObject(paths)) {
        delete paths["/schools/seeRoll"];
      }
    });

    const withoutField = changed((contract) => {
      delete propertiesOf(contract, "SeeRollOutput").takenBy;
    });

    const withField = changed((contract) => {
      propertiesOf(contract, "SeeRollOutput").weather = { type: "string" };
    });

    await expect(listBroken(withoutOperation)).resolves.not.toStrictEqual([]);
    await expect(listBroken(withoutField)).resolves.not.toStrictEqual([]);
    await expect(listBroken(withField)).resolves.toStrictEqual([]);
  });
});
