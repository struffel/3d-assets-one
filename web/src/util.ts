export namespace Util {

    /**
     * Reverses the keys and values of the given map.
     * @param map The map to reverse.
     * @returns A new map with keys and values swapped.
     */
    export function reverseMap<K, V>(map: Map<K, V>): Map<V, K> {
        return new Map(Array.from(map, ([key, value]) => [value, key]));
    }

    export function normalizeTags(values: string[]): string[] {
        return [...new Set(values.flatMap((v) => v.toLowerCase().split(/[^\p{L}\p{N}]+/u)).filter(Boolean))];
    }
    
    export function literalUnion<const T extends readonly string[]>(values: T) {
        const set: ReadonlySet<string> = new Set(values);
        return {
            values,
            is: (v: unknown): v is T[number] => typeof v === "string" && set.has(v),
        };
    }

}