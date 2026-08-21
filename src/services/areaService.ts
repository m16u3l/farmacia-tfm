import { apiRequest } from './api';
import { AreaLayoutItem, AreaLayoutSaveResult, Inventory, InventoryArea, InventoryAreaFormData } from '@/types';

export const areaService = {
  async getAll(): Promise<InventoryArea[]> {
    return apiRequest<InventoryArea[]>('/api/inventory-areas');
  },

  async getById(id: number): Promise<InventoryArea> {
    return apiRequest<InventoryArea>(`/api/inventory-areas/${id}`);
  },

  async create(data: InventoryAreaFormData): Promise<InventoryArea> {
    return apiRequest<InventoryArea>('/api/inventory-areas', {
      method: 'POST',
      body: data
    });
  },

  async update(id: number, data: InventoryAreaFormData): Promise<InventoryArea> {
    return apiRequest<InventoryArea>(`/api/inventory-areas/${id}`, {
      method: 'PUT',
      body: data
    });
  },

  /** Lotes con existencias del área y de sus sub-áreas. */
  async getLots(id: number): Promise<Inventory[]> {
    return apiRequest<Inventory[]>(`/api/inventory-areas/${id}/lots`);
  },

  async delete(id: number): Promise<void> {
    await apiRequest<void>(`/api/inventory-areas/${id}`, {
      method: 'DELETE'
    });
  },

  /** Guarda en una sola transacción la geometría (y el padre) de varias áreas. */
  async saveLayout(items: AreaLayoutItem[]): Promise<AreaLayoutSaveResult> {
    return apiRequest<AreaLayoutSaveResult>('/api/inventory-areas/layout', {
      method: 'PUT',
      body: { items }
    });
  }
};
