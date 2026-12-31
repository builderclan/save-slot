/**
 * Merges incoming items into existing items using Map overwrite semantics:
 * existing items with matching IDs are replaced in place, and new IDs are appended.
 */
export function mergeById<T extends { id: string }>(
  existing: T[],
  incoming: T[],
): T[] {
  const byId = new Map<string, T>();
  for (const item of existing) {
    byId.set(item.id, item);
  }
  for (const item of incoming) {
    byId.set(item.id, item);
  }
  return Array.from(byId.values());
}

/**
 * Replaces an existing item with the same ID, or appends it when absent.
 */
export function upsertById<T extends { id: string }>(items: T[], item: T): T[] {
  return items.some((existing) => existing.id === item.id)
    ? items.map((existing) => (existing.id === item.id ? item : existing))
    : [...items, item];
}
