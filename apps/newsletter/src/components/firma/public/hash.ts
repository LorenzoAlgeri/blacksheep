/**
 * Short, stable, non-reversible-enough key for "once" storage (FNV-1a). Tokens
 * never go into storage keys as they are: the subscriber token unsubscribes.
 */
export function shortHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}
