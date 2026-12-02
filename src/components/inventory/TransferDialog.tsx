import { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  MenuItem,
  Grid,
  Typography,
  useMediaQuery,
} from "@mui/material";
import type { Theme } from "@mui/material/styles";
import { Inventory, InventoryArea, TransferReason, TRANSFER_REASONS, TRANSFER_REASON_LABELS } from "@/types";
import { buildAreaOptions } from "@/utils/areaTree";

interface TransferDialogProps {
  open: boolean;
  item: Inventory | null;
  areas: InventoryArea[];
  onClose: () => void;
  onSubmit: (data: { destination_area_id: number; quantity: number; reason: TransferReason; notes?: string }) => void;
}

export function TransferDialog({ open, item, areas, onClose, onSubmit }: TransferDialogProps) {
  const fullScreen = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"));
  const [destinationAreaId, setDestinationAreaId] = useState<number | "">("");
  const [quantity, setQuantity] = useState<number>(0);
  const [reason, setReason] = useState<TransferReason | "">("");
  const [notes, setNotes] = useState("");

  const [prev, setPrev] = useState({ open, item });
  if (prev.open !== open || prev.item !== item) {
    setPrev({ open, item });
    if (open) {
      setDestinationAreaId("");
      setQuantity(0);
      setReason("");
      setNotes("");
    }
  }

  if (!item) return null;

  const areaOptions = buildAreaOptions(areas, item.area_id ?? undefined);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!destinationAreaId || quantity <= 0 || quantity > item.quantity_available || !reason) return;
    onSubmit({ destination_area_id: Number(destinationAreaId), quantity, reason, notes: notes || undefined });
  };

  return (
    <Dialog fullScreen={fullScreen} open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <form onSubmit={handleSubmit}>
        <DialogTitle>Transferir lote</DialogTitle>
        <DialogContent>
          <Typography variant="body2" gutterBottom sx={{ mb: 2 }}>
            <strong>Cantidad disponible:</strong> {item.quantity_available}
          </Typography>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <TextField
                select
                autoFocus
                label="Área Destino"
                fullWidth
                value={destinationAreaId}
                onChange={(e) => setDestinationAreaId(e.target.value ? Number(e.target.value) : "")}
                required
              >
                {areaOptions.map(({ area, depth, label }) => (
                  <MenuItem key={area.area_id} value={area.area_id} sx={{ pl: 2 + depth * 2 }}>
                    {label}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Cantidad a Transferir"
                type="number"
                fullWidth
                value={quantity}
                onChange={(e) => setQuantity(parseInt(e.target.value) || 0)}
                inputProps={{ min: 1, max: item.quantity_available }}
                required
                error={quantity > item.quantity_available}
                helperText={quantity > item.quantity_available ? "Supera la cantidad disponible" : ""}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                select
                label="Motivo"
                fullWidth
                value={reason}
                onChange={(e) => setReason(e.target.value as TransferReason)}
                required
              >
                {TRANSFER_REASONS.map((r) => (
                  <MenuItem key={r} value={r}>
                    {TRANSFER_REASON_LABELS[r]}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Notas"
                fullWidth
                multiline
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={!destinationAreaId || quantity <= 0 || quantity > item.quantity_available || !reason}>
            Transferir
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
