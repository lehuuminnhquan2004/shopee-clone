import { api } from '../lib/api'
import type { ProductCardData, ProductDetailData, SearchProductsResponse } from '../types/product'

export async function getProducts(): Promise<ProductCardData[]> {
  const { data } = await api.get<ProductCardData[]>('/api/products')
  return data
}

export async function getCategoryProducts(categoryId: string): Promise<ProductCardData[]> {
  const { data } = await api.get<ProductCardData[]>(`/api/products/${categoryId}/products`)
  return data
}

export async function getProductById(productId: string): Promise<ProductDetailData> {
  const { data } = await api.get<ProductDetailData>(`/api/products/${productId}`)
  return data
}

export async function searchProducts(query: string, page: number, signal?: AbortSignal): Promise<SearchProductsResponse> {
  const { data } = await api.get<SearchProductsResponse>("/api/products/search",
    {
      params: { q: query, page },
      signal,
    },
  );

  return data;
}
