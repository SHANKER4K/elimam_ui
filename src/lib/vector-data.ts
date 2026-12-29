// Filter suggestions were tied to the old seeded 260-book corpus. The curated
// Shamela4 corpus has 2,438 books and many categories; free-text filters let
// the reader type any approved value returned by the backend.
import type { Collection } from "@/lib/vector-search-config";

export type { Collection } from "@/lib/vector-search-config";
export {
  COLLECTIONS,
  FILTER_SCHEMA,
  DISPLAY_FIELDS,
  buildFiltersPayload,
} from "@/lib/vector-search-config";

export function getSuggestions(_collection: Collection, _key: string): string[] {
  return [];
}
