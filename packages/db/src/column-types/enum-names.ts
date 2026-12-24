import { type EnumNames, readContractSource } from "./contract-source.ts";

export function readEnumNames(contractDirectory: string): EnumNames {
  const { enums } = readContractSource(contractDirectory);

  return Object.fromEntries(
    enums.flatMap(({ members, typeName }) => {
      const renamed = members.filter(({ name, stored }) => name !== stored);

      return renamed.length > 0
        ? [[typeName, Object.fromEntries(renamed.map(({ name, stored }) => [stored, name]))]]
        : [];
    }),
  );
}
