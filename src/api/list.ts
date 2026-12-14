// tRPC can wrap lists in result, data, or a feature-specific field.
export function readList<T>(value: unknown, field: string): T[] {
  for (let depth = 0; depth < 4; depth++) {
    if (Array.isArray(value)) return value;
    if (!value || typeof value !== "object") break;
    const record = value as Record<string, unknown>;
    if (record.success === false || record.error) break;
    value = record[field] ?? record.data ?? record.result;
  }
  throw new Error(`Unable to retrieve ${field}. Unexpected list response.`);
}
