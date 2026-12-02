import { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Stack,
  Typography,
  Alert,
  useMediaQuery,
} from "@mui/material";
import type { Theme } from "@mui/material/styles";
import { Inventory } from "@/types";

interface AlertThresholdsDialogProps {
  open: boolean;
  item: Inventory | null;
  /** Umbrales globales de Configuración, para mostrar a qué valor se cae si el campo queda vacío. */
  thresholds: { low_stock_threshold: number; expiry_alert_days: number };
  onClose: () => void;
  onSubmit: (data: {
    low_stock_threshold: number | null;
    expiry_alert_days: number | null;
  }) => void;
}

// Un campo vacío significa "usar el global", así que el estado se guarda como
// string y solo se convierte a número al enviar (igual que en ProductForm).
const toField = (value: number | null | undefined) => (value == null ? "" : String(value));
const toValue = (field: string) => (field.trim() === "" ? null : Number(field));

export function AlertThresholdsDialog({
  open,
  item,
  thresholds,
  onClose,
  onSubmit,
}: AlertThresholdsDialogProps) {
  const fullScreen = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"));
  const [lowStock, setLowStock] = useState("");
  const [expiryDays, setExpiryDays] = useState("");

  // undefined: fuerza a sembrar también en el primer render.
  const [prev, setPrev] = useState<{ open: boolean; item: typeof item } | undefined>(undefined);
  if (prev?.open !== open || prev?.item !== item) {
    setPrev({ open, item });
    if (open && item) {
      setLowStock(toField(item.product_low_stock_threshold));
      setExpiryDays(toField(item.product_expiry_alert_days));
    }
  }

  if (!item) return null;

  const isInvalid = (field: string) => {
    const value = toValue(field);
    return value !== null && (!Number.isInteger(value) || value < 0);
  };
  const hasErrors = isInvalid(lowStock) || isInvalid(expiryDays);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (hasErrors) return;
    onSubmit({
      low_stock_threshold: toValue(lowStock),
      expiry_alert_days: toValue(expiryDays),
    });
  };

  return (
    <Dialog fullScreen={fullScreen} open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <form onSubmit={handleSubmit}>
        <DialogTitle>Alertas de {item.product_name || `producto #${item.product_id}`}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Estos umbrales aplican a todos los lotes de este producto.
            </Typography>

            <TextField
              label="Bajo stock si quedan"
              fullWidth
              type="number"
              inputProps={{ min: 0 }}
              placeholder="Usar valor global"
              error={isInvalid(lowStock)}
              helperText={`Unidades o menos. Vacío = usar el global (${thresholds.low_stock_threshold}).`}
              value={lowStock}
              onChange={(e) => setLowStock(e.target.value)}
            />

            <TextField
              label="Avisar del vencimiento con"
              fullWidth
              type="number"
              inputProps={{ min: 0 }}
              placeholder="Usar valor global"
              error={isInvalid(expiryDays)}
              helperText={`Días de antelación. Vacío = usar el global (${thresholds.expiry_alert_days}).`}
              value={expiryDays}
              onChange={(e) => setExpiryDays(e.target.value)}
            />

            {item.expiry_alert_days != null && (
              <Alert severity="info" icon={false}>
                El lote {item.batch_number || "sin lote"} tiene sus propios{" "}
                {item.expiry_alert_days} día(s) de aviso y seguirá usándolos; edítalo desde el
                formulario del lote si quieres que herede el del producto.
              </Alert>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={hasErrors}>
            Guardar
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
