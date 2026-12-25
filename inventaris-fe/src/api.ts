
import type { Category, Product, ProductInput } from "./types";

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

export interface AiChatResponse {
  answer: string;
}

export interface AiAnalyticsResponse {
  analysis: string;
  generatedAt: string;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: options?.body
      ? { "Content-Type": "application/json", ...options.headers }
      : options?.headers,
  });

  if (!res.ok) {
    let message = `Error ${res.status}`;
    try {
      const body = await res.json();
      const m = body.message?.message ?? body.message;
      message = Array.isArray(m) ? m.join(", ") : String(m);
    } catch {
      // respons error bukan JSON, pakai pesan bawaan
    }
    throw new Error(message);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

interface ProductFilter {
  search?: string;
  categoryId?: string;
  lowStock?: boolean;
}

export const api = {
  getCategories: () => request<Category[]>("/categories"),

  createCategory: (name: string) =>
    request<Category>("/categories", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),

  deleteCategory: (id: string) =>
    request<void>(`/categories/${id}`, { method: "DELETE" }),

  getProducts: (f: ProductFilter) => {
    const params = new URLSearchParams();
    if (f.search) params.set("search", f.search);
    if (f.categoryId) params.set("categoryId", f.categoryId);
    if (f.lowStock) params.set("lowStock", "true");
    const qs = params.toString();
    return request<Product[]>(`/products${qs ? `?${qs}` : ""}`);
  },

  createProduct: (data: ProductInput) =>
    request<Product>("/products", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateProduct: (id: string, data: ProductInput) =>
    request<Product>(`/products/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteProduct: (id: string) =>
    request<void>(`/products/${id}`, { method: "DELETE" }),

  askAi: (message: string) =>
    request<AiChatResponse>("/ai/chat", {
      method: "POST",
      body: JSON.stringify({ message }),
    }),

  getAiAnalytics: () =>
    request<AiAnalyticsResponse>("/ai/analytics"),
};