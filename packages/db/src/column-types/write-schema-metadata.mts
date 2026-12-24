import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readContractSource } from "./contract-source.ts";

/** Describes every model, field and enum for the staff tools, from the contract Prisma emitted. */
const generated = join(import.meta.dirname, "../generated");

type ContractField = {
  many?: object;
  nullable: boolean;
  type: { codecId: string; typeParams?: { length?: number; typeName?: string } };
};

type ContractModel = {
  fields: Record<string, ContractField>;
  relations: Record<string, { cardinality: string; nullable?: boolean; to: { model: string } }>;
  storage: { fields: Record<string, { column: string }>; table: string };
};

type Contract = {
  domain: { namespaces: { public: { models: Record<string, ContractModel> } } };
  storage: {
    namespaces: {
      public: { entries: { table: Record<string, { primaryKey: { columns: string[] } }> } };
    };
  };
};

const TYPES: Record<string, { nativeType: string | null; type: string }> = {
  "pg/bool@1": { nativeType: null, type: "Boolean" },
  "pg/bytea@1": { nativeType: null, type: "Bytes" },
  "pg/float8@1": { nativeType: null, type: "Float" },
  "pg/int2@1": { nativeType: "SmallInt", type: "Int" },
  "pg/int4@1": { nativeType: null, type: "Int" },
  "pg/int8@1": { nativeType: null, type: "BigInt" },
  "pg/jsonb@1": { nativeType: null, type: "Json" },
  "pg/text@1": { nativeType: null, type: "String" },
  "pg/timestamp-date@1": { nativeType: null, type: "DateTime" },
  "pg/uuid@1": { nativeType: "Uuid", type: "String" },
  "sql/char@1": { nativeType: "Char", type: "String" },
  "sql/varchar@1": { nativeType: "VarChar", type: "String" },
  "zoonk/day@1": { nativeType: "Date", type: "DateTime" },
};

// oxlint-disable-next-line typescript/no-unsafe-assignment -- The file Prisma just wrote.
const contract: Contract = JSON.parse(
  readFileSync(join(generated, "contract/contract.json"), "utf8"),
);

const { enums } = readContractSource(join(import.meta.dirname, "../contract"));

function describeType(field: ContractField, name: string) {
  const { codecId, typeParams } = field.type;

  if (codecId === "zoonk/enum@1") {
    const type = enums.find(({ typeName }) => typeName === typeParams?.typeName)?.name;
    return { kind: "enum", nativeType: null, type };
  }

  const known = TYPES[codecId];

  if (!known) {
    throw new Error(`Add ${codecId} (${name}) to TYPES in write-schema-metadata.mts`);
  }

  return {
    kind: "scalar",
    nativeType: known.nativeType && [
      known.nativeType,
      typeParams?.length ? [String(typeParams.length)] : [],
    ],
    type: known.type,
  };
}

const models = Object.entries(contract.domain.namespaces.public.models).map(([name, model]) => {
  const table = contract.storage.namespaces.public.entries.table[model.storage.table];

  const primaryKey = (table?.primaryKey.columns ?? []).flatMap((key) =>
    Object.entries(model.storage.fields).flatMap(([field, { column }]) =>
      column === key ? [field] : [],
    ),
  );

  return {
    fields: [
      ...Object.entries(model.fields).map(([field, details]) => ({
        isId: primaryKey.length === 1 && primaryKey[0] === field,
        isList: Boolean(details.many),
        isRequired: Boolean(details.many) || !details.nullable,
        name: field,
        ...describeType(details, `${name}.${field}`),
      })),
      ...Object.entries(model.relations).map(([field, { cardinality, nullable, to }]) => ({
        isId: false,
        isList: cardinality.endsWith(":N"),
        isRequired: cardinality.endsWith(":N") || !nullable,
        kind: "object",
        name: field,
        nativeType: null,
        type: to.model,
      })),
    ],
    name,
    primaryKey: primaryKey.length > 1 ? primaryKey : [],
  };
});

mkdirSync(join(generated, "metadata"), { recursive: true });

writeFileSync(
  join(generated, "metadata/schema.json"),
  `${JSON.stringify({ enums: enums.map(({ members, name }) => ({ name, values: members.map((member) => member.name) })), models }, null, 2)}\n`,
);
