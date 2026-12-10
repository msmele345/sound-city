/** Groups records under each requested run id; a run with no records maps to []. */
export function groupByRun<T extends { runId: string }>(
  runIds: readonly string[],
  records: readonly T[],
): Record<string, T[]> {
  const grouped = Object.fromEntries(
    runIds.map((runId) => [runId, [] as T[]]),
  );
  for (const record of records) {
    grouped[record.runId]?.push(record);
  }
  return grouped;
}
