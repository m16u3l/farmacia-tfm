"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  useMediaQuery,
} from "@mui/material";
import type { Theme } from "@mui/material/styles";
import { Inventory, InventoryArea } from "@/types";
import { areaService } from "@/services/areaService";
import { useConfiguracion } from "@/hooks/useConfiguracion";
import { formatDate } from "@/utils/dateUtils";
import {
  isAboutToExpire,
  isExpired,
  isLowStock,
  resolveExpiryAlertDays,
  resolveLowStockThreshold,
} from "@/utils/stockAlerts";
import { GridEmptyState } from "@/components/common/GridEmptyState";

/** A partir de aquí la lista deja de leerse de un vistazo y conviene buscar. */
const SEARCH_THRESHOLD = 15;

interface AreaLotsDialogProps {
  area: InventoryArea | null;
  /** Lotes con existencias en el área misma, según el coverage del mapa. */
  directLots: number;
  /** Lotes con existencias contando también las sub-áreas. */
  subtreeLots: number;
  onClose: () => void;
}

/** Qué producto hay realmente en un área, al hacer clic en su contador de lotes. */
export function AreaLotsDialog({ area, directLots, subtreeLots, onClose }: AreaLotsDialogProps) {
  const fullScreen = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"));
  const router = useRouter();
  const { thresholds } = useConfiguracion();

  const [lots, setLots] = useState<Inventory[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [includeSubareas, setIncludeSubareas] = useState(false);
  const [search, setSearch] = useState("");

  const areaId = area?.area_id ?? null;
  const hasSubareas = subtreeLots > directLots;

  const load = useCallback(async () => {
    if (areaId === null) return;
    setLoading(true);
    setError(null);
    try {
      setLots(await areaService.getLots(areaId));
    } catch (err) {
      setError((err as Error).message);
      setLots([]);
    } finally {
      setLoading(false);
    }
  }, [areaId]);

  // El padre monta un diálogo por área (key), así que el estado inicial ya es
  // el correcto: se parte siempre del área misma y sin búsqueda previa.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al montar; el mismo load sirve para reintentar
    load();
  }, [load]);

  const visible = useMemo(() => {
    const scoped = includeSubareas ? lots : lots.filter((lot) => lot.area_id === areaId);
    const term = search.trim().toLowerCase();
    if (!term) return scoped;
    return scoped.filter(
      (lot) =>
        lot.product_name?.toLowerCase().includes(term) ||
        lot.batch_number?.toLowerCase().includes(term)
    );
  }, [lots, includeSubareas, areaId, search]);

  const renderAlerts = (lot: Inventory) => {
    const expiryDays = resolveExpiryAlertDays(
      lot.expiry_alert_days,
      lot.product_expiry_alert_days,
      thresholds.expiry_alert_days
    );
    const lowThreshold = resolveLowStockThreshold(
      lot.product_low_stock_threshold,
      thresholds.low_stock_threshold
    );
    return (
      <>
        {isExpired(lot.expiry_date) && <Chip label="Vencido" color="error" size="small" />}
        {isAboutToExpire(lot.expiry_date, expiryDays) && (
          <Chip label="Por vencer" color="warning" size="small" />
        )}
        {isLowStock(lot.quantity_available, lowThreshold) && (
          <Chip label="Bajo stock" color="warning" size="small" variant="outlined" />
        )}
      </>
    );
  };

  const renderContent = () => {
    if (loading) {
      return (
        <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
          <CircularProgress />
        </Box>
      );
    }

    if (error) {
      return (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={load}>
              Reintentar
            </Button>
          }
        >
          {error}
        </Alert>
      );
    }

    if (visible.length === 0) {
      return (
        <Box sx={{ py: 3 }}>
          <GridEmptyState
            message={
              search.trim()
                ? "Ningún lote coincide con la búsqueda."
                : includeSubareas || !hasSubareas
                  ? "Esta área no tiene lotes con existencias."
                  : "No hay lotes directamente en esta área, pero sí en sus sub-áreas."
            }
          />
        </Box>
      );
    }

    if (fullScreen) {
      return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
          {visible.map((lot) => (
            <Box
              key={lot.inventory_id}
              sx={{
                p: 1,
                borderRadius: 1,
                border: "1px solid",
                borderColor: "divider",
                bgcolor: "background.paper",
              }}
            >
              <Typography sx={{ fontWeight: 600 }}>{lot.product_name}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                Lote: {lot.batch_number || "N/A"}
                {includeSubareas && ` · ${lot.area_full_path || lot.area_name}`}
              </Typography>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mt: 0.5 }}>
                <Typography variant="caption">
                  {lot.expiry_date ? formatDate(lot.expiry_date) : "Sin vencimiento"}
                </Typography>
                <Typography variant="caption" sx={{ fontWeight: 600 }}>
                  Cant: {lot.quantity_available}
                </Typography>
              </Box>
              <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", mt: 0.5 }}>{renderAlerts(lot)}</Box>
            </Box>
          ))}
        </Box>
      );
    }

    return (
      <TableContainer>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: "bold" }}>Producto</TableCell>
              <TableCell sx={{ fontWeight: "bold" }}>Lote</TableCell>
              <TableCell sx={{ fontWeight: "bold" }} align="right">Cantidad</TableCell>
              <TableCell sx={{ fontWeight: "bold" }}>Vencimiento</TableCell>
              {includeSubareas && <TableCell sx={{ fontWeight: "bold" }}>Ubicación</TableCell>}
              <TableCell sx={{ fontWeight: "bold" }}>Estado</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {visible.map((lot) => (
              <TableRow key={lot.inventory_id} hover>
                <TableCell>{lot.product_name}</TableCell>
                <TableCell>{lot.batch_number || "N/A"}</TableCell>
                <TableCell align="right">{lot.quantity_available}</TableCell>
                <TableCell>{lot.expiry_date ? formatDate(lot.expiry_date) : "—"}</TableCell>
                {includeSubareas && <TableCell>{lot.area_full_path || lot.area_name}</TableCell>}
                <TableCell>
                  <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>{renderAlerts(lot)}</Box>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    );
  };

  if (!area) return null;

  return (
    <Dialog open fullScreen={fullScreen} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Lotes en «{area.name}»</DialogTitle>
      <DialogContent>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 2,
            flexWrap: "wrap",
            mb: 1,
          }}
        >
          {hasSubareas ? (
            <FormControlLabel
              control={
                <Checkbox
                  checked={includeSubareas}
                  onChange={(event) => setIncludeSubareas(event.target.checked)}
                />
              }
              label={`Incluir sub-áreas (${subtreeLots} lotes en total)`}
            />
          ) : (
            <Box />
          )}
          <Typography variant="body2" color="text.secondary">
            {visible.length} lote{visible.length === 1 ? "" : "s"} con existencias
          </Typography>
        </Box>

        {lots.length > SEARCH_THRESHOLD && (
          <TextField
            fullWidth
            size="small"
            label="Buscar producto o lote"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            sx={{ mb: 1.5 }}
          />
        )}

        {renderContent()}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
        <Button variant="contained" onClick={() => router.push(`/inventory?area=${areaId}`)}>
          Ver en inventario
        </Button>
      </DialogActions>
    </Dialog>
  );
}
