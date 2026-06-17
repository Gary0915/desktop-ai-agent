import type { TavilySearchResponse } from "./tavilySearchProvider";

export interface SearchProvider {
  search(query: string): Promise<TavilySearchResponse>;
}
