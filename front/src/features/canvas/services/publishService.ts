import { apiFetch } from "../../../api/client";

export type Visibility = "PUBLIC" | "FOLLOWERS_ONLY" | "PRIVATE";

export interface CategoryOption {
  categoryId: number;
  name: string;
}

export async function getMyCategories(): Promise<CategoryOption[]> {
  const data = await apiFetch("/api/users/me/categories");

  if (!Array.isArray(data)) return [];

  return data.map((raw) => ({
    categoryId: raw.categoryId ?? raw.id,
    name: raw.name ?? "",
  }));
}
