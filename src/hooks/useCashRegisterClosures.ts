import { useState, useEffect } from "react";
import type {
  CashRegisterClosure,
  CashRegisterClosureFormData,
  PendingClosureSummary,
} from "@/types";

// Sueltas (sin estado) para que el TPV pueda cerrar caja sin descargar la lista de cierres.
export async function getPendingClosureSummary(): Promise<PendingClosureSummary> {
  const response = await fetch("/api/cash-register-closures/pending");
  if (!response.ok) throw new Error("Error al obtener el resumen de cierre pendiente");
  return response.json();
}

export async function postClosure(data: CashRegisterClosureFormData) {
  const response = await fetch("/api/cash-register-closures", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || "Error al cerrar la caja");
  }
}

export function useCashRegisterClosures() {
  const [closures, setClosures] = useState<CashRegisterClosure[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchClosures = async () => {
    try {
      const response = await fetch("/api/cash-register-closures");
      if (!response.ok) throw new Error("Error al cargar los cierres de caja");
      const data = await response.json();
      setClosures(data);
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Error desconocido"));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al montar; la regla no distingue el setState posterior al await
    fetchClosures();
  }, []);

  const createClosure = async (data: CashRegisterClosureFormData) => {
    try {
      await postClosure(data);
      await fetchClosures();
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Error desconocido"));
      throw err;
    }
  };

  const cancelClosure = async (id: number) => {
    try {
      const response = await fetch(`/api/cash-register-closures/${id}/cancel`, {
        method: "POST",
      });

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || "Error al anular el cierre de caja");
      }
      await fetchClosures();
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Error desconocido"));
      throw err;
    }
  };

  return {
    closures,
    isLoading,
    error,
    fetchClosures,
    // Estable entre renders: CloseCashRegisterDialog y la página lo usan como dependencia de efectos.
    getPendingSummary: getPendingClosureSummary,
    createClosure,
    cancelClosure,
  };
}
