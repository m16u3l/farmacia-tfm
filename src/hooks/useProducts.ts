import { Product } from "@/types/products";

interface UseProductsReturn {
  createProduct: (productData: Omit<Product, "product_id">) => Promise<Product>;
  updateProduct: (id: number, productData: Partial<Product>) => Promise<Product>;
  updateProductAlerts: (
    id: number,
    thresholds: { low_stock_threshold: number | null; expiry_alert_days: number | null }
  ) => Promise<Product>;
  deleteProduct: (id: number) => Promise<void>;
}

export function useProducts(): UseProductsReturn {
  const createProduct = async (productData: Omit<Product, "product_id">): Promise<Product> => {
    const response = await fetch("/api/products", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(productData),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || error.message || "Error al crear el producto");
    }

    return response.json();
  };

  const updateProduct = async (id: number, productData: Partial<Product>): Promise<Product> => {
    const response = await fetch(`/api/products/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(productData),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || error.message || "Error al actualizar el producto");
    }

    return response.json();
  };

  // PATCH y no PUT: el PUT reemplaza todas las columnas del producto, así que
  // mandarle solo los umbrales borraría el resto (ver /api/products/[id]).
  const updateProductAlerts = async (
    id: number,
    thresholds: { low_stock_threshold: number | null; expiry_alert_days: number | null }
  ): Promise<Product> => {
    const response = await fetch(`/api/products/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(thresholds),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || error.message || "Error al actualizar las alertas del producto");
    }

    return response.json();
  };

  const deleteProduct = async (id: number): Promise<void> => {
    const response = await fetch(`/api/products/${id}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || error.message || "Error al eliminar el producto");
    }
  };

  return {
    createProduct,
    updateProduct,
    updateProductAlerts,
    deleteProduct,
  };
}
