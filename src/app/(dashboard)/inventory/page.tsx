"use client";
import { formatDate } from "@/utils/dateUtils";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Box,
  Typography,
  Card,
  CardActionArea,
  Button,
  IconButton,
  Snackbar,
  Alert,
  Chip,
  FormControlLabel,
  Switch,
  TextField,
  MenuItem,
  InputAdornment,
  useMediaQuery,
} from "@mui/material";
import type { Theme } from "@mui/material/styles";
import { DataGrid, GridColDef, GridRenderCellParams } from "@mui/x-data-grid";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/EditOutlined";
import DeleteIcon from "@mui/icons-material/DeleteOutlined";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import SearchIcon from "@mui/icons-material/Search";
import VisibilityIcon from "@mui/icons-material/VisibilityOutlined";
import Inventory2Icon from "@mui/icons-material/Inventory2Outlined";
import EventBusyIcon from "@mui/icons-material/EventBusyOutlined";
import ScheduleIcon from "@mui/icons-material/Schedule";
import TrendingDownIcon from "@mui/icons-material/TrendingDown";
import { Inventory, InventoryArea, InventoryFormData, Product, TransferReason } from "@/types";
import { InventoryForm } from "@/components/inventory/InventoryForm";
import { InventoryDetailDialog } from "@/components/inventory/InventoryDetailDialog";
import { TransferDialog } from "@/components/inventory/TransferDialog";
import { AlertThresholdsDialog } from "@/components/inventory/AlertThresholdsDialog";
import { useInventory } from "@/hooks/useInventory";
import { useProducts } from "@/hooks/useProducts";
import { useConfiguracion } from "@/hooks/useConfiguracion";
import { PageHeader } from "@/components/layout/PageHeader";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { GridEmptyState } from "@/components/common/GridEmptyState";
import { buildAreaOptions, getAreaSubtreeIds } from "@/utils/areaTree";
import { smartSearch } from "@/utils/smartSearch";
import { formatMoney } from "@/utils/money";
import {
  getDaysUntilExpiry,
  isExpired,
  isAboutToExpire,
  isLowStock,
  resolveExpiryAlertDays,
  resolveLowStockThreshold,
} from "@/utils/stockAlerts";

type AlertFilter = "all" | "expired" | "expiring" | "low_stock";

// En móvil los lotes se listan como tarjetas, de a tantos por vez.
const MOBILE_PAGE = 30;

const EMPTY_FORM: InventoryFormData = {
  product_id: 0,
  batch_number: null,
  expiry_date: null,
  expiry_alert_days: null,
  product_low_stock_threshold: null,
  quantity_available: 0,
  area_id: null,
  purchase_price: 0,
  sale_price: 0,
};

