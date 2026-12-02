"use client";
import { formatDate, isToday } from "@/utils/dateUtils";
import { useEffect, useState } from "react";
import {
  Box,
  Typography,
  Card,
  Button,
  Chip,
  IconButton,
  Snackbar,
  Alert,
  Tooltip,
  Tabs,
  Tab,
  TextField,
  MenuItem,
  useMediaQuery,
} from "@mui/material";
import type { Theme } from "@mui/material/styles";
import { DataGrid, GridColDef, GridRenderCellParams } from "@mui/x-data-grid";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import LockIcon from "@mui/icons-material/LockOutlined";
import SavingsIcon from "@mui/icons-material/SavingsOutlined";
import { Sell, SellFormData, PAYMENT_METHOD_LABELS, PaymentMethod } from "@/types";
import { SellForm } from "@/components/sells/SellForm";
import { CloseCashRegisterDialog } from "@/components/sells/CloseCashRegisterDialog";
import { useSells } from "@/hooks/useSells";
import { useCashRegisterClosures } from "@/hooks/useCashRegisterClosures";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { PageHeader } from "@/components/layout/PageHeader";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { GridEmptyState } from "@/components/common/GridEmptyState";
import { formatMoney } from "@/utils/money";

type SellsTab = "new" | "today" | "history";

const emptySale = (): SellFormData => ({ payment_method: "efectivo", items: [] });

