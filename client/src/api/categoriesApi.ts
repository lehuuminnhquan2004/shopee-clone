import { api } from '../lib/api'
import type {
    CategoryCardData,
    CategoryChild,
    CategoryChildOption,
} from "../types/category";

export async function getCategories(signal?: AbortSignal): Promise<CategoryCardData[]> {
  const { data } = await api.get<CategoryCardData[]>('/api/categories',{
    signal,
  })
  return data
}

export async function getCategoryById(categoryId: string): Promise<CategoryChild> {
  const { data } = await api.get<CategoryChild>(`/api/categories/${categoryId}`)
  return data
}

export async function getCategoryChildren(categoryId: string,signal?: AbortSignal): Promise<CategoryChildOption[]> {
  const { data } = await api.get<CategoryChildOption[]>(`/api/categories/${categoryId}/children`,{
    signal,
  })
  return data
}
