// ensure metadata matches schema
import type { MetadataFieldSchema } from "../db/types.ts";

export function validateMetadataAgainstSchema(
  schema: MetadataFieldSchema[],
  metadata: Record<string, unknown>,
): string[] {
  const errors: string[] = [];
  for (const field of schema) {
    const value = metadata[field.key];
    if (value === undefined || value === null) {
      if (field.required) errors.push(`missing required field "${field.key}"`);
      continue;
    }
    const actualType = typeof value;
    if (field.type === "string" && actualType !== "string") {
      errors.push(`field "${field.key}" must be a string`);
    } else if (field.type === "number" && actualType !== "number") {
      errors.push(`field "${field.key}" must be a number`);
    } else if (field.type === "boolean" && actualType !== "boolean") {
      errors.push(`field "${field.key}" must be a boolean`);
    }
  }
  return errors;
}