export default function SellsPage() {
  const [sells, setSells] = useState<Sell[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openDialog, setOpenDialog] = useState(false);
  const [openCloseCajaDialog, setOpenCloseCajaDialog] = useState(false);
  // Venta en curso en el punto de venta y venta en edición van por separado:
  // editar una venta pasada no debe pisar el carrito del mostrador.
  const [saleDraft, setSaleDraft] = useState<SellFormData>(emptySale);
  const [posKey, setPosKey] = useState(0);
  const [formData, setFormData] = useState<SellFormData>(emptySale);
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success" as "success" | "error",
  });

  const { createSell, updateSell, deleteSell } = useSells();
  const { confirm, confirmDialog } = useConfirmDialog();
  const isMobile = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"));
  const { getPendingSummary, createClosure } = useCashRegisterClosures();
  const { user } = useCurrentUser();
  const isAdmin = user?.role === "admin";

  const fetchSells = async () => {
    try {
      const response = await fetch("/api/sells");
      const data = await response.json();
      setSells(data);
      setLoading(false);
    } catch {
      setError("Error al cargar las ventas");
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al montar; la regla no distingue el setState posterior al await
    fetchSells();
  }, []);

  const handleEdit = (sell: Sell) => {
    setFormData({
      payment_method: sell.payment_method,
      items: sell.items || [],
    });
    setOpenDialog(true);
  };

  const handleDelete = async (id: number) => {
    const confirmed = await confirm({
      title: "Eliminar venta",
      message: "¿Está seguro de que desea eliminar esta venta? Esta acción no se puede deshacer.",
    });
    if (confirmed) {
      try {
        await deleteSell(id);
        setSnackbar({
          open: true,
          message: "Venta eliminada exitosamente",
          severity: "success",
        });
        await fetchSells();
      } catch (error) {
        setSnackbar({
          open: true,
          message: `Error al eliminar la venta: ${(error as Error).message}`,
          severity: "error",
        });
      }
    }
  };

  const handleCreate = async (data: SellFormData) => {
    try {
      try {
        await createSell(data);
      } catch (error) {
        // Regla FEFO del servidor: hay otro lote del mismo producto que
        // vence antes. El cajero puede confirmar y vender el elegido igual.
        if (!(error as { fefoConflict?: boolean }).fefoConflict) throw error;
        const confirmed = await confirm({
          title: "Hay un lote que vence antes",
          message: `${(error as Error).message}`,
          confirmLabel: "Vender de todos modos",
          confirmColor: "primary",
        });
        if (!confirmed) return;
        await createSell({ ...data, fefo_confirmed: true });
      }
      setSnackbar({
        open: true,
        message: "Venta creada exitosamente",
        severity: "success",
      });
      setSaleDraft(emptySale());
      // Remonta el punto de venta: limpia su estado local y recarga el stock.
      setPosKey((k) => k + 1);
      await fetchSells();
    } catch (error) {
      setSnackbar({
        open: true,
        message: `Error: ${(error as Error).message}`,
        severity: "error",
      });
    }
  };

  const handleUpdate = async (data: SellFormData) => {
    try {
      await updateSell(selectedSell!.sell_id, data);
      setSnackbar({
        open: true,
        message: "Venta actualizada exitosamente",
        severity: "success",
      });
      setOpenDialog(false);
      await fetchSells();
    } catch (error) {
      setSnackbar({
        open: true,
        message: `Error: ${(error as Error).message}`,
        severity: "error",
      });
    }
  };

  const [selectedSell, setSelectedSell] = useState<Sell | null>(null);
  // null = aún no eligió: el admin (que supervisa) abre en "Ventas de hoy";
  // cajero y farmacéutico, directo en el punto de venta.
  const [tab, setTab] = useState<SellsTab | null>(null);
  const activeTab: SellsTab = tab ?? (isAdmin ? "today" : "new");
  const [historyUser, setHistoryUser] = useState<string>("all");
  const [mobileLimit, setMobileLimit] = useState(30);

  // "Hoy": para cajero/farmacéutico el API ya devuelve solo sus propias
  // ventas. "Historial": todas, con filtro por usuario para el admin.
  const todaySells = sells.filter((s) => isToday(s.sell_date));
  const historyUserOptions = Array.from(
    new Set(sells.map((s) => s.user_name).filter(Boolean))
  ) as string[];
  const historySells =
    isAdmin && historyUser !== "all"
      ? sells.filter((s) => s.user_name === historyUser)
      : sells;
  const visibleSells = activeTab === "today" ? todaySells : historySells;
  const visibleTotal = visibleSells.reduce(
    (sum, s) => sum + (Number(s.total_amount) || 0),
    0
  );

  const columns: GridColDef[] = [
    { field: "sell_id", headerName: "ID", flex: 0.5, minWidth: 50, maxWidth: 70 },
    {
      field: "user_name",
      headerName: "Vendido por",
      flex: 1.2,
      minWidth: 120,
      renderCell: (params) => params.row.user_name || "—",
    },
    {
      field: "sell_date",
      headerName: "Fecha",
      flex: 1.2,
      minWidth: 100,
      renderCell: (params) => formatDate(params.row.sell_date),
    },
    {
      field: "total_amount",
      headerName: "Total",
      flex: 1,
      minWidth: 80,
      renderCell: (params) => (
        <Box component="span" sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
          {formatMoney(params.row.total_amount)}
        </Box>
      ),
    },
    {
      field: "payment_method",
      headerName: "Método",
      flex: 1,
      minWidth: 80,
      renderCell: (params) => (
        <Chip
          size="small"
          color={params.row.payment_method === "efectivo" ? "success" : "info"}
          label={PAYMENT_METHOD_LABELS[params.row.payment_method as PaymentMethod]}
        />
      ),
    },
    {
      field: "actions",
      headerName: "Acciones",
      flex: 0.7,
      minWidth: 120,
      renderCell: (params: GridRenderCellParams) => {
        const locked = Boolean(params.row.closure_id) && !isAdmin;
        if (locked) {
          return (
            <Tooltip title="Venta incluida en un cierre de caja">
              <LockIcon fontSize="small" color="disabled" />
            </Tooltip>
          );
        }
        return (
          <Box sx={{ display: "flex", gap: 0.5 }}>
            <IconButton
              aria-label="Editar venta"
              size="small"
              onClick={() => {
                setSelectedSell(params.row);
                handleEdit(params.row);
              }}
            >
              <EditIcon fontSize="small" />
            </IconButton>
            <IconButton
              aria-label="Eliminar venta"
              color="error"
              size="small"
              onClick={() => handleDelete(params.row.sell_id)}
            >
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Box>
        );
      },
    },
  ];

  return (
    <Box sx={{ width: "100%" }}>
      <PageHeader
        title="Ventas"
        action={
          <Button
            variant="outlined"
            startIcon={<SavingsIcon />}
            onClick={() => setOpenCloseCajaDialog(true)}
          >
            Cerrar caja
          </Button>
        }
      />

      <Tabs
        value={activeTab}
        onChange={(_, value) => setTab(value)}
        variant="scrollable"
        scrollButtons={false}
        aria-label="Vistas de ventas"
        sx={{ mb: 2.5, mt: -1 }}
      >
        <Tab value="new" label="Nueva venta" />
        <Tab value="today" label={`Ventas de hoy · ${todaySells.length}`} />
        <Tab value="history" label="Historial" />
      </Tabs>

      {activeTab === "new" && (
        <SellForm
          key={posKey}
          inline
          open
          isEditing={false}
          formData={saleDraft}
          onClose={() => setSaleDraft(emptySale())}
          onSubmit={handleCreate}
          onChange={(field, value) => setSaleDraft((prev) => ({ ...prev, [field]: value }))}
        />
      )}

      {activeTab !== "new" && (
        <Card sx={{ p: { xs: 1.5, sm: 2 } }}>
          {activeTab === "history" && isAdmin && historyUserOptions.length > 0 && (
            <TextField
              select
              size="small"
              label="Usuario"
              value={historyUser}
              onChange={(e) => setHistoryUser(e.target.value)}
              sx={{ mb: 2, minWidth: 200 }}
            >
              <MenuItem value="all">Todos</MenuItem>
              {historyUserOptions.map((name) => (
                <MenuItem key={name} value={name}>
                  {name}
                </MenuItem>
              ))}
            </TextField>
          )}

          {isMobile ? (
            <Box>
              {!loading && visibleSells.length === 0 && (
                <GridEmptyState
                  message="No hay ventas registradas todavía"
                  actionLabel="Registrar venta"
                  onAction={() => setTab("new")}
                />
              )}
              {visibleSells.slice(0, mobileLimit).map((sell) => {
                const locked = Boolean(sell.closure_id) && !isAdmin;
                return (
                  <Box key={sell.sell_id} sx={{ display: "flex", alignItems: "center", gap: 1.25, py: 1.25, borderBottom: "1px solid", borderColor: "#EEF2F1" }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <Typography sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                          {formatMoney(sell.total_amount)}
                        </Typography>
                        <Chip
                          size="small"
                          color={sell.payment_method === "efectivo" ? "success" : "info"}
                          label={PAYMENT_METHOD_LABELS[sell.payment_method as PaymentMethod]}
                        />
                      </Box>
                      <Typography noWrap sx={{ fontSize: 12, color: "text.secondary" }}>
                        {[formatDate(sell.sell_date), isAdmin ? sell.user_name : null].filter(Boolean).join(" · ")}
                      </Typography>
                    </Box>
                    {locked ? (
                      <Tooltip title="Venta incluida en un cierre de caja">
                        <LockIcon fontSize="small" color="disabled" />
                      </Tooltip>
                    ) : (
                      <>
                        <IconButton
                          aria-label="Editar venta"
                          size="small"
                          onClick={() => {
                            setSelectedSell(sell);
                            handleEdit(sell);
                          }}
                        >
                          <EditIcon fontSize="small" />
                        </IconButton>
                        <IconButton aria-label="Eliminar venta" color="error" size="small" onClick={() => handleDelete(sell.sell_id)}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </>
                    )}
                  </Box>
                );
              })}
              {visibleSells.length > mobileLimit && (
                <Button fullWidth variant="outlined" sx={{ mt: 1.5 }} onClick={() => setMobileLimit((n) => n + 30)}>
                  Mostrar más ({visibleSells.length - mobileLimit} restantes)
                </Button>
              )}
            </Box>
          ) : (
            <Box sx={{ width: "100%", overflowX: "auto" }}>
              <DataGrid
                slots={{
                  noRowsOverlay: () => (
                    <GridEmptyState
                      message="No hay ventas registradas todavía"
                      actionLabel="Registrar venta"
                      onAction={() => setTab("new")}
                    />
                  ),
                }}
                rows={visibleSells}
                columns={columns}
                getRowId={(row) => row.sell_id}
                loading={loading}
                autoHeight
                pageSizeOptions={[5, 10, 25]}
                disableRowSelectionOnClick
                sx={{
                  "& .MuiDataGrid-cell:focus": { outline: "none" },
                  "& .MuiDataGrid-overlay": { backgroundColor: "transparent" },
                  "--DataGrid-overlayHeight": "220px",
                }}
              />
            </Box>
          )}
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              mt: 1,
              pt: 2,
              px: 1,
              borderTop: 1,
              borderColor: "divider",
              flexWrap: "wrap",
              gap: 1,
            }}
          >
            <Typography variant="body1" color="text.secondary">
              {activeTab === "today" ? "Total de hoy" : "Total del historial mostrado"}
            </Typography>
            <Typography sx={{ fontFamily: "var(--font-manrope)", fontSize: 26, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>
              {formatMoney(visibleTotal)}
            </Typography>
          </Box>
        </Card>
      )}

      {error && (
        <Typography color="error" mt={2}>
          {error}
        </Typography>
      )}

      {confirmDialog}

      <SellForm
        open={openDialog}
        isEditing
        formData={formData}
        onClose={() => setOpenDialog(false)}
        onSubmit={handleUpdate}
        onChange={(field, value) => setFormData((prev) => ({ ...prev, [field]: value }))}
      />

      <CloseCashRegisterDialog
        open={openCloseCajaDialog}
        onClose={() => setOpenCloseCajaDialog(false)}
        getPendingSummary={getPendingSummary}
        onConfirm={async (data) => {
          await createClosure(data);
          setSnackbar({
            open: true,
            message: "Caja cerrada exitosamente",
            severity: "success",
          });
          await fetchSells();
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
