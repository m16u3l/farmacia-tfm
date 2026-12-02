"use client";
import { useEffect, useMemo, useState } from "react";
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
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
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
import SearchIcon from "@mui/icons-material/Search";
import MedicationIcon from "@mui/icons-material/MedicationOutlined";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import Link from "next/link";
import { Product, ProductFormData, SaleControl, SALE_CONTROLS, SALE_CONTROL_LABELS } from "@/types/products";
import type { Inventory } from "@/types";
import { ProductForm } from "@/components/products/ProductForm";
import { useProducts } from "@/hooks/useProducts";
import { useConfiguracion } from "@/hooks/useConfiguracion";
import { PageHeader } from "@/components/layout/PageHeader";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { GridEmptyState } from "@/components/common/GridEmptyState";
import { smartSearch } from "@/utils/smartSearch";
import { formatDate } from "@/utils/dateUtils";

const SALE_CONTROL_COLOR: Record<SaleControl, "default" | "info" | "error"> = {
  libre: "default",
  receta: "info",
  controlado: "error",
};

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [searchText, setSearchText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openDialog, setOpenDialog] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<ProductFormData>({
    name: "",
    description: "",
    possible_uses: "",
    additional_info: "",
    laboratory: "",
    active_ingredient: "",
    concentration: "",
    health_registry: "",
    category: "",
    type: "",
    dosage_form: "",
    unit: "",
    barcode: "",
    sale_control: "libre",
    low_stock_threshold: null,
    expiry_alert_days: null,
    status: true
  });
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success" as "success" | "error",
  });

  const { createProduct, updateProduct, deleteProduct } = useProducts();
  const { confirm, confirmDialog } = useConfirmDialog();
  const isMobile = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"));

  const fetchProducts = async () => {
    try {
      const response = await fetch("/api/products");
      const data = await response.json();
      if (!response.ok) {
        setError(typeof data === "object" && data && "error" in data ? String(data.error) : "Error al cargar los productos");
        setProducts([]);
      } else if (Array.isArray(data)) {
        setProducts(data);
      } else {
        setError("Respuesta inesperada del servidor al cargar productos");
        setProducts([]);
      }
      setLoading(false);
    } catch {
      setError("Error al cargar los productos");
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al montar; la regla no distingue el setState posterior al await
    fetchProducts();
  }, []);

  const handleEdit = (product: Product) => {
    setFormData({
      name: product.name ?? "",
      description: product.description ?? "",
      possible_uses: product.possible_uses ?? "",
      additional_info: product.additional_info ?? "",
      laboratory: product.laboratory ?? "",
      active_ingredient: product.active_ingredient ?? "",
      concentration: product.concentration ?? "",
      health_registry: product.health_registry ?? "",
      category: product.category ?? "",
      type: product.type ?? "",
      dosage_form: product.dosage_form ?? "",
      unit: product.unit ?? "",
      barcode: product.barcode ?? "",
      sale_control: product.sale_control ?? "libre",
      low_stock_threshold: product.low_stock_threshold ?? null,
      expiry_alert_days: product.expiry_alert_days ?? null,
      status: product.status
    });
    setIsEditing(true);
    setOpenDialog(true);
  };

  const handleDelete = async (id: number) => {
    const confirmed = await confirm({
      title: "Eliminar producto",
      message: "¿Está seguro de que desea eliminar este producto? Esta acción no se puede deshacer.",
    });
    if (confirmed) {
      try {
        await deleteProduct(id);
        setSnackbar({
          open: true,
          message: "Producto eliminado exitosamente",
          severity: "success",
        });
        await fetchProducts();
      } catch (error) {
        setSnackbar({
          open: true,
          message: `Error al eliminar el producto: ${(error as Error).message}`,
          severity: "error",
        });
      }
    }
  };

  const handleFormChange = (
    field: keyof ProductFormData,
    value: string | number | boolean | null
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (data: ProductFormData) => {
    try {
      if (isEditing) {
        await updateProduct(selectedProduct!.product_id, data);
        setSnackbar({
          open: true,
          message: "Producto actualizado exitosamente",
          severity: "success",
        });
      } else {
        await createProduct(data);
        setSnackbar({
          open: true,
          message: "Producto creado exitosamente",
          severity: "success",
        });
      }
      setOpenDialog(false);
      await fetchProducts();
    } catch (error) {
      setSnackbar({
        open: true,
        message: `Error: ${(error as Error).message}`,
        severity: "error",
      });
    }
  };

  const resetForm = () => {
    setFormData({
      name: "",
      description: "",
      possible_uses: "",
      additional_info: "",
      laboratory: "",
      active_ingredient: "",
      concentration: "",
      health_registry: "",
      category: "",
      type: "",
      dosage_form: "",
      unit: "",
      barcode: "",
      sale_control: "libre",
      low_stock_threshold: null,
      expiry_alert_days: null,
      status: true
    });
    setIsEditing(false);
  };

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);

  const [inventory, setInventory] = useState<Inventory[]>([]);
  const [saleControlFilter, setSaleControlFilter] = useState<SaleControl | "all">("all");
  const { thresholds } = useConfiguracion();
  const isDesktop = useMediaQuery((theme: Theme) => theme.breakpoints.up("md"));

  // Lotes para el stock por producto y el detalle (misma lectura que /inventory).
  useEffect(() => {
    fetch("/api/inventory")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setInventory(Array.isArray(data) ? data : []))
      .catch(() => setInventory([]));
  }, []);

  const stockByProduct = useMemo(() => {
    const totals = new Map<number, number>();
    for (const lot of inventory) {
      totals.set(lot.product_id, (totals.get(lot.product_id) ?? 0) + lot.quantity_available);
    }
    return totals;
  }, [inventory]);

  const visibleProducts = smartSearch(
    saleControlFilter === "all" ? products : products.filter((p) => p.sale_control === saleControlFilter),
    searchText,
    (product) => [
      product.name,
      product.active_ingredient,
      product.laboratory,
      product.barcode,
      product.concentration,
      product.category,
      product.description,
      product.possible_uses,
    ]
  );

  const activeCount = products.filter((p) => p.status).length;
  const productMeta = (p: Product) =>
    [p.active_ingredient, p.concentration, p.dosage_form, p.laboratory].filter(Boolean).join(" · ");

  const openCreate = () => {
    resetForm();
    setOpenDialog(true);
  };

  const openEdit = (product: Product) => {
    setSelectedProduct(product);
    handleEdit(product);
  };

  const columns: GridColDef[] = [
    {
      field: "name",
      headerName: "Producto",
      flex: 2.5,
      minWidth: 220,
      renderCell: (params: GridRenderCellParams) => (
        <Box sx={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{params.value}</Typography>
          <Typography noWrap sx={{ fontSize: 12, color: "text.secondary" }}>
            {productMeta(params.row) || "Sin datos de principio activo"}
          </Typography>
        </Box>
      ),
    },
    {
      field: "sale_control",
      headerName: "Venta",
      flex: 1,
      minWidth: 130,
      renderCell: (params: GridRenderCellParams) => (
        <Chip
          size="small"
          label={SALE_CONTROL_LABELS[params.value as SaleControl] ?? params.value}
          color={SALE_CONTROL_COLOR[params.value as SaleControl] ?? "default"}
        />
      ),
    },
    {
      field: "stock",
      headerName: "Stock",
      flex: 0.7,
      minWidth: 80,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => stockByProduct.get(row.product_id) ?? 0,
      renderCell: (params: GridRenderCellParams) => (
        <Box component="span" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{params.value} u.</Box>
      ),
    },
    {
      field: "status",
      headerName: "Estado",
      flex: 0.8,
      minWidth: 90,
      renderCell: (params: GridRenderCellParams) => (
        <Chip size="small" label={params.value ? "Activo" : "Inactivo"} color={params.value ? "success" : "default"} />
      ),
    },
    {
      field: "actions",
      headerName: "Acciones",
      width: 100,
      sortable: false,
      align: "right",
      headerAlign: "right",
      renderCell: (params: GridRenderCellParams) => (
        <Box sx={{ display: "flex", justifyContent: "flex-end", width: "100%" }}>
          <IconButton
            aria-label="Editar producto"
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              openEdit(params.row);
            }}
          >
            <EditIcon fontSize="small" />
          </IconButton>
          <IconButton
            aria-label="Eliminar producto"
            color="error"
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(params.row.product_id);
            }}
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Box>
      ),
    },
  ];

  const detailLots = detailProduct
    ? inventory
        .filter((lot) => lot.product_id === detailProduct.product_id && lot.quantity_available > 0)
        .sort((a, b) => (a.expiry_date ?? "9999").localeCompare(b.expiry_date ?? "9999"))
    : [];

  const detailField = (label: string, value: React.ReactNode) => (
    <Box>
      <Typography component="dt" sx={{ fontSize: 12, color: "text.secondary" }}>{label}</Typography>
      <Typography component="dd" sx={{ m: 0, mt: 0.25, fontSize: 14, fontWeight: 600 }}>{value}</Typography>
    </Box>
  );

  const detailContent = detailProduct && (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
        <Chip size="small" label={detailProduct.status ? "Activo" : "Inactivo"} color={detailProduct.status ? "success" : "default"} />
        <Chip size="small" label={SALE_CONTROL_LABELS[detailProduct.sale_control ?? "libre"]} color={SALE_CONTROL_COLOR[detailProduct.sale_control ?? "libre"]} />
      </Box>
      {detailProduct.barcode && (
        <Typography sx={{ fontSize: 13, color: "text.secondary", mt: -1 }}>Código {detailProduct.barcode}</Typography>
      )}
      <Box component="dl" sx={{ m: 0, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px 16px" }}>
        {detailField("Principio activo", detailProduct.active_ingredient || "No especificado")}
        {detailField("Concentración", detailProduct.concentration || "No especificada")}
        {detailField("Forma", detailProduct.dosage_form || "No especificada")}
        {detailField("Laboratorio", detailProduct.laboratory || "No especificado")}
        {detailField("Registro sanitario", detailProduct.health_registry || "No especificado")}
        {detailField("Unidad", detailProduct.unit || "No especificada")}
        {detailField(
          "Alerta de stock bajo",
          detailProduct.low_stock_threshold != null
            ? `${detailProduct.low_stock_threshold} u. (propia)`
            : `${thresholds.low_stock_threshold} u. (global)`
        )}
        {detailField(
          "Aviso de vencimiento",
          detailProduct.expiry_alert_days != null
            ? `${detailProduct.expiry_alert_days} días (propio)`
            : `${thresholds.expiry_alert_days} días (global)`
        )}
      </Box>
      {(detailProduct.description || detailProduct.possible_uses || detailProduct.additional_info) && (
        <Box component="dl" sx={{ m: 0, display: "flex", flexDirection: "column", gap: 1.5 }}>
          {detailProduct.description && detailField("Descripción", <Box component="span" sx={{ fontWeight: 400 }}>{detailProduct.description}</Box>)}
          {detailProduct.possible_uses && detailField("Posibles usos", <Box component="span" sx={{ fontWeight: 400 }}>{detailProduct.possible_uses}</Box>)}
          {detailProduct.additional_info && detailField("Información adicional", <Box component="span" sx={{ fontWeight: 400 }}>{detailProduct.additional_info}</Box>)}
        </Box>
      )}
      <Box sx={{ borderTop: "1px solid", borderColor: "#EEF2F1", pt: 1.5, display: "flex", flexDirection: "column", gap: 1.25 }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <Typography variant="h6" component="h3" sx={{ fontSize: 16 }}>Lotes</Typography>
          <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
            Total <Box component="strong" sx={{ color: "text.primary" }}>{stockByProduct.get(detailProduct.product_id) ?? 0} u.</Box>
          </Typography>
        </Box>
        {detailLots.length === 0 && (
          <Typography variant="body2" color="text.secondary">Sin lotes con stock.</Typography>
        )}
        {detailLots.map((lot) => (
          <Box key={lot.inventory_id} sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{lot.batch_number || "Sin lote"}</Typography>
              <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
                {lot.area_full_path || lot.area_name || "Sin ubicación"} · vence {lot.expiry_date ? formatDate(lot.expiry_date) : "—"}
              </Typography>
            </Box>
            <Typography sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{lot.quantity_available}</Typography>
          </Box>
        ))}
        <Typography component={Link} href="/inventory" sx={{ fontSize: 13, fontWeight: 600, color: "primary.main" }}>
          Ver en inventario
        </Typography>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ width: "100%" }}>
      <PageHeader
        title="Productos"
        subtitle={loading ? undefined : `${activeCount} activos · ${products.length - activeCount} inactivos`}
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
            Nuevo producto
          </Button>
        }
      />

      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2.5, alignItems: "flex-start" }}>
        <Card component="section" aria-label="Lista de productos" sx={{ flex: "999 1 520px", minWidth: 0, bgcolor: { xs: "transparent", md: "background.paper" }, border: { xs: "none", md: "1px solid #E1E8E6" } }}>
          <Box sx={{ p: { xs: 0, md: 2 }, mb: { xs: 1.5, md: 0 }, display: "flex", gap: 1.25, flexWrap: "wrap", borderBottom: { xs: "none", md: "1px solid #E1E8E6" } }}>
            <TextField
              size="small"
              placeholder="Nombre, código de barras o principio activo"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              inputProps={{ "aria-label": "Buscar producto" }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
              sx={{ flex: "1 1 240px" }}
            />
            <TextField
              select
              size="small"
              label="Venta"
              value={saleControlFilter}
              onChange={(e) => setSaleControlFilter(e.target.value as SaleControl | "all")}
              sx={{ flex: { xs: "1 1 100%", sm: "0 1 200px" } }}
            >
              <MenuItem value="all">Cualquiera</MenuItem>
              {SALE_CONTROLS.map((control) => (
                <MenuItem key={control} value={control}>
                  {SALE_CONTROL_LABELS[control]}
                </MenuItem>
              ))}
            </TextField>
          </Box>

          {isDesktop ? (
            <DataGrid
              slots={{
                noRowsOverlay: () => (
                  <GridEmptyState
                    message="No hay productos registrados todavía"
                    actionLabel="Nuevo producto"
                    onAction={openCreate}
                  />
                ),
              }}
              rows={visibleProducts}
              columns={columns}
              getRowId={(row) => row.product_id}
              loading={loading}
              autoHeight
              getRowHeight={() => "auto"}
              initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
              pageSizeOptions={[10, 25, 50]}
              disableRowSelectionOnClick
              onRowClick={(params) => setDetailProduct(params.row)}
              getRowClassName={(params) => (params.row.product_id === detailProduct?.product_id ? "row-selected" : "")}
              sx={{
                "& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within": { outline: "none" },
                "& .MuiDataGrid-cell": { py: 1.25, display: "flex", alignItems: "center" },
                "& .MuiDataGrid-row": { cursor: "pointer" },
                "& .row-selected": { bgcolor: "#F0F7F4" },
                "& .MuiDataGrid-overlay": { backgroundColor: "transparent" },
                "--DataGrid-overlayHeight": "220px",
              }}
            />
          ) : (
            <Card>
              {!loading && visibleProducts.length === 0 && (
                <GridEmptyState message="No hay productos que coincidan" actionLabel="Nuevo producto" onAction={openCreate} />
              )}
              {visibleProducts.slice(0, 50).map((product) => (
                <CardActionArea
                  key={product.product_id}
                  onClick={() => setDetailProduct(product)}
                  sx={{ minHeight: 64, px: 1.75, py: 1.25, display: "flex", alignItems: "center", gap: 1.5, borderBottom: "1px solid", borderColor: "#EEF2F1" }}
                >
                  <Box sx={{ width: 38, height: 38, borderRadius: "10px", bgcolor: "#E3F1EC", color: "primary.main", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <MedicationIcon fontSize="small" />
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontSize: 15, fontWeight: 600 }}>{product.name}</Typography>
                    <Typography noWrap sx={{ fontSize: 12, color: "text.secondary" }}>
                      {[productMeta(product), SALE_CONTROL_LABELS[product.sale_control ?? "libre"]].filter(Boolean).join(" · ")}
                    </Typography>
                  </Box>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, color: "text.secondary", whiteSpace: "nowrap" }}>
                    {stockByProduct.get(product.product_id) ?? 0} u.
                  </Typography>
                  <ChevronRightIcon sx={{ color: "#9DB3AD" }} />
                </CardActionArea>
              ))}
              {visibleProducts.length > 50 && (
                <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: "center" }}>
                  Mostrando 50 de {visibleProducts.length}. Usa el buscador para encontrar el resto.
                </Typography>
              )}
            </Card>
          )}
        </Card>

        {isDesktop && (
          <Card component="aside" aria-label="Detalle del producto" sx={{ flex: "1 1 340px", minWidth: 0, p: 2.5, position: "sticky", top: 24 }}>
            {detailProduct ? (
              <>
                <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1, mb: 1.5 }}>
                  <Typography variant="h5" component="h2">{detailProduct.name}</Typography>
                  <IconButton aria-label="Editar producto" onClick={() => openEdit(detailProduct)} sx={{ border: "1px solid #C9D6D2" }}>
                    <EditIcon fontSize="small" />
                  </IconButton>
                </Box>
                {detailContent}
              </>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: "center" }}>
                Elige un producto de la lista para ver su detalle y sus lotes.
              </Typography>
            )}
          </Card>
        )}
      </Box>

      {error && (
        <Typography color="error" mt={2}>
          {error}
        </Typography>
      )}

      {confirmDialog}

      <ProductForm
        open={openDialog}
        isEditing={isEditing}
        formData={formData}
        onClose={() => setOpenDialog(false)}
        onSubmit={handleSubmit}
        onChange={handleFormChange}
      />

      {/* Móvil y tablet: el detalle se abre a pantalla completa */}
      <Dialog
        fullScreen
        open={!isDesktop && detailProduct !== null}
        onClose={() => setDetailProduct(null)}
      >
        <DialogTitle>{detailProduct?.name}</DialogTitle>
        <DialogContent>{detailContent}</DialogContent>
        <DialogActions sx={{ px: 2, pb: 2 }}>
          <Button onClick={() => setDetailProduct(null)}>Cerrar</Button>
          <Button
            variant="contained"
            startIcon={<EditIcon />}
            onClick={() => {
              if (detailProduct) openEdit(detailProduct);
              setDetailProduct(null);
            }}
          >
            Editar
          </Button>
        </DialogActions>
      </Dialog>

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
