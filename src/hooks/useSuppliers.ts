import { Supplier, SupplierFormData } from '@/types';
import { apiRequest } from '@/services/api';

export function useSuppliers() {
  const createSupplier = async (data: SupplierFormData) => {
    try {
      return await apiRequest<Supplier>('/api/suppliers', {
        method: 'POST',
        body: data,
      });
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Error al crear proveedor');
    }
  };

  const updateSupplier = async (id: number, data: Partial<SupplierFormData>) => {
    try {
      return await apiRequest<Supplier>(`/api/suppliers/${id}`, {
        method: 'PUT',
        body: data,
      });
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Error al actualizar proveedor');
    }
  };

  const deleteSupplier = async (id: number) => {
    try {
      await apiRequest<void>(`/api/suppliers/${id}`, {
        method: 'DELETE',
      });
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Error al eliminar proveedor');
    }
  };

  return {
    createSupplier,
    updateSupplier,
    deleteSupplier,
  };
}
