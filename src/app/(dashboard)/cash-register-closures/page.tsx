"use client";
import { formatDate, formatDateTime } from "@/utils/dateUtils";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Card,
  Chip,
  MenuItem,
  Snackbar,
  Alert,
  Skeleton,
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
import SavingsIcon from "@mui/icons-material/SavingsOutlined";
import moment from "moment";
import { CLOSURE_STATUS_LABELS, type ClosureStatus, type PendingClosureSummary } from "@/types";
import { useCashRegisterClosures } from "@/hooks/useCashRegisterClosures";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { PageHeader } from "@/components/layout/PageHeader";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { CloseCashRegisterDialog } from "@/components/sells/CloseCashRegisterDialog";
import { formatMoney } from "@/utils/money";

const diffColor = (diff: number) => (diff === 0 ? "text.primary" : diff > 0 ? "info.main" : "error.main");
const formatDiff = (diff: number) => `${diff > 0 ? "+" : diff < 0 ? "−" : ""}${formatMoney(Math.abs(diff))}`;

export default function CashRegisterClosuresPage() {
  const { closures, isLoading, cancelClosure, createClosure, getPendingSummary, error } = useCashRegisterClosures();
  const { confirm, confirmDialog } = useConfirmDialog();
  const { user } = useCurrentUser();
  const isAdmin = user?.role === "admin";
  const isMobile = useMediaQuery((theme: Theme) => theme.breakpoints.down("md"));
  const [userFilter, setUserFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<ClosureStatus | "all">("all");
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [pending, setPending] = useState<PendingClosureSummary | null>(null);
  const [openCloseDialog, setOpenCloseDialog] = useState(false);
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success" as "success" | "error",
  });

  const loadPending = useCallback(
    () =>
      getPendingSummary()
        .then(setPending)
        .catch(() => setPending(null)),
    [getPendingSummary]
  );

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  const userOptions = useMemo(() => {
    const names = new Map<number, string>();
    closures.forEach((c) => {
      if (c.user_id !== null) names.set(c.user_id, c.user_name || `Usuario ${c.user_id}`);
    });
    return Array.from(names.entries());
  }, [closures]);

  const filtered = useMemo(
    () =>
      closures.filter(
        (c) =>
          (!isAdmin || userFilter === "all" || String(c.user_id) === userFilter) &&
          (statusFilter === "all" || c.status === statusFilter)
      ),
    [closures, isAdmin, userFilter, statusFilter]
  );

  const monthClosed = closures.filter(
    (c) => c.status === "closed" && moment(c.closed_at).isSame(moment(), "month")
  );
  const monthDiff = monthClosed.reduce((sum, c) => sum + Number(c.cash_difference), 0);
  const kpis = [
    { label: "Cierres este mes", value: String(monthClosed.length), color: "text.primary" },
    { label: "Total cerrado este mes", value: formatMoney(monthClosed.reduce((sum, c) => sum + Number(c.total_amount), 0)), color: "text.primary" },
    { label: "Diferencias del mes", value: formatDiff(monthDiff), color: diffColor(monthDiff) },
  ];

  const handleCancel = async (id: number) => {
    const confirmed = await confirm({
      title: "Anular cierre de caja",
      message: "¿Anular este cierre de caja? Las ventas incluidas quedarán disponibles de nuevo.",
      confirmLabel: "Anular",
    });
    if (!confirmed) {
      return;
    }
    setCancellingId(id);
    try {
      await cancelClosure(id);
      setSnackbar({ open: true, message: "Cierre de caja anulado", severity: "success" });
      loadPending();
    } catch (err) {
      setSnackbar({ open: true, message: (err as Error).message, severity: "error" });
    } finally {
      setCancellingId(null);
    }
  };

  const cancelButton = (closureId: number) => (
    <Button
      size="small"
      color="error"
      disabled={cancellingId === closureId}
      onClick={() => handleCancel(closureId)}
      sx={{ bgcolor: "#FCE8E6", "&:hover": { bgcolor: "#F9D9D5" }, minHeight: 36 }}
    >
      Anular
    </Button>
  );

  return (
    <Box sx={{ width: "100%", display: "flex", flexDirection: "column", gap: 2.5 }}>
      <PageHeader
        title="Cierres de caja"
        subtitle={isAdmin ? "Historial de cierres de todos los usuarios" : "Historial de tus cierres de caja"}
      />

      <Box
        component="section"
        aria-label="Tu caja abierta"
        sx={{ mt: -1, bgcolor: "primary.main", color: "#FFFFFF", borderRadius: 4, p: { xs: 2.25, md: 2.5 }, display: "flex", flexWrap: "wrap", alignItems: "center", gap: { xs: 1.5, md: 4 } }}
      >
        <Box sx={{ flex: "1 1 220px" }}>
          <Typography sx={{ fontSize: 13, fontWeight: 600, color: "#D5EFE7" }}>
            Tu caja abierta{pending?.period_start ? ` · desde ${moment(pending.period_start).format("DD/MM HH:mm")}` : ""}
          </Typography>
          <Typography sx={{ fontFamily: "var(--font-manrope)", fontSize: { xs: 28, md: 32 }, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>
            {pending ? formatMoney(pending.total_amount) : <Skeleton width={140} sx={{ bgcolor: "rgba(255,255,255,0.2)" }} />}
          </Typography>
          <Typography sx={{ fontSize: 13, color: "#D5EFE7" }}>
            {pending ? `${pending.sell_count} ${pending.sell_count === 1 ? "venta" : "ventas"} sin cerrar` : " "}
          </Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 3, fontSize: 13, color: "#D5EFE7" }}>
          <span>
            Efectivo esperado
            <Box component="strong" sx={{ display: "block", color: "#FFFFFF", fontSize: 16 }}>{formatMoney(pending?.total_efectivo ?? 0)}</Box>
          </span>
          <span>
            QR/Transferencia
            <Box component="strong" sx={{ display: "block", color: "#FFFFFF", fontSize: 16 }}>{formatMoney(pending?.total_qr_transferencia ?? 0)}</Box>
          </span>
        </Box>
        <Button
          variant="contained"
          startIcon={<SavingsIcon />}
          disabled={!pending || pending.sell_count === 0}
          onClick={() => setOpenCloseDialog(true)}
          sx={{ bgcolor: "#FFFFFF", color: "primary.main", "&:hover": { bgcolor: "#E3F1EC" }, flex: { xs: "1 1 100%", md: "0 0 auto" } }}
        >
          Cerrar caja
        </Button>
      </Box>

      {isAdmin && (
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 1.5 }}>
          {kpis.map((k) => (
            <Card key={k.label} sx={{ p: 2 }}>
              <Typography sx={{ fontSize: 13, color: "text.secondary" }}>{k.label}</Typography>
              <Typography sx={{ fontFamily: "var(--font-manrope)", fontSize: 24, fontWeight: 800, fontVariantNumeric: "tabular-nums", color: k.color }}>
                {k.value}
              </Typography>
            </Card>
          ))}
        </Box>
      )}

      <Card sx={{ bgcolor: { xs: "transparent", md: "background.paper" }, border: { xs: "none", md: "1px solid #E1E8E6" } }}>
        <Box sx={{ p: { xs: 0, md: 2 }, mb: { xs: 1.5, md: 0 }, display: "flex", flexWrap: "wrap", gap: 1.25, borderBottom: { xs: "none", md: "1px solid #E1E8E6" } }}>
          {isAdmin && userOptions.length > 0 && (
            <TextField
              select
              label="Usuario"
              size="small"
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              sx={{ minWidth: 200, flex: { xs: "1 1 100%", sm: "0 1 auto" } }}
            >
              <MenuItem value="all">Todos</MenuItem>
              {userOptions.map(([id, name]) => (
                <MenuItem key={id} value={String(id)}>
                  {name}
                </MenuItem>
              ))}
            </TextField>
          )}
          <TextField
            select
            label="Estado"
            size="small"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ClosureStatus | "all")}
            sx={{ minWidth: 160, flex: { xs: "1 1 100%", sm: "0 1 auto" } }}
          >
            <MenuItem value="all">Todos</MenuItem>
            {(Object.keys(CLOSURE_STATUS_LABELS) as ClosureStatus[]).map((status) => (
              <MenuItem key={status} value={status}>
                {CLOSURE_STATUS_LABELS[status]}
              </MenuItem>
            ))}
          </TextField>
        </Box>

        {!isLoading && filtered.length === 0 && (
          <Typography color="text.secondary" align="center" sx={{ py: 4 }}>
            No hay cierres de caja registrados.
          </Typography>
        )}

        {isMobile ? (
          <Box component="ul" aria-label="Cierres de caja" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: 1.25 }}>
            {filtered.map((c) => {
              const diff = Number(c.cash_difference);
              return (
                <Card component="li" key={c.closure_id} sx={{ p: 1.75, display: "flex", flexDirection: "column", gap: 0.75 }}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1 }}>
                    <Typography sx={{ fontSize: 14, fontWeight: 600 }}>
                      {isAdmin && c.user_name ? `${c.user_name} · ` : ""}
                      {formatDateTime(c.period_end)}
                    </Typography>
                    <Chip label={CLOSURE_STATUS_LABELS[c.status]} size="small" color={c.status === "closed" ? "success" : "default"} />
                  </Box>
                  <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, color: "text.secondary" }}>
                    <span>
                      {c.sell_count} {c.sell_count === 1 ? "venta" : "ventas"} ·{" "}
                      <Box component="strong" sx={{ color: "text.primary" }}>{formatMoney(c.total_amount)}</Box>
                    </span>
                    <span>
                      Diferencia{" "}
                      <Box component="strong" sx={{ color: diffColor(diff) }}>{formatDiff(diff)}</Box>
                    </span>
                  </Box>
                  {isAdmin && c.status === "closed" && <Box sx={{ alignSelf: "flex-end" }}>{cancelButton(c.closure_id)}</Box>}
                </Card>
              );
            })}
          </Box>
        ) : (
          filtered.length > 0 && (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    {isAdmin && <TableCell>Usuario</TableCell>}
                    <TableCell>Periodo</TableCell>
                    <TableCell align="right">Ventas</TableCell>
                    <TableCell align="right">Total</TableCell>
                    <TableCell align="right">Efectivo</TableCell>
                    <TableCell align="right">QR/Transf.</TableCell>
                    <TableCell align="right">Contado</TableCell>
                    <TableCell align="right">Diferencia</TableCell>
                    <TableCell>Estado</TableCell>
                    {isAdmin && <TableCell align="right">Acciones</TableCell>}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filtered.map((c) => {
                    const diff = Number(c.cash_difference);
                    return (
                      <TableRow key={c.closure_id} hover sx={{ "& td": { fontVariantNumeric: "tabular-nums" } }}>
                        {isAdmin && <TableCell sx={{ fontWeight: 600 }}>{c.user_name || "—"}</TableCell>}
                        <TableCell>
                          {formatDate(c.period_start)} – {formatDateTime(c.period_end)}
                        </TableCell>
                        <TableCell align="right">{c.sell_count}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatMoney(c.total_amount)}</TableCell>
                        <TableCell align="right">{formatMoney(c.total_efectivo)}</TableCell>
                        <TableCell align="right">{formatMoney(c.total_qr_transferencia)}</TableCell>
                        <TableCell align="right">{formatMoney(c.counted_cash)}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700, color: diffColor(diff) }}>
                          {formatDiff(diff)}
                        </TableCell>
                        <TableCell>
                          <Chip label={CLOSURE_STATUS_LABELS[c.status]} size="small" color={c.status === "closed" ? "success" : "default"} />
                        </TableCell>
                        {isAdmin && <TableCell align="right">{c.status === "closed" && cancelButton(c.closure_id)}</TableCell>}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )
        )}
      </Card>

      {error && (
        <Typography color="error">
          {error.message}
        </Typography>
      )}

      {confirmDialog}

      <CloseCashRegisterDialog
        open={openCloseDialog}
        onClose={() => setOpenCloseDialog(false)}
        getPendingSummary={getPendingSummary}
        onConfirm={async (data) => {
          await createClosure(data);
          setSnackbar({ open: true, message: "Caja cerrada exitosamente", severity: "success" });
          loadPending();
        }}
      />

      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        sx={{ bottom: { xs: 88, md: 24 } }}
      >
        <Alert
          severity={snackbar.severity}
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          variant="filled"
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
