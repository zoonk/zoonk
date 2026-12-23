import { FIXABLE_MODELS } from "../content-fixes/handlers/registry";
import { staffCredentialPolicy } from "./policy";
import { getEnumValues, readableFields, readableModels } from "./registry";

function describeFixes(modelName: string) {
  const fixable = FIXABLE_MODELS.get(modelName);
  return fixable ? { fixable } : {};
}

export function describeModels() {
  return readableModels.map((model) => ({
    ...describeFixes(model.name),
    fields: readableFields(model).map((field) => ({
      isList: field.isList,
      isOptional: !field.isRequired,
      name: field.name,
      type: field.type,
      ...(field.kind === "enum" ? { values: getEnumValues(field.type) } : {}),
    })),
    name: model.name,
    relations: model.fields
      .filter(
        (field) =>
          field.kind === "object" && !staffCredentialPolicy.excludedModels.includes(field.type),
      )
      .map((field) => field.name),
  }));
}
