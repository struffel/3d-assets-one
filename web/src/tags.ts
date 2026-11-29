export function normalizeTags(values: string[]): string[] {
  return [...new Set(values.flatMap((v) => v.toLowerCase().split(/[^\p{L}\p{N}]+/u)).filter(Boolean))];
}