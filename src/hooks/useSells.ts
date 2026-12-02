import type { SellFormData } from "@/types";

export function useSells() {
  const createSell = async (data: SellFormData) => {
    const response = await fetch("/api/sells", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw Object.assign(new Error(body?.error || "Error al crear la venta"), {
        fefoConflict: body?.fefo_conflict === true,
      });
    }
  };

  const updateSell = async (id: number, data: SellFormData) => {
    const response = await fetch(`/api/sells/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(body?.error || "Error al actualizar la venta");
    }
  };

  const deleteSell = async (id: number) => {
    const response = await fetch(`/api/sells/${id}`, {
      method: "DELETE",
    });

    if (!response.ok) throw new Error("Error al eliminar la venta");
  };

  return {
    createSell,
    updateSell,
    deleteSell,
  };
}
