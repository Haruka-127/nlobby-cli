import type { NLobbyAnnouncement } from "../types.js";

export const newsSortOrders = [
  "newest",
  "oldest",
  "title-asc",
  "title-desc",
] as const;

interface NewsFilters {
  limit: number;
  sort?: string;
  category?: string;
  categoryMatch?: "exact" | "partial";
  unread?: boolean;
}

export function selectNews(
  news: readonly NLobbyAnnouncement[],
  { limit, sort, category, categoryMatch = "exact", unread }: NewsFilters,
): NLobbyAnnouncement[] {
  const query = category?.toLowerCase();
  const items = news.filter((item) => {
    if (unread && !item.isUnread) return false;
    if (!query) return true;
    if (categoryMatch === "exact") return item.category === category;
    return (
      item.category.toLowerCase().includes(query) ||
      item.menuName?.toLowerCase().includes(query)
    );
  });

  items.sort((a, b) => {
    switch (sort) {
      case "title-asc":
        return (a.title || "").localeCompare(b.title || "");
      case "title-desc":
        return (b.title || "").localeCompare(a.title || "");
      default: {
        const delta =
          new Date(a.publishedAt || 0).getTime() -
          new Date(b.publishedAt || 0).getTime();
        return sort === "oldest" ? delta : -delta;
      }
    }
  });
  return items.slice(0, limit);
}

export async function markArticlesAsRead(
  ids: string[],
  mark: (id: string) => Promise<unknown>,
) {
  const success: string[] = [];
  const errors: Array<{ id: string; error: string }> = [];
  for (const id of ids) {
    try {
      await mark(id);
      success.push(id);
    } catch (error) {
      errors.push({
        id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { success, errors };
}
