export type ValidationType = 'area' | 'expiring' | 'expired' | 'low_stock';
export type ValidationStatus = 'in_progress' | 'completed' | 'cancelled';
// 'added': lote registrado durante la propia validación (producto encontrado
// físicamente que no estaba en el snapshot); nace verificado y no requiere
// ajuste posterior.
// 'moved': el producto ya no está en el área validada porque se movió a otra;
// el lote se reubica de inmediato y el ítem no requiere ajuste posterior.
export type ValidationItemStatus = 'pending' | 'confirmed' | 'inconsistent' | 'not_found' | 'added' | 'moved';

export const DISCREPANCY_REASONS = ['vencido', 'dañado', 'merma', 'error_conteo', 'otro'] as const;
export type DiscrepancyReason = typeof DISCREPANCY_REASONS[number];

export const DISCREPANCY_REASON_LABELS: Record<DiscrepancyReason, string> = {
  vencido: 'Vencido',
  dañado: 'Dañado',
  merma: 'Merma',
  error_conteo: 'Error de conteo',
  otro: 'Otro',
};

export interface InventoryValidation {
  validation_id: number;
  type: ValidationType;
  area_id?: number | null;
  status: ValidationStatus;
  notes?: string | null;
  started_by?: number | null;
  started_at: string;
  completed_at?: string | null;
  inventory_adjusted_at?: string | null;
  inventory_adjusted_by?: number | null;
  area_name?: string; // For joined queries
}

export interface InventoryValidationItem {
  validation_item_id: number;
  validation_id: number;
  inventory_id: number | null;
  expected_quantity: number;
  actual_quantity: number | null;
  // Fecha de vencimiento real observada al verificar (opcional; NULL = no se
  // corrigió). El "esperado" es el `expiry_date` de abajo, leído en vivo.
  actual_expiry_date?: string | null;
  status: ValidationItemStatus;
  discrepancy_reason?: DiscrepancyReason | null;
  notes?: string | null;
  verified_by?: number | null;
  verified_at?: string | null;
  // For joined queries (product/lot details at the time of validation)
  product_name?: string;
  batch_number?: string | null;
  expiry_date?: string | null;
  // Umbrales propios del lote/producto; null = usar el global de configuración
  expiry_alert_days?: number | null;
  product_expiry_alert_days?: number | null;
  product_low_stock_threshold?: number | null;
}

export interface InventoryValidationWithItems extends InventoryValidation {
  items: InventoryValidationItem[];
}

// Entrada de POST /api/inventory-validations/[id]/items — agregar un producto
// encontrado físicamente durante una validación de área en progreso.
// 'link':   vincula un lote existente (si está en otra área, se reubica).
// 'create': crea el lote en el área validada con la cantidad contada.
export type AddValidationItemInput =
  | { mode: 'link'; inventory_id: number; notes?: string }
  | {
      mode: 'create';
      product_id: number;
      batch_number?: string | null;
      expiry_date?: string | null;
      quantity_available: number;
      purchase_price?: number;
      sale_price?: number;
      notes?: string;
    };

// Entrada de POST /api/inventory-validations/[id]/items/[itemId]/remove —
// el producto ya no está en el área/ubicación que se está validando.
// 'moved': se movió a otra área — el lote se reubica de inmediato.
// 'gone':  ya no existe en el inventario — el ítem queda 'not_found' y el
//          lote se lleva a 0 en el paso de ajustes.
export type RemoveValidationItemInput =
  | { outcome: 'moved'; destination_area_id: number; notes?: string }
  | { outcome: 'gone'; discrepancy_reason?: DiscrepancyReason | null; notes?: string };

export interface ValidationAdjustmentApplied {
  inventory_id: number;
  quantity?: { from: number; to: number };
  expiry_date?: { from: string | null; to: string };
}

export interface ValidationAdjustmentResult {
  validation: InventoryValidation;
  applied: ValidationAdjustmentApplied[];
  skipped: { validation_item_id: number; inventory_id: number | null; reason: string }[];
}

// Estado de cobertura por área (GET /api/inventory-validations/coverage). El
// ciclo es mensual: cada área debe validarse dentro del mes en curso, antes del
// día límite (validation_due_day).
// validated: ya tiene una validación conciliada dentro del mes en curso.
// due_soon:  pendiente del mes, pero aún dentro del plazo.
// overdue:   pendiente y el plazo del mes ya venció.
// never:     nunca tuvo una validación conciliada.
// no_stock:  sin lotes con stock — no requiere conteo, excluida del %.
export type AreaCoverageStatus = 'validated' | 'due_soon' | 'overdue' | 'never' | 'no_stock';

export interface AreaCoverage {
  area_id: number;
  name: string;
  parent_area_id: number | null;
  active_lots: number;
  last_validation_id: number | null;
  last_validated_at: string | null;
  validated_by_name: string | null;
  days_since_validated: number | null;
  // La última validación conciliada cae dentro del mes en curso.
  validated_this_period: boolean;
  // Hay una validación completada posterior a la última conciliada cuyos
  // ajustes al inventario aún no se aplicaron.
  has_pending_adjustments: boolean;
  status: AreaCoverageStatus;
}

export interface ValidationCoverage {
  // Día del mes hasta el que hay plazo para validar.
  validation_due_day: number;
  // Mes en curso, etiqueta legible ("agosto 2026").
  period_label: string;
  // Días que faltan para el día límite: 0 = hoy, negativo = plazo vencido.
  days_until_due: number;
  total_areas: number;
  validated_areas: number;
  coverage_percent: number;
  fully_validated: boolean;
  areas: AreaCoverage[];
}
