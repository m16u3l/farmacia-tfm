"use client";
import { formatDate } from "@/utils/dateUtils";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Box,
  Typography,
  Paper,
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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Link,
} from "@mui/material";
import type { Theme } from "@mui/material/styles";
import { DataGrid, GridColDef, GridRenderCellParams } from "@mui/x-data-grid";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import WarningIcon from "@mui/icons-material/Warning";
import InventoryIconOutlined from "@mui/icons-material/Inventory2Outlined";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import SearchIcon from "@mui/icons-material/Search";
import VisibilityIcon from "@mui/icons-material/Visibility";
import TuneIcon from "@mui/icons-material/Tune";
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
import { fluidFontSize } from "@/utils/fluidType";
import {
  isExpired,
  isAboutToExpire,
  isLowStock,
  resolveExpiryAlertDays,
  resolveLowStockThreshold,
} from "@/utils/stockAlerts";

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
  const [expandedAlert, setExpandedAlert] = useState({ expired: false, lowStock: false, expiring: false });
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

  const ALERT_ROW_LIMIT = 5;

  const renderAlertTable = (items: Inventory[], alertKey: keyof typeof expandedAlert) => {
    const visible = expandedAlert[alertKey] ? items : items.slice(0, ALERT_ROW_LIMIT);
    const moreLink = items.length > ALERT_ROW_LIMIT && (
      <Link
        component="button"
        type="button"
        underline="hover"
        onClick={() => setExpandedAlert((prev) => ({ ...prev, [alertKey]: !prev[alertKey] }))}
        sx={{ fontSize: fluidFontSize(0.7, 0.8), mt: 0.5, display: "inline-block" }}
      >
        {expandedAlert[alertKey] ? "Ver menos" : `Ver los ${items.length - ALERT_ROW_LIMIT} restantes`}
      </Link>
    );

    // En móvil, una tabla de 5 columnas obliga a hacer scroll horizontal dentro
    // de la alerta; en su lugar se muestra cada lote como una tarjeta apilada.
    if (isMobile) {
      return (
        <>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1, maxHeight: 320, overflowY: "auto" }}>
            {visible.map((item) => (
              <Box
                key={item.inventory_id}
                role="button"
                tabIndex={0}
                onClick={() => setDetailItem(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setDetailItem(item);
                  }
                }}
                sx={{
                  p: 1,
                  borderRadius: 1,
                  bgcolor: "background.paper",
                  border: "1px solid",
                  borderColor: "divider",
                  cursor: "pointer",
                }}
              >
                <Typography sx={{ fontWeight: 600, fontSize: fluidFontSize(0.75, 0.85) }}>
                  {item.product_name || getProductName(item.product_id)}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                  Lote: {item.batch_number || "N/A"} · {getItemLocation(item)}
                </Typography>
                <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mt: 0.5 }}>
                  <Typography variant="caption">
                    {item.expiry_date ? formatDate(item.expiry_date) : "-"}
                  </Typography>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                    <Typography variant="caption" sx={{ fontWeight: 600 }}>
                      Cant: {item.quantity_available}
                    </Typography>
                    <IconButton
                      size="small"
                      title="Ajustar alertas de este producto"
                      aria-label="Ajustar alertas de este producto"
                      onClick={(e) => {
                        e.stopPropagation();
                        setThresholdItem(item);
                      }}
                    >
                      <TuneIcon fontSize="small" />
                    </IconButton>
                  </Box>
                </Box>
              </Box>
            ))}
          </Box>
          {moreLink}
        </>
      );
    }

    return (
      <>
        <TableContainer sx={{ maxHeight: 320 }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: "bold", fontSize: fluidFontSize(0.7, 0.8) }}>Producto</TableCell>
                <TableCell sx={{ fontWeight: "bold", fontSize: fluidFontSize(0.7, 0.8) }}>Lote</TableCell>
                <TableCell sx={{ fontWeight: "bold", fontSize: fluidFontSize(0.7, 0.8) }}>Ubicación</TableCell>
                <TableCell sx={{ fontWeight: "bold", fontSize: fluidFontSize(0.7, 0.8) }}>Vencimiento</TableCell>
                <TableCell sx={{ fontWeight: "bold", fontSize: fluidFontSize(0.7, 0.8) }} align="right">Cantidad</TableCell>
                <TableCell sx={{ fontWeight: "bold", fontSize: fluidFontSize(0.7, 0.8) }} align="right">Alertas</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {visible.map((item) => (
                <TableRow
                  key={item.inventory_id}
                  hover
                  onClick={() => setDetailItem(item)}
                  sx={{ cursor: "pointer" }}
                >
                  <TableCell sx={{ fontSize: fluidFontSize(0.7, 0.85) }}>
                    {item.product_name || getProductName(item.product_id)}
                  </TableCell>
                  <TableCell sx={{ fontSize: fluidFontSize(0.7, 0.85) }}>{item.batch_number || "N/A"}</TableCell>
                  <TableCell sx={{ fontSize: fluidFontSize(0.7, 0.85) }}>{getItemLocation(item)}</TableCell>
                  <TableCell sx={{ fontSize: fluidFontSize(0.7, 0.85) }}>
                    {item.expiry_date ? formatDate(item.expiry_date) : "-"}
                  </TableCell>
                  <TableCell sx={{ fontSize: fluidFontSize(0.7, 0.85) }} align="right">
                    {item.quantity_available}
                  </TableCell>
                  <TableCell align="right" sx={{ py: 0 }}>
                    <IconButton
                      size="small"
                      title="Ajustar alertas de este producto"
                      aria-label="Ajustar alertas de este producto"
                      onClick={(e) => {
                        e.stopPropagation();
                        setThresholdItem(item);
                      }}
                    >
                      <TuneIcon fontSize="small" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        {moreLink}
      </>
    );
  };

  const outOfStockCount = areaScopedInventory.filter(item => item.quantity_available === 0).length;
  const filteredInventory = useMemo(
    () => areaScopedInventory.filter((item) => showOutOfStock || item.quantity_available > 0),
    [areaScopedInventory, showOutOfStock]
  );
  // useMemo porque smartSearch recorre además dos campos TEXT largos por lote.
  const visibleInventory = useMemo(
    () =>
      smartSearch(filteredInventory, searchText, (item) => [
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
    [filteredInventory, searchText, getProductName]
  );

  const columns: GridColDef[] = [
    { field: "inventory_id", headerName: "ID", flex: 0.5, minWidth: 50, maxWidth: 70 },
    {
      field: "product_name",
      headerName: "Producto",
      flex: 2,
      minWidth: 150,
      valueGetter: (params) => getProductName(params),
    },
    { 
      field: "batch_number", 
      headerName: "Lote", 
      flex: 1, 
      minWidth: 80,
    },
    {
      field: "expiry_date",
      headerName: "Vencimiento",
      flex: 1.5,
      minWidth: 120,
      renderCell: (params: GridRenderCellParams) => {
        const expired = isExpired(params.value);
        const aboutToExpire = !expired && isItemAboutToExpire(params.row);
        
        return (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
            <Typography 
              variant="body2" 
              sx={{ 
                fontSize: fluidFontSize(0.75, 0.875),
                color: expired ? 'error.main' : 'inherit',
                fontWeight: expired ? 'bold' : 'normal'
              }}
            >
              {params.value ? formatDate(params.value) : "-"}
            </Typography>
            {expired && (
              <Chip
                icon={<WarningIcon />}
                label="VENCIDO"
                color="error"
                size="small"
                sx={{ fontSize: fluidFontSize(0.6, 0.75), fontWeight: 'bold' }}
              />
            )}
            {aboutToExpire && (
              <Chip
                icon={<WarningIcon />}
                label="Próximo"
                color="warning"
                size="small"
                sx={{ fontSize: fluidFontSize(0.6, 0.75) }}
              />
            )}
            {params.row.expiry_is_approximate && (
              <Chip
                label="Fecha aprox."
                variant="outlined"
                size="small"
                sx={{ fontSize: fluidFontSize(0.6, 0.75) }}
              />
            )}
          </Box>
        );
      },
    },
    {
      field: "quantity_available",
      headerName: "Cantidad",
      flex: 1.2,
      minWidth: 100,
      renderCell: (params: GridRenderCellParams) => (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <Typography variant="body2" sx={{ fontSize: fluidFontSize(0.75, 0.875) }}>
            {params.value}
          </Typography>
          {isItemLowStock(params.row) && (
            <Chip
              icon={<WarningIcon />}
              label="Bajo"
              color="warning"
              size="small"
              sx={{ fontSize: fluidFontSize(0.6, 0.75) }}
            />
          )}
        </Box>
      ),
    },
    {
      field: "area_full_path",
      headerName: "Ubicación",
      flex: 1.5,
      minWidth: 160,
      valueGetter: (params, row) => params || row.area_name || "Sin asignar",
    },
    {
      field: "purchase_price",
      headerName: "P. Compra",
      flex: 1,
      minWidth: 80,
      valueFormatter: (params) => `$${params || 0}`,
    },
    {
      field: "sale_price",
      headerName: "P. Venta",
      flex: 1,
      minWidth: 80,
      valueFormatter: (params) => `$${params || 0}`,
    },
    {
      field: "actions",
      headerName: "Acciones",
      width: 200,
      sortable: false,
      renderCell: (params: GridRenderCellParams) => (
        <Box>
          <IconButton
            aria-label="Ver detalle del lote"
            size="small"
            onClick={() => setDetailItem(params.row)}
            color="default"
            title="Ver detalle"
          >
            <VisibilityIcon />
          </IconButton>
          <IconButton
            aria-label="Transferir lote"
            size="small"
            onClick={() => handleOpenTransfer(params.row)}
            color="primary"
            title="Transferir"
          >
            <SwapHorizIcon />
          </IconButton>
          <IconButton
            aria-label="Editar lote"
            size="small"
            onClick={() => handleEdit(params.row)}
            color="primary"
          >
            <EditIcon />
          </IconButton>
          <IconButton
            aria-label="Eliminar lote"
            size="small"
            onClick={() => handleDelete(params.row.inventory_id)}
            color="error"
          >
            <DeleteIcon />
          </IconButton>
        </Box>
      ),
    },
  ];

  return (
    <Box sx={{ width: "100%", height: "100%" }}>
      <Paper sx={{ p: { xs: 2, sm: 3 }, mb: 4 }}>
        <PageHeader
          title="Inventario"
          subtitle="Control de lotes, existencias y vencimientos"
          icon={<InventoryIconOutlined />}
          action={
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={handleAdd}
              sx={{
                fontSize: fluidFontSize(0.75, 0.875),
                width: { xs: "100%", sm: "auto" },
                maxWidth: { xs: "100%", sm: "auto" },
              }}
            >
              Agregar Item
            </Button>
          }
        />

        {/* Alertas de bajo stock y vencimiento */}
        {(expiredItems.length > 0 || lowStockItems.length > 0 || expiringItems.length > 0) && (
          <Box sx={{ mb: 3, display: "flex", flexDirection: "column", gap: 2 }}>
            {expiredItems.length > 0 && (
              <Alert
                severity="error"
                icon={false}
                sx={{
                  fontSize: fluidFontSize(0.75, 0.875),
                  "& .MuiAlert-message": { width: "100%", py: 0 },
                }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: "bold", mb: 1 }}>
                  🚨 Productos VENCIDOS ({expiredItems.length})
                </Typography>
                {renderAlertTable(expiredItems, "expired")}
              </Alert>
            )}

            {lowStockItems.length > 0 && (
              <Alert
                severity="warning"
                icon={false}
                sx={{
                  fontSize: fluidFontSize(0.75, 0.875),
                  "& .MuiAlert-message": { width: "100%", py: 0 }
                }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: "bold", mb: 1 }}>
                  ⚠️ Productos con bajo stock ({lowStockItems.length})
                </Typography>
                {renderAlertTable(lowStockItems, "lowStock")}
              </Alert>
            )}

            {expiringItems.length > 0 && (
              <Alert
                severity="warning"
                icon={false}
                sx={{
                  fontSize: fluidFontSize(0.75, 0.875),
                  "& .MuiAlert-message": { width: "100%", py: 0 }
                }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: "bold", mb: 1 }}>
                  📅 Productos próximos a vencer ({expiringItems.length})
                </Typography>
                {renderAlertTable(expiringItems, "expiring")}
              </Alert>
            )}
          </Box>
        )}

        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            gap: 1.5,
            mb: 1,
            flexWrap: "wrap",
            alignItems: { xs: "stretch", sm: "center" },
          }}
        >
          <TextField
            size="small"
            placeholder="Buscar por nombre, principio activo, uso, lote, código…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            }}
            sx={{ flex: { xs: "1 1 auto", sm: "1 1 220px" }, width: { xs: "100%", sm: "auto" } }}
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
          <FormControlLabel
            control={
              <Switch
                checked={showOutOfStock}
                onChange={(e) => setShowOutOfStock(e.target.checked)}
                size="small"
              />
            }
            label={`Mostrar agotados${outOfStockCount > 0 ? ` (${outOfStockCount})` : ""}`}
            sx={{
              ml: { xs: 0, sm: "auto" },
              "& .MuiFormControlLabel-label": { fontSize: fluidFontSize(0.75, 0.875) },
            }}
          />
        </Box>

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
            pageSizeOptions={[5, 10, 25]}
            disableRowSelectionOnClick
            columnVisibilityModel={
              isMobile
                ? {
                    inventory_id: false,
                    batch_number: false,
                    expiry_date: false,
                    area_full_path: false,
                    purchase_price: false,
                    sale_price: false,
                  }
                : {}
            }
            sx={{
              "& .MuiDataGrid-cell:focus": { outline: "none" },
              "& .MuiDataGrid-columnHeader": {
                backgroundColor: (theme) => theme.palette.primary.light,
                color: "white",
                fontSize: fluidFontSize(0.75, 0.875),
              },
              "& .MuiDataGrid-row:nth-of-type(even)": {
                backgroundColor: (theme) => theme.palette.action.hover,
              },
              "& .MuiDataGrid-overlay": { backgroundColor: "transparent" },
              "--DataGrid-overlayHeight": "220px",
              "& .MuiDataGrid-cell": {
                padding: { xs: '4px', sm: '8px' },
              },
            }}
          />
        </Box>
        {error && (
          <Typography color="error" mt={2}>
            {error}
          </Typography>
        )}
      </Paper>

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
