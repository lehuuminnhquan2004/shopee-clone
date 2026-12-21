import { api } from '../lib/api'
import type { ProductCardData, ProductDetailData, ProductSearchSort, SearchProductsResponse } from '../types/product'

export async function getProducts(): Promise<ProductCardData[]> {
  const { data } = await api.get<ProductCardData[]>('/api/products')
  return data
}

export type ProductPriceRange = {
  minPrice?: string;
  maxPrice?: string;
  minRating?: string;
};

export async function getCategoryProducts(
  categoryId: string,
  priceRange: ProductPriceRange = {},
  signal?: AbortSignal,
): Promise<ProductCardData[]> {
  const { data } = await api.get<ProductCardData[]>(`/api/products/${encodeURIComponent(categoryId)}/products`, {
    params: priceRange,
    signal,
  });
  return data
}

export async function getProductById(productId: string): Promise<ProductDetailData> {
  const { data } = await api.get<ProductDetailData>(`/api/products/${productId}`)
  return data
}

export type SearchProductFilters = ProductPriceRange & {
  categoryId?: string;
};

export async function searchProducts(
  query: string,
  page: number,
  sort: ProductSearchSort,
  filters: SearchProductFilters,
  signal?: AbortSignal,
): Promise<SearchProductsResponse> {
  const { data } = await api.get<SearchProductsResponse>("/api/products/search",
    {
      params: { q: query, page, sort, ...filters },
      signal
    },
  );

  return data;
}