function InventoryContent() {
  const searchParams = useSearchParams();
  const [inventory, setInventory] = useState<Inventory[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [areas, setAreas] = useState<InventoryArea[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openDialog, setOpenDialog] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedItem, setSelectedItem] = useState<Inventory | null>(null);
  const [formData, setFormData] = useState<InventoryFormData>(EMPTY_FORM);
  const [transferItem, setTransferItem] = useState<Inventory | null>(null);
  const [detailItem, setDetailItem] = useState<Inventory | null>(null);
  const [thresholdItem, setThresholdItem] = useState<Inventory | null>(null);
  const [showOutOfStock, setShowOutOfStock] = useState(false);
  const [searchText, setSearchText] = useState("");
  // Se puede llegar desde el mapa de /areas con el área ya elegida.
  const [areaFilter, setAreaFilter] = useState<string>(() => searchParams.get("area") ?? "all");
  const [alertFilter, setAlertFilter] = useState<AlertFilter>("all");
  const [mobileLimit, setMobileLimit] = useState(MOBILE_PAGE);
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success" as "success" | "error",
  });

  const { createInventoryItem, updateInventoryItem, deleteInventoryItem, transferInventoryItem } = useInventory();
  const { updateProductAlerts } = useProducts();
  const { thresholds } = useConfiguracion();
  const { confirm, confirmDialog } = useConfirmDialog();
  const isMobile = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"));

  const fetchInventory = async () => {
    try {
      const response = await fetch("/api/inventory");
      const data = await response.json();
      if (!response.ok) {
        setError(typeof data === "object" && data && "error" in data ? String(data.error) : "Error al cargar el inventario");
        setInventory([]);
      } else if (Array.isArray(data)) {
        setInventory(data);
      } else {
        setError("Respuesta inesperada del servidor al cargar inventario");
        setInventory([]);
      }
      setLoading(false);
    } catch {
      setError("Error al cargar el inventario");
      setLoading(false);
    }
  };

  const fetchProducts = async () => {
    try {
      const response = await fetch("/api/products");
      const data = await response.json();
      if (!response.ok) {
        console.error("Error al cargar productos:", data);
        setProducts([]);
      } else if (Array.isArray(data)) {
        setProducts(data);
      } else {
        console.error("Respuesta inesperada del servidor al cargar productos:", data);
        setProducts([]);
      }
    } catch {
      console.error("Error al cargar productos");
    }
  };

  const fetchAreas = async () => {
    try {
      const response = await fetch("/api/inventory-areas");
      const data = await response.json();
      if (!response.ok) {
        console.error("Error al cargar áreas:", data);
        setAreas([]);
      } else if (Array.isArray(data)) {
        setAreas(data);
      } else {
        console.error("Respuesta inesperada del servidor al cargar áreas:", data);
        setAreas([]);
      }
    } catch {
      console.error("Error al cargar áreas");
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al montar; la regla no distingue el setState posterior al await
    fetchInventory();
    fetchProducts();
    fetchAreas();
  }, []);

  const handleAdd = () => {
    setIsEditing(false);
    setSelectedItem(null);
    setFormData(EMPTY_FORM);
    setOpenDialog(true);
  };

  const handleEdit = (item: Inventory) => {
    setIsEditing(true);
    setSelectedItem(item);
    setFormData({
      product_id: item.product_id,
      batch_number: item.batch_number,
      expiry_date: item.expiry_date,
      expiry_alert_days: item.expiry_alert_days ?? null,
      product_low_stock_threshold: item.product_low_stock_threshold ?? null,
      quantity_available: item.quantity_available,
      area_id: item.area_id,
      purchase_price: item.purchase_price,
      sale_price: item.sale_price,
    });
    setOpenDialog(true);
  };

  const handleOpenTransfer = (item: Inventory) => {
    setTransferItem(item);
  };

  const handleTransfer = async (data: { destination_area_id: number; quantity: number; reason: TransferReason; notes?: string }) => {
    if (!transferItem) return;
    const result = await transferInventoryItem(transferItem.inventory_id, data);
    if (result) {
      setSnackbar({ open: true, message: "Transferencia realizada correctamente", severity: "success" });
      setTransferItem(null);
      fetchInventory();
    } else {
      setSnackbar({ open: true, message: "Error al transferir el elemento", severity: "error" });
    }
  };

  // Los umbrales viven en products, pero cada fila de inventario los trae
  // desnormalizados: hay que recargar para que las tres alertas se recalculen
  // con el valor nuevo en todos los lotes del producto.
  const handleSaveThresholds = async (data: {
    low_stock_threshold: number | null;
    expiry_alert_days: number | null;
  }) => {
    if (!thresholdItem) return;
    try {
      await updateProductAlerts(thresholdItem.product_id, data);
      setThresholdItem(null);
      await fetchInventory();
      setSnackbar({ open: true, message: "Alertas del producto actualizadas", severity: "success" });
    } catch (error) {
      setSnackbar({
        open: true,
        message: `Error al actualizar las alertas: ${(error as Error).message}`,
        severity: "error",
      });
    }
  };

  const handleDelete = async (id: number) => {
    const confirmed = await confirm({
      title: "Eliminar lote de inventario",
      message: "¿Estás seguro de que quieres eliminar este lote? Esta acción no se puede deshacer.",
    });
    if (confirmed) {
      try {
        const success = await deleteInventoryItem(id);
        if (success) {
          setSnackbar({
            open: true,
            message: "Elemento eliminado correctamente",
            severity: "success",
          });
          fetchInventory();
        }
      } catch (error) {
        setSnackbar({
          open: true,
          message: `Error al eliminar el elemento: ${(error as Error).message}`,
          severity: "error",
        });
      }
    }
  };

  const handleFormChange = (
    field: keyof InventoryFormData,
    value: string | number | null
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (data: InventoryFormData) => {
    try {
      // Validar que product_id no sea 0 o null
      if (!data.product_id || data.product_id === 0) {
        setSnackbar({
          open: true,
          message: "Por favor selecciona un producto",
          severity: "error",
        });
        return;
      }

      if (isEditing && selectedItem) {
        const result = await updateInventoryItem(selectedItem.inventory_id, data);
        if (result) {
          setSnackbar({
            open: true,
            message: "Elemento actualizado correctamente",
            severity: "success",
          });
        }
      } else {
        const result = await createInventoryItem(data);
        if (result) {
          setSnackbar({
            open: true,
            message: "Elemento creado correctamente",
            severity: "success",
          });
        }
      }
      // El umbral de bajo stock vive en products, no en el lote: solo se manda
      // si cambió, junto al expiry_alert_days actual del producto (el PATCH
      // reemplaza ambos umbrales).
      const product = products.find((p) => p.product_id === data.product_id);
      const newThreshold = data.product_low_stock_threshold ?? null;
      if (product && (product.low_stock_threshold ?? null) !== newThreshold) {
        await updateProductAlerts(product.product_id, {
          low_stock_threshold: newThreshold,
          expiry_alert_days: product.expiry_alert_days ?? null,
        });
        fetchProducts();
      }
      setOpenDialog(false);
      fetchInventory();
    } catch (error) {
      setSnackbar({
        open: true,
        message: `Error: ${(error as Error).message}`,
        severity: "error",
      });
    }
  };

  const getProductName = useCallback(
    (productId: number) => {
      const product = products.find(p => p.product_id == productId);
      return product ? product.name : `${productId}`;
    },
    [products]
  );

  const getItemLocation = (item: Inventory) => item.area_full_path || item.area_name || "Sin asignar";

  // Umbral propio del producto/lote si lo tiene, si no el global de Configuración
  // (misma cascada que los COALESCE de las queries del servidor).
  const isItemLowStock = (item: Inventory) =>
    item.quantity_available > 0 && // Bajo stock sin contar agotados
    isLowStock(
      item.quantity_available,
      resolveLowStockThreshold(item.product_low_stock_threshold, thresholds.low_stock_threshold)
    );

  const isItemAboutToExpire = (item: Inventory) =>
    isAboutToExpire(
      item.expiry_date,
      resolveExpiryAlertDays(
        item.expiry_alert_days,
        item.product_expiry_alert_days,
        thresholds.expiry_alert_days
      )
    );

  const areaOptions = useMemo(() => buildAreaOptions(areas), [areas]);

  // Un ?area= que no corresponde a ninguna área (o que llega antes de que
  // carguen) dejaría el selector en blanco y la tabla vacía sin explicación.
  const effectiveAreaFilter =
    areaFilter === "all" || areaOptions.some(({ area }) => String(area.area_id) === areaFilter)
      ? areaFilter
      : "all";

  // Filtrar por un área incluye sus subáreas (un estante muestra sus apartados).
  const areaScopeIds = useMemo(
    () => (effectiveAreaFilter === "all" ? null : getAreaSubtreeIds(areas, Number(effectiveAreaFilter))),
    [effectiveAreaFilter, areas]
  );
  const areaScopedInventory = useMemo(
    () =>
      areaScopeIds
        ? inventory.filter(item => item.area_id != null && areaScopeIds.has(item.area_id))
        : inventory,
    [inventory, areaScopeIds]
  );

  // Las alertas respetan el filtro de área (no el buscador).
  const lowStockItems = areaScopedInventory.filter(isItemLowStock);
  const expiringItems = areaScopedInventory.filter(item => item.quantity_available > 0 && isItemAboutToExpire(item));
  const expiredItems = areaScopedInventory.filter(item => item.quantity_available > 0 && isExpired(item.expiry_date));

  const outOfStockCount = areaScopedInventory.filter(item => item.quantity_available === 0).length;
  const filteredInventory = useMemo(
    () => areaScopedInventory.filter((item) => showOutOfStock || item.quantity_available > 0),
    [areaScopedInventory, showOutOfStock]
  );

  const alertFilters: {
    key: AlertFilter;
    label: string;
    shortLabel: string;
    count: number;
    icon: React.ReactNode;
    tone: { bg: string; fg: string };
  }[] = [
    { key: "all", label: "Todos los lotes", shortLabel: "Todos", count: filteredInventory.length, icon: <Inventory2Icon />, tone: { bg: "#E3F1EC", fg: "#0B6B58" } },
    { key: "expired", label: "Vencidos con stock", shortLabel: "Vencidos", count: expiredItems.length, icon: <EventBusyIcon />, tone: { bg: "#FCE8E6", fg: "#A8231A" } },
    { key: "expiring", label: "Próximos a vencer", shortLabel: "Por vencer", count: expiringItems.length, icon: <ScheduleIcon />, tone: { bg: "#FDF1DF", fg: "#8A4B06" } },
    { key: "low_stock", label: "Stock bajo", shortLabel: "Bajo", count: lowStockItems.length, icon: <TrendingDownIcon />, tone: { bg: "#FDF1DF", fg: "#8A4B06" } },
  ];

  const alertScopedInventory =
    alertFilter === "expired"
      ? expiredItems
      : alertFilter === "expiring"
        ? expiringItems
        : alertFilter === "low_stock"
          ? lowStockItems
          : filteredInventory;

  // useMemo porque smartSearch recorre además dos campos TEXT largos por lote.
  const visibleInventory = useMemo(
    () =>
      smartSearch(alertScopedInventory, searchText, (item) => [
        item.product_name || getProductName(item.product_id),
        item.product_active_ingredient,
        item.batch_number,
        item.product_barcode,
        item.product_laboratory,
        item.product_concentration,
        item.product_category,
        item.product_description,
        item.product_possible_uses,
      ]),
    [alertScopedInventory, searchText, getProductName]
  );

  const expiryChip = (item: Inventory) => {
    if (item.quantity_available > 0 && isExpired(item.expiry_date)) {
      return <Chip label="Vencido" color="error" size="small" />;
    }
    if (item.quantity_available > 0 && isItemAboutToExpire(item)) {
      const days = getDaysUntilExpiry(item.expiry_date);
      return <Chip label={days === 0 ? "Vence hoy" : `Vence en ${days} d`} color="warning" size="small" />;
    }
    return null;
  };

  const columns: GridColDef[] = [
    { field: "inventory_id", headerName: "ID", flex: 0.5, minWidth: 50, maxWidth: 70 },
    {
      field: "product_name",
      headerName: "Producto",
      flex: 2,
      minWidth: 180,
      valueGetter: (params) => getProductName(params),
      renderCell: (params: GridRenderCellParams) => (
        <Box sx={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{params.value}</Typography>
          {(params.row.product_concentration || params.row.product_laboratory) && (
            <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
              {[params.row.product_concentration, params.row.product_laboratory].filter(Boolean).join(" · ")}
            </Typography>
          )}
        </Box>
      ),
    },
    {
      field: "batch_number",
      headerName: "Lote",
      flex: 0.9,
      minWidth: 90,
    },
    {
      field: "area_full_path",
      headerName: "Ubicación",
      flex: 1.5,
      minWidth: 160,
      valueGetter: (params, row) => params || row.area_name || "Sin asignar",
    },
    {
      field: "expiry_date",
      headerName: "Vencimiento",
      flex: 1.2,
      minWidth: 130,
      renderCell: (params: GridRenderCellParams) => (
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 0.5 }}>
          <Typography sx={{ fontSize: 14, fontVariantNumeric: "tabular-nums" }}>
            {params.value ? formatDate(params.value) : "—"}
          </Typography>
          {expiryChip(params.row)}
          {params.row.expiry_is_approximate && <Chip label="Fecha aprox." size="small" />}
        </Box>
      ),
    },
    {
      field: "quantity_available",
      headerName: "Cantidad",
      flex: 0.8,
      minWidth: 90,
      align: "right",
      headerAlign: "right",
      renderCell: (params: GridRenderCellParams) => {
        const low = isItemLowStock(params.row);
        return (
          <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 0.5, width: "100%" }}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: low ? "warning.dark" : "text.primary" }}>
              {params.value}
            </Typography>
            {low && <Chip label="Bajo" color="warning" size="small" />}
          </Box>
        );
      },
    },
    {
      field: "purchase_price",
      headerName: "P. Compra",
      flex: 0.8,
      minWidth: 90,
      align: "right",
      headerAlign: "right",
      valueFormatter: (params) => formatMoney(params),
    },
    {
      field: "sale_price",
      headerName: "P. Venta",
      flex: 0.8,
      minWidth: 90,
      align: "right",
      headerAlign: "right",
      valueFormatter: (params) => formatMoney(params),
    },
    {
      field: "actions",
      headerName: "Acciones",
      width: 176,
      sortable: false,
      align: "right",
      headerAlign: "right",
      renderCell: (params: GridRenderCellParams) => (
        <Box sx={{ display: "flex", justifyContent: "flex-end", width: "100%" }}>
          <IconButton
            aria-label="Ver detalle del lote"
            size="small"
            onClick={() => setDetailItem(params.row)}
            title="Ver detalle"
          >
            <VisibilityIcon fontSize="small" />
          </IconButton>
          <IconButton
            aria-label="Transferir lote"
            size="small"
            onClick={() => handleOpenTransfer(params.row)}
            title="Transferir"
          >
            <SwapHorizIcon fontSize="small" />
          </IconButton>
          <IconButton
            aria-label="Editar lote"
            size="small"
            onClick={() => handleEdit(params.row)}
          >
            <EditIcon fontSize="small" />
          </IconButton>
          <IconButton
            aria-label="Eliminar lote"
            size="small"
            onClick={() => handleDelete(params.row.inventory_id)}
            color="error"
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Box>
      ),
    },
  ];

  const mobileLots = visibleInventory.slice(0, mobileLimit);

  return (
    <Box sx={{ width: "100%" }}>
      <PageHeader
        title="Lotes y stock"
        subtitle={loading ? undefined : `${filteredInventory.length} lotes con stock${effectiveAreaFilter === "all" ? "" : " en el área elegida"}`}
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleAdd}>
            Nuevo lote
          </Button>
        }
      />

      {/* Filtros por alerta: tarjetas en escritorio, chips en móvil */}
      <Box
        role="group"
        aria-label="Filtrar por alerta"
        sx={{ display: { xs: "none", sm: "grid" }, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 1.5, mb: 2.5 }}
      >
        {alertFilters.map((filter) => {
          const active = alertFilter === filter.key;
          return (
            <Card
              key={filter.key}
              sx={{ borderColor: active ? "primary.main" : undefined, borderWidth: active ? 2 : 1 }}
            >
              <CardActionArea
                aria-pressed={active}
                onClick={() => setAlertFilter(filter.key)}
                sx={{ p: 2, display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 1.5 }}
              >
                <Box sx={{ width: 40, height: 40, borderRadius: "10px", bgcolor: filter.tone.bg, color: filter.tone.fg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  {filter.icon}
                </Box>
                <Box>
                  <Typography sx={{ fontFamily: "var(--font-manrope)", fontSize: 22, fontWeight: 800, lineHeight: 1.1, fontVariantNumeric: "tabular-nums" }}>
                    {filter.count}
                  </Typography>
                  <Typography sx={{ fontSize: 13, fontWeight: 500, color: "text.secondary" }}>{filter.label}</Typography>
                </Box>
              </CardActionArea>
            </Card>
          );
        })}
      </Box>
      <Box
        role="group"
        aria-label="Filtrar por alerta"
        sx={{ display: { xs: "flex", sm: "none" }, gap: 1, overflowX: "auto", mb: 1.5, pb: 0.5 }}
      >
        {alertFilters.map((filter) => {
          const active = alertFilter === filter.key;
          return (
            <Chip
              key={filter.key}
              clickable
              aria-pressed={active}
              onClick={() => setAlertFilter(filter.key)}
              label={filter.key === "all" ? filter.shortLabel : `${filter.shortLabel} ${filter.count}`}
              sx={{
                height: 36,
                borderRadius: 999,
                flexShrink: 0,
                fontWeight: 600,
                bgcolor: active ? "#0E2A24" : filter.tone.bg,
                color: active ? "#FFFFFF" : filter.tone.fg,
                "&:hover": { bgcolor: active ? "#0E2A24" : filter.tone.bg },
              }}
            />
          );
        })}
      </Box>

      <Card sx={{ p: 0, overflow: "visible", bgcolor: { xs: "transparent", sm: "background.paper" }, border: { xs: "none", sm: "1px solid #E1E8E6" } }}>
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            gap: 1.25,
            p: { xs: 0, sm: 2 },
            mb: { xs: 1.5, sm: 0 },
            flexWrap: "wrap",
            alignItems: { xs: "stretch", sm: "center" },
            borderBottom: { xs: "none", sm: "1px solid #E1E8E6" },
          }}
        >
          <TextField
            size="small"
            placeholder="Producto, lote, principio activo, código…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            inputProps={{ "aria-label": "Buscar lote" }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            }}
            sx={{ flex: { xs: "1 1 auto", sm: "1 1 260px" }, width: { xs: "100%", sm: "auto" } }}
          />
          <TextField
            select
            size="small"
            label="Área"
            value={effectiveAreaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
            SelectProps={{
              // El valor seleccionado muestra la ruta completa ("Almacén › Estante A › 3")
              // para no perder de vista el área padre de una subárea.
              renderValue: (value) =>
                value === "all"
                  ? "Todas las áreas"
                  : areaOptions.find(({ area }) => String(area.area_id) === String(value))?.label ?? "",
            }}
            sx={{ flex: { xs: "1 1 auto", sm: "0 1 240px" }, width: { xs: "100%", sm: "auto" }, minWidth: { sm: 180 } }}
          >
            <MenuItem value="all">Todas las áreas</MenuItem>
            {areaOptions.map(({ area, depth }) => (
              <MenuItem key={area.area_id} value={String(area.area_id)} sx={{ pl: 2 + depth * 2 }}>
                {area.name}
              </MenuItem>
            ))}
          </TextField>
          {alertFilter === "all" && (
            <FormControlLabel
              control={
                <Switch
                  checked={showOutOfStock}
                  onChange={(e) => setShowOutOfStock(e.target.checked)}
                  size="small"
                />
              }
              label={`Mostrar agotados${outOfStockCount > 0 ? ` (${outOfStockCount})` : ""}`}
              sx={{ ml: { xs: 0, sm: "auto" }, "& .MuiFormControlLabel-label": { fontSize: 14 } }}
            />
          )}
        </Box>

        {isMobile ? (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
            {!loading && visibleInventory.length === 0 && (
              <GridEmptyState message="No hay lotes que coincidan" actionLabel="Agregar lote" onAction={handleAdd} />
            )}
            {mobileLots.map((item) => {
              const low = isItemLowStock(item);
              return (
                <Card key={item.inventory_id}>
                  <CardActionArea onClick={() => setDetailItem(item)} sx={{ p: 1.75, display: "flex", flexDirection: "column", alignItems: "stretch", gap: 1 }}>
                    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1.25 }}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontSize: 15, fontWeight: 700 }}>
                          {item.product_name || getProductName(item.product_id)}
                        </Typography>
                        <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
                          Lote {item.batch_number || "N/A"} · {getItemLocation(item)}
                        </Typography>
                      </Box>
                      <Box sx={{ textAlign: "right", flexShrink: 0 }}>
                        <Typography sx={{ fontFamily: "var(--font-manrope)", fontSize: 20, fontWeight: 800, lineHeight: 1.1, color: low ? "warning.dark" : "text.primary", fontVariantNumeric: "tabular-nums" }}>
                          {item.quantity_available}
                        </Typography>
                        <Typography sx={{ fontSize: 11, color: "text.secondary" }}>unidades</Typography>
                      </Box>
                    </Box>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", fontSize: 12, color: "text.secondary" }}>
                      <span>Vence {item.expiry_date ? formatDate(item.expiry_date) : "—"}</span>
                      {expiryChip(item)}
                      {low && <Chip label="Bajo" color="warning" size="small" />}
                      {item.expiry_is_approximate && <Chip label="Fecha aprox." size="small" />}
                      <Box component="span" sx={{ ml: "auto", fontWeight: 600, color: "text.primary" }}>
                        {formatMoney(item.sale_price)}
                      </Box>
                    </Box>
                  </CardActionArea>
                </Card>
              );
            })}
            {visibleInventory.length > mobileLots.length && (
              <Button variant="outlined" onClick={() => setMobileLimit((n) => n + MOBILE_PAGE)}>
                Mostrar más ({visibleInventory.length - mobileLots.length} restantes)
              </Button>
            )}
          </Box>
        ) : (
          <Box sx={{ width: "100%", overflowX: "auto" }}>
            <DataGrid
              slots={{
                noRowsOverlay: () => (
                  <GridEmptyState
                    message="No hay lotes de inventario todavía"
                    actionLabel="Agregar lote"
                    onAction={handleAdd}
                  />
                ),
              }}
              rows={visibleInventory}
              columns={columns}
              getRowId={(row) => row.inventory_id}
              loading={loading}
              autoHeight
              getRowHeight={() => "auto"}
              initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
              pageSizeOptions={[10, 25, 50]}
              disableRowSelectionOnClick
              columnVisibilityModel={{ inventory_id: false }}
              sx={{
                "& .MuiDataGrid-cell:focus": { outline: "none" },
                "& .MuiDataGrid-cell": { py: 1.25, display: "flex", alignItems: "center" },
                "& .MuiDataGrid-overlay": { backgroundColor: "transparent" },
                "--DataGrid-overlayHeight": "220px",
              }}
            />
          </Box>
        )}
      </Card>
      {error && (
        <Typography color="error" mt={2}>
          {error}
        </Typography>
      )}

      {confirmDialog}

      <InventoryForm
        open={openDialog}
        isEditing={isEditing}
        formData={formData}
        products={products}
        areas={areas}
        onClose={() => setOpenDialog(false)}
        onSubmit={handleSubmit}
        onChange={handleFormChange}
      />

      <InventoryDetailDialog
        open={!!detailItem}
        item={detailItem}
        thresholds={thresholds}
        onClose={() => setDetailItem(null)}
        onEdit={(item) => {
          setDetailItem(null);
          handleEdit(item);
        }}
        onTransfer={(item) => {
          setDetailItem(null);
          handleOpenTransfer(item);
        }}
        onEditThresholds={(item) => {
          setDetailItem(null);
          setThresholdItem(item);
        }}
      />

      <TransferDialog
        open={!!transferItem}
        item={transferItem}
        areas={areas}
        onClose={() => setTransferItem(null)}
        onSubmit={handleTransfer}
      />

      <AlertThresholdsDialog
        open={!!thresholdItem}
        item={thresholdItem}
        thresholds={thresholds}
        onClose={() => setThresholdItem(null)}
        onSubmit={handleSaveThresholds}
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


// useSearchParams obliga a un límite de Suspense (mismo patrón que /areas).
export default function InventoryPage() {
  return (
    <Suspense fallback={null}>
      <InventoryContent />
    </Suspense>
  );
}
