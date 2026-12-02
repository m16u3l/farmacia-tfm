"use client";
import { formatDate, formatDateTime } from "@/utils/dateUtils";
import { useEffect, useState } from "react";
import {
  Box,
  Typography,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Button,
  TextField,
  Card,
  Alert,
  MenuItem,
  Snackbar,
  ChipProps,
  IconButton,
  Tooltip,
  LinearProgress,
} from "@mui/material";
import DownloadIcon from "@mui/icons-material/Download";
import VerifiedIcon from "@mui/icons-material/Verified";
import EditIcon from "@mui/icons-material/Edit";
import BuildIcon from "@mui/icons-material/Build";
import AddIcon from "@mui/icons-material/Add";
import LocationOffIcon from "@mui/icons-material/LocationOff";
import { AddValidationItemInput, Inventory, InventoryArea, InventoryValidation, InventoryValidationItem, InventoryValidationWithItems, Product, RemoveValidationItemInput, ValidationType, DiscrepancyReason } from "@/types";
import { PageHeader } from "@/components/layout/PageHeader";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { useValidations } from "@/hooks/useValidations";
import { useConfiguracion } from "@/hooks/useConfiguracion";
import { buildAreaOptions } from "@/utils/areaTree";
import {
  isExpired,
  isAboutToExpire,
  isLowStock,
  resolveExpiryAlertDays,
  resolveLowStockThreshold,
} from "@/utils/stockAlerts";
import { VALIDATION_ITEM_STATUS_LABELS, VALIDATION_TYPE_LABELS } from "@/utils/validationLabels";
import { VerifyItemDialog } from "./_components/VerifyItemDialog";
import { RemoveItemDialog } from "./_components/RemoveItemDialog";
import { AddItemDialog } from "./_components/AddItemDialog";
import { HistoryTab } from "./_components/HistoryTab";
import { CoverageTab } from "./_components/CoverageTab";

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel({ children, value, index }: TabPanelProps) {
  return (
    <div role="tabpanel" hidden={value !== index} id={`inv-validation-tabpanel-${index}`}>
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  );
}

export default function InventoryValidationsPage() {
  const [tabValue, setTabValue] = useState(0);
  const [inventory, setInventory] = useState<Inventory[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [areas, setAreas] = useState<InventoryArea[]>([]);
  const [validationType, setValidationType] = useState<ValidationType>("area");
  const [selectedValidationAreaId, setSelectedValidationAreaId] = useState<number | "">("");
  const [activeValidation, setActiveValidation] = useState<InventoryValidationWithItems | null>(null);
  const [reviewValidation, setReviewValidation] = useState<InventoryValidationWithItems | null>(null);
  const [resumeCandidates, setResumeCandidates] = useState<InventoryValidation[]>([]);
  const [openVerifyDialog, setOpenVerifyDialog] = useState(false);
  const [openRemoveDialog, setOpenRemoveDialog] = useState(false);
  const [openAddItemDialog, setOpenAddItemDialog] = useState(false);
  const [currentValidationItem, setCurrentValidationItem] = useState<InventoryValidationItem | null>(null);
  const [applyingAdjustments, setApplyingAdjustments] = useState(false);
  const [itemFilter, setItemFilter] = useState<"pending" | "diff" | "all">("pending");
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success" as "success" | "error" | "info",
  });

  const { error, createSession, addItem, verifyItem, removeItem, completeSession, cancelSession, getAll, getSession, applyAdjustments } = useValidations();
  const { confirm, confirmDialog } = useConfirmDialog();
  const { thresholds } = useConfiguracion();
  const verificationMode = activeValidation !== null;

  const notify = (message: string, severity: "success" | "error" | "info") =>
    setSnackbar({ open: true, message, severity });

  // Reanuda cualquier validación 'in_progress' existente en la BD al montar la
  // página — de lo contrario, recargar o navegar fuera de la página durante una
  // validación activa la deja huérfana (sigue in_progress en la BD, pero la UI
  // pierde todo rastro de ella).
  const resumeInProgressSession = async () => {
    const inProgress = await getAll("in_progress");
    if (inProgress.length === 0) return;
    if (inProgress.length === 1) {
      const session = await getSession(inProgress[0].validation_id);
      if (session) {
        setActiveValidation(session);
        notify(`Se reanudó la validación en progreso iniciada el ${formatDateTime(session.started_at)}.`, "info");
      }
      return;
    }
    // Más de una sesión en progreso solo es posible por datos previos a esta
    // corrección — no elegir una silenciosamente, mostrar todas para que se
    // resuelvan explícitamente.
    setResumeCandidates(inProgress);
  };

  const handleResumeCandidate = async (id: number) => {
    const session = await getSession(id);
    if (!session) {
      notify("Error al reanudar la validación", "error");
      return;
    }
    setActiveValidation(session);
    setResumeCandidates((prev) => prev.filter((s) => s.validation_id !== id));
  };

  const fetchInventory = async () => {
    try {
      const response = await fetch("/api/inventory");
      const data = await response.json();
      if (!response.ok) {
        console.error("Error al cargar inventario:", data);
        setInventory([]);
      } else if (Array.isArray(data)) {
        setInventory(data);
      } else {
        console.error("Respuesta inesperada del servidor al cargar inventario:", data);
        setInventory([]);
      }
    } catch (error) {
      console.error("Error al cargar inventario:", error);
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
    } catch (error) {
      console.error("Error al cargar productos:", error);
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
    } catch (error) {
      console.error("Error al cargar áreas:", error);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al montar; la regla no distingue el setState posterior al await
    fetchInventory();
    fetchProducts();
    fetchAreas();
    resumeInProgressSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al montar
  }, []);

  const getProductName = (productId: number) => {
    const product = products.find(p => p.product_id == productId);
    return product ? product.name : `${productId}`;
  };

  // Etiqueta breadcrumb del área ("Padre › Hija") — los nombres de área solos
  // suelen ser números de estante ("1", "6") y no identifican nada sin su padre.
  const getAreaLabel = (areaId: number | null | undefined, fallback?: string | null) => {
    const parts: string[] = [];
    let current = areas.find((a) => a.area_id === areaId);
    while (current) {
      parts.unshift(current.name);
      const parentId = current.parent_area_id;
      current = parentId ? areas.find((a) => a.area_id === parentId) : undefined;
    }
    return parts.length > 0 ? parts.join(" › ") : fallback || "";
  };

  // Los lotes agotados quedan fuera del panel de estado y de sus alertas: no
  // están en el estante, así que no se cuentan como bajo stock ni vencidos
  // (mismo criterio que los ITEM_FILTERS de /api/inventory-validations).
  const activeInventory = inventory.filter((item) => item.quantity_available > 0);

  // Umbral propio del lote/producto si lo tiene, si no el global de Configuración
  // (misma cascada que los COALESCE de las queries del servidor).
  const expiryDaysOf = (
    lotOwn: number | null | undefined,
    productOwn: number | null | undefined
  ) => resolveExpiryAlertDays(lotOwn, productOwn, thresholds.expiry_alert_days);
  const lowStockThresholdOf = (own: number | null | undefined) =>
    resolveLowStockThreshold(own, thresholds.low_stock_threshold);

  // Estado combinado (vencimiento + stock) a partir de los valores crudos —
  // reutilizado tanto por `inventory` (dashboard) como por los ítems de una
  // sesión de validación (que snapshotean expiry_date/expected_quantity).
  const getStatus = (
    expiryDate: string | null | undefined,
    quantity: number,
    expiryAlertDays: number | null | undefined,
    productExpiryAlertDays: number | null | undefined,
    lowStockThreshold: number | null | undefined
  ) => {
    // Un lote agotado no se evalúa por vencimiento ni por umbral: ya no está en
    // el estante. Antes caía en "BAJO STOCK" porque 0 <= cualquier umbral.
    if (quantity <= 0) return { status: "depleted", label: "AGOTADO", color: "default" };
    if (isExpired(expiryDate)) return { status: "expired", label: "VENCIDO", color: "error" };
    if (isAboutToExpire(expiryDate, expiryDaysOf(expiryAlertDays, productExpiryAlertDays)))
      return { status: "expiring", label: "POR VENCER", color: "warning" };
    if (isLowStock(quantity, lowStockThresholdOf(lowStockThreshold)))
      return { status: "low", label: "BAJO STOCK", color: "warning" };
    return { status: "ok", label: "OK", color: "success" };
  };

  const getInventoryStatus = (item: Inventory) =>
    getStatus(
      item.expiry_date,
      item.quantity_available,
      item.expiry_alert_days,
      item.product_expiry_alert_days,
      item.product_low_stock_threshold
    );

  // "2026-01-27T04:00:00.000Z" -> "2026-01-27", para comparar solo la fecha.
  const toDateOnly = (date: string | null | undefined) => (date ? date.split("T")[0] : null);

  const hasExpiryCorrection = (item: InventoryValidationItem) =>
    !!item.actual_expiry_date && toDateOnly(item.actual_expiry_date) !== toDateOnly(item.expiry_date);

  const handleStartVerification = async () => {
    if (validationType === "area" && !selectedValidationAreaId) {
      notify("Selecciona un área para validar", "error");
      return;
    }

    const session = await createSession({
      type: validationType,
      area_id: validationType === "area" ? Number(selectedValidationAreaId) : undefined,
    });

    if (!session) {
      notify(error || "Error al iniciar la validación", "error");
      return;
    }

    setActiveValidation(session);
    notify(
      `Validación de "${VALIDATION_TYPE_LABELS[validationType]}" iniciada (${session.items.length} ítems). Verifique cada uno.`,
      "info"
    );
  };

  // Inicia una validación de área desde la pestaña Estado y salta a Validar.
  const handleStartAreaValidation = async (areaId: number) => {
    setValidationType("area");
    setSelectedValidationAreaId(areaId);
    setTabValue(0);

    const session = await createSession({ type: "area", area_id: areaId });
    if (!session) {
      notify(error || "Error al iniciar la validación", "error");
      return;
    }

    setActiveValidation(session);
    notify(
      `Validación de "${VALIDATION_TYPE_LABELS.area}" iniciada (${session.items.length} ítems). Verifique cada uno.`,
      "info"
    );
  };

  const handleAddItem = async (data: AddValidationItemInput) => {
    if (!activeValidation) return;

    const newItem = await addItem(activeValidation.validation_id, data);
    if (!newItem) {
      notify(error || "Error al agregar el ítem a la validación", "error");
      return;
    }

    setActiveValidation({
      ...activeValidation,
      items: [...activeValidation.items, newItem],
    });
    setOpenAddItemDialog(false);
    notify(
      data.mode === "create"
        ? `${newItem.product_name || "Ítem"} agregado al inventario y a la validación`
        : `${newItem.product_name || "Ítem"} vinculado a la validación (reubicado a esta área)`,
      "success"
    );
    // El agregado creó un lote o reubicó uno existente — refrescar el listado.
    fetchInventory();
  };

  const handleOpenVerifyDialog = (item: InventoryValidationItem) => {
    setCurrentValidationItem(item);
    setOpenVerifyDialog(true);
  };

  const handleVerifyItem = async (data: {
    actual_quantity: number;
    actual_expiry_date: string | null;
    notes: string;
    discrepancy_reason: DiscrepancyReason | null;
  }) => {
    if (!currentValidationItem || !activeValidation) return;

    const updatedItem = await verifyItem(activeValidation.validation_id, currentValidationItem.validation_item_id, data);

    if (!updatedItem) {
      notify("Error al verificar el ítem", "error");
      return;
    }

    setActiveValidation({
      ...activeValidation,
      items: activeValidation.items.map((i) =>
        i.validation_item_id === updatedItem.validation_item_id ? { ...i, ...updatedItem } : i
      ),
    });

    notify(`${currentValidationItem.product_name || "Ítem"} verificado correctamente`, "success");

    setOpenVerifyDialog(false);
    setCurrentValidationItem(null);
  };

  const handleOpenRemoveDialog = (item: InventoryValidationItem) => {
    setCurrentValidationItem(item);
    setOpenRemoveDialog(true);
  };

  const handleRemoveItem = async (data: RemoveValidationItemInput) => {
    if (!currentValidationItem || !activeValidation) return;

    const updatedItem = await removeItem(
      activeValidation.validation_id,
      currentValidationItem.validation_item_id,
      data
    );

    if (!updatedItem) {
      notify(error || "Error al registrar el resultado", "error");
      return;
    }

    setActiveValidation({
      ...activeValidation,
      items: activeValidation.items.map((i) =>
        i.validation_item_id === updatedItem.validation_item_id ? { ...i, ...updatedItem } : i
      ),
    });

    notify(
      data.outcome === "moved"
        ? `${currentValidationItem.product_name || "Ítem"} reubicado a otra área`
        : `${currentValidationItem.product_name || "Ítem"} marcado como no encontrado`,
      "success"
    );

    setOpenRemoveDialog(false);
    setCurrentValidationItem(null);
    if (data.outcome === "moved") {
      // El lote cambió de área — refrescar el listado de inventario.
      fetchInventory();
    }
  };

  const handleFinishVerification = async () => {
    if (!activeValidation) return;
    const totalItems = activeValidation.items.length;
    const verifiedItems = activeValidation.items.filter((i) => i.status !== "pending").length;

    if (verifiedItems < totalItems) {
      const confirmed = await confirm({
        title: "Finalizar validación incompleta",
        message: `Solo has verificado ${verifiedItems} de ${totalItems} items. ¿Deseas finalizar de todos modos?`,
        confirmLabel: "Finalizar",
        confirmColor: "primary",
      });
      if (!confirmed) {
        return;
      }
    }

    const completed = await completeSession(activeValidation.validation_id);
    if (!completed) {
      notify("Error al finalizar la validación", "error");
      return;
    }

    notify(`Validación completada. ${verifiedItems} items verificados.`, "success");

    // No se limpia directamente: el ajuste de inventario es un paso explícito
    // y separado, revisado antes de escribir en `inventory`.
    setReviewValidation({ ...activeValidation, status: completed.status, completed_at: completed.completed_at });
    setActiveValidation(null);
  };

  const handleCancelVerification = async () => {
    if (!activeValidation) return;
    const verifiedItems = activeValidation.items.filter((i) => i.status !== "pending").length;

    if (verifiedItems > 0) {
      const confirmed = await confirm({
        title: "Cancelar validación",
        message: "¿Deseas cancelar la validación? Se perderán todos los datos.",
        confirmLabel: "Cancelar validación",
      });
      if (!confirmed) {
        return;
      }
    }

    await cancelSession(activeValidation.validation_id);
    setActiveValidation(null);
  };

  const handleApplyAdjustments = async () => {
    if (!reviewValidation) return;
    setApplyingAdjustments(true);
    const result = await applyAdjustments(reviewValidation.validation_id);
    setApplyingAdjustments(false);

    if (!result) {
      notify(error || "Error al aplicar los ajustes de inventario", "error");
      return;
    }

    notify(
      `Ajustes aplicados: ${result.applied.length} lote(s) actualizados${
        result.skipped.length ? `, ${result.skipped.length} omitido(s)` : ""
      }.`,
      "success"
    );
    setReviewValidation(null);
    fetchInventory();
  };

  const handleCloseReviewWithoutAdjusting = () => {
    setReviewValidation(null);
  };

  const handleExportVerification = () => {
    if (!activeValidation) return;
    const csvContent = [
      [
        "Producto",
        "Lote",
        "Cantidad Sistema",
        "Cantidad Real",
        "Diferencia",
        "Vencimiento Sistema",
        "Vencimiento Real",
        "Notas",
        "Estado",
        "Fecha",
      ],
      ...activeValidation.items.map((item) => {
        const difference = (item.actual_quantity ?? 0) - item.expected_quantity;
        return [
          item.product_name || "N/A",
          item.batch_number || "N/A",
          item.expected_quantity,
          item.actual_quantity ?? "N/A",
          item.actual_quantity !== null ? difference : "N/A",
          item.expiry_date ? formatDate(item.expiry_date) : "N/A",
          hasExpiryCorrection(item) ? formatDate(item.actual_expiry_date as string) : "N/A",
          item.notes || "N/A",
          VALIDATION_ITEM_STATUS_LABELS[item.status].label,
          item.verified_at ? formatDateTime(item.verified_at) : "N/A",
        ];
      }),
    ]
      .map((row) => row.join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auditoria-inventario-${
      new Date().toISOString().split("T")[0]
    }.csv`;
    a.click();
  };

  const handleExportInventory = () => {
    const csvContent = [
      ["Producto", "Lote", "Cantidad", "Vencimiento", "Estado"],
      ...activeInventory.map((item) => {
        const status = getInventoryStatus(item);
        return [
          getProductName(item.product_id),
          item.batch_number || "N/A",
          item.quantity_available,
          item.expiry_date
            ? formatDate(item.expiry_date)
            : "N/A",
          status.label,
        ];
      }),
    ]
      .map((row) => row.join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reporte-inventario-${
      new Date().toISOString().split("T")[0]
    }.csv`;
    a.click();
  };

  const inventoryStats = {
    total: activeInventory.length,
    ok: activeInventory.filter((item) => getInventoryStatus(item).status === "ok").length,
    // Low stock should be counted regardless of expiry status
    lowStock: activeInventory.filter((item) =>
      isLowStock(item.quantity_available, lowStockThresholdOf(item.product_low_stock_threshold))
    ).length,
    expiring: activeInventory.filter((item) =>
      isAboutToExpire(
        item.expiry_date,
        expiryDaysOf(item.expiry_alert_days, item.product_expiry_alert_days)
      )
    ).length,
    expired: activeInventory.filter((item) => isExpired(item.expiry_date)).length,
  };

  const discrepancyItems = reviewValidation
    ? reviewValidation.items.filter(
        (i) => i.status === "inconsistent" || i.status === "not_found" || hasExpiryCorrection(i)
      )
    : [];

  const sessionItems = activeValidation?.items ?? [];
  const isDiffItem = (i: InventoryValidationItem) =>
    i.status === "inconsistent" || i.status === "not_found" || hasExpiryCorrection(i);
  const pendingItems = sessionItems.filter((i) => i.status === "pending");
  const diffItems = sessionItems.filter(isDiffItem);
  const doneCount = sessionItems.length - pendingItems.length;
  const listedItems =
    itemFilter === "pending" ? pendingItems : itemFilter === "diff" ? diffItems : sessionItems;
  const nextItem = pendingItems[0] ?? null;

  const sessionSummary = [
    { label: "Verificados", count: sessionItems.filter((i) => i.status === "confirmed").length, dot: "#0B6B58" },
    { label: "Con diferencia", count: sessionItems.filter((i) => i.status === "inconsistent").length, dot: "#C26A0E" },
    { label: "Agregados", count: sessionItems.filter((i) => i.status === "added").length, dot: "#1D4FA3" },
    { label: "Reubicados", count: sessionItems.filter((i) => i.status === "moved").length, dot: "#5B7FC4" },
    { label: "No encontrados", count: sessionItems.filter((i) => i.status === "not_found").length, dot: "#A8231A" },
    { label: "Pendientes", count: pendingItems.length, dot: "#C9D6D2" },
  ];

  const statCards = [
    { label: "Lotes con stock", value: inventoryStats.total, tone: { bg: "#EEF2F1", fg: "#3E4F4A" } },
    { label: "OK", value: inventoryStats.ok, tone: { bg: "#E3F1EC", fg: "#0B6B58" } },
    { label: "Bajo stock", value: inventoryStats.lowStock, tone: { bg: "#FDF1DF", fg: "#8A4B06" } },
    { label: "Por vencer", value: inventoryStats.expiring, tone: { bg: "#FDF1DF", fg: "#8A4B06" } },
    { label: "Vencidos", value: inventoryStats.expired, tone: { bg: "#FCE8E6", fg: "#A8231A" } },
  ];

  return (
    <Box sx={{ width: "100%" }}>
      <PageHeader
        title="Validación"
        subtitle="Conteo físico por área, vencimiento próximo, vencido y bajo stock"
      />

      <Tabs
        value={tabValue}
        onChange={(_, newValue) => setTabValue(newValue)}
        variant="scrollable"
        scrollButtons={false}
        aria-label="Vistas de validación"
        sx={{ mt: -1 }}
      >
        <Tab label="Validar" />
        <Tab label="Estado del mes" />
        <Tab label="Historial" />
      </Tabs>

      <TabPanel value={tabValue} index={0}>
        {resumeCandidates.length > 0 && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            <Typography sx={{ mb: 1 }}>
              Hay {resumeCandidates.length} validaciones en progreso simultáneas. Elige cuál reanudar; las demás
              deberán cancelarse o completarse luego desde el Historial.
            </Typography>
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
              {resumeCandidates.map((s) => (
                <Button
                  key={s.validation_id}
                  size="small"
                  variant="outlined"
                  onClick={() => handleResumeCandidate(s.validation_id)}
                  disabled={verificationMode}
                >
                  Reanudar {VALIDATION_TYPE_LABELS[s.type]}
                  {s.area_id ? ` — ${getAreaLabel(s.area_id, s.area_name)}` : ""} ({formatDate(s.started_at)})
                </Button>
              ))}
            </Box>
          </Alert>
        )}

        {reviewValidation && (
          <Alert severity={discrepancyItems.length > 0 ? "warning" : "success"} sx={{ mb: 2, "& .MuiAlert-message": { width: "100%" } }}>
            <Typography sx={{ mb: 1 }}>
              <strong>Validación completada — revisión de inconsistencias: </strong>
              {discrepancyItems.length > 0
                ? `${discrepancyItems.length} ítem(s) con diferencias respecto al sistema.`
                : "No se encontraron inconsistencias."}
            </Typography>

            {discrepancyItems.length > 0 && (
              <TableContainer sx={{ mb: 2, maxHeight: 300 }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Producto</TableCell>
                      <TableCell>Lote</TableCell>
                      <TableCell>Sistema</TableCell>
                      <TableCell>Real</TableCell>
                      <TableCell>Vencimiento</TableCell>
                      <TableCell>Estado</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {discrepancyItems.map((item) => (
                      <TableRow key={item.validation_item_id}>
                        <TableCell>{item.product_name || "N/A"}</TableCell>
                        <TableCell>{item.batch_number || "N/A"}</TableCell>
                        <TableCell>{item.expected_quantity}</TableCell>
                        <TableCell>{item.actual_quantity ?? "—"}</TableCell>
                        <TableCell>
                          {hasExpiryCorrection(item) ? (
                            <>
                              {formatDate(item.expiry_date as string)} →{" "}
                              <strong>{formatDate(item.actual_expiry_date as string)}</strong>
                            </>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={VALIDATION_ITEM_STATUS_LABELS[item.status].label}
                            color={VALIDATION_ITEM_STATUS_LABELS[item.status].color}
                            size="small"
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
              {discrepancyItems.length > 0 && (
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<BuildIcon />}
                  onClick={handleApplyAdjustments}
                  disabled={applyingAdjustments}
                >
                  Aplicar ajustes al inventario
                </Button>
              )}
              <Button
                size="small"
                component="a"
                href={`/api/inventory-validations/${reviewValidation.validation_id}/export/excel`}
                startIcon={<DownloadIcon />}
              >
                Excel
              </Button>
              <Button
                size="small"
                component="a"
                href={`/api/inventory-validations/${reviewValidation.validation_id}/export/pdf`}
                startIcon={<DownloadIcon />}
              >
                PDF
              </Button>
              <Button size="small" variant="text" onClick={handleCloseReviewWithoutAdjusting}>
                Cerrar sin ajustar
              </Button>
            </Box>
          </Alert>
        )}

        {!verificationMode && (
          <>
            <Card sx={{ p: { xs: 2, md: 2.5 }, mb: 2.5 }}>
              <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
                Iniciar una validación
              </Typography>
              <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "flex-end" }}>
                <TextField
                  select
                  label="Tipo de validación"
                  size="small"
                  value={validationType}
                  onChange={(e) => setValidationType(e.target.value as ValidationType)}
                  sx={{ minWidth: 200, flex: { xs: "1 1 100%", sm: "0 1 auto" } }}
                >
                  {(Object.keys(VALIDATION_TYPE_LABELS) as ValidationType[]).map((type) => (
                    <MenuItem key={type} value={type}>
                      {VALIDATION_TYPE_LABELS[type]}
                    </MenuItem>
                  ))}
                </TextField>
                {validationType === "area" && (
                  <TextField
                    select
                    label="Área"
                    size="small"
                    value={selectedValidationAreaId}
                    onChange={(e) => setSelectedValidationAreaId(e.target.value ? Number(e.target.value) : "")}
                    sx={{ minWidth: 240, flex: { xs: "1 1 100%", sm: "0 1 auto" } }}
                  >
                    {buildAreaOptions(areas).map(({ area, depth, label }) => (
                      <MenuItem key={area.area_id} value={area.area_id} sx={{ pl: 2 + depth * 2 }}>
                        {label}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
                <Button
                  variant="contained"
                  startIcon={<VerifiedIcon />}
                  onClick={handleStartVerification}
                  sx={{ flex: { xs: "1 1 100%", sm: "0 0 auto" } }}
                >
                  Iniciar Validación
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<DownloadIcon />}
                  onClick={handleExportInventory}
                  sx={{ ml: { sm: "auto" }, flex: { xs: "1 1 100%", sm: "0 0 auto" } }}
                >
                  Exportar CSV
                </Button>
              </Box>
            </Card>

            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 1.5, mb: 2.5 }}>
              {statCards.map((stat) => (
                <Card key={stat.label} sx={{ p: 2, display: "flex", alignItems: "center", gap: 1.5 }}>
                  <Box sx={{ width: 10, height: 36, borderRadius: 1, bgcolor: stat.tone.bg, border: `2px solid ${stat.tone.fg}` }} />
                  <Box>
                    <Typography sx={{ fontFamily: "var(--font-manrope)", fontSize: 22, fontWeight: 800, lineHeight: 1.1, fontVariantNumeric: "tabular-nums" }}>
                      {stat.value}
                    </Typography>
                    <Typography sx={{ fontSize: 13, color: "text.secondary" }}>{stat.label}</Typography>
                  </Box>
                </Card>
              ))}
            </Box>

            <Card sx={{ overflowX: "auto" }}>
              <Table size="small" sx={{ minWidth: 640 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Producto</TableCell>
                    <TableCell>Lote</TableCell>
                    <TableCell align="right">Cantidad</TableCell>
                    <TableCell>Vencimiento</TableCell>
                    <TableCell>Estado</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {activeInventory.map((item) => {
                    const status = getInventoryStatus(item);
                    const lowStock = isLowStock(
                      item.quantity_available,
                      lowStockThresholdOf(item.product_low_stock_threshold)
                    );
                    return (
                      <TableRow key={item.inventory_id} hover>
                        <TableCell sx={{ fontWeight: 600 }}>{getProductName(item.product_id)}</TableCell>
                        <TableCell>{item.batch_number || "N/A"}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700, color: lowStock ? "warning.dark" : "inherit", fontVariantNumeric: "tabular-nums" }}>
                          {item.quantity_available}
                        </TableCell>
                        <TableCell>{item.expiry_date ? formatDate(item.expiry_date) : "N/A"}</TableCell>
                        <TableCell>
                          <Chip label={status.label} color={status.color as ChipProps["color"]} size="small" />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          </>
        )}

        {verificationMode && activeValidation && (
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2.5, alignItems: "flex-start" }}>
            <Card component="section" aria-label="Ítems a contar" sx={{ flex: "999 1 520px", minWidth: 0 }}>
              <Box sx={{ p: { xs: 2, md: 2.5 }, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 1.5, borderBottom: "1px solid", borderColor: "divider" }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "warning.dark" }}>
                    Validación activa: {VALIDATION_TYPE_LABELS[activeValidation.type]} · iniciada {formatDateTime(activeValidation.started_at)}
                  </Typography>
                  <Typography variant="h5" component="h2" sx={{ fontSize: { xs: 20, md: 22 } }}>
                    {activeValidation.area_id
                      ? getAreaLabel(activeValidation.area_id, activeValidation.area_name)
                      : VALIDATION_TYPE_LABELS[activeValidation.type]}
                  </Typography>
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, minWidth: { xs: "100%", sm: 240 } }}>
                  <LinearProgress
                    variant="determinate"
                    value={sessionItems.length ? (doneCount / sessionItems.length) * 100 : 0}
                    aria-label="Progreso de la validación"
                    sx={{ flex: 1, height: 10, borderRadius: 999, bgcolor: "#E3F1EC" }}
                  />
                  <Typography sx={{ fontSize: 14, fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                    {doneCount} de {sessionItems.length}
                  </Typography>
                </Box>
              </Box>

              {/* Móvil: un ítem a la vez, con botones grandes */}
              {nextItem && (
                <Box sx={{ display: { xs: "flex", md: "none" }, flexDirection: "column", gap: 1.5, m: 2, p: 2, borderRadius: 4, border: "2px solid", borderColor: "primary.main" }}>
                  <Box>
                    <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "primary.main" }}>
                      Siguiente a contar
                    </Typography>
                    <Typography sx={{ fontFamily: "var(--font-manrope)", fontSize: 20, fontWeight: 800 }}>
                      {nextItem.product_name || "N/A"}
                    </Typography>
                    <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
                      Lote {nextItem.batch_number || "N/A"} · vence {nextItem.expiry_date ? formatDate(nextItem.expiry_date) : "N/A"} · esperado {nextItem.expected_quantity}
                    </Typography>
                  </Box>
                  <Button variant="contained" size="large" onClick={() => handleOpenVerifyDialog(nextItem)} sx={{ minHeight: 52 }}>
                    Contar ahora
                  </Button>
                  <Button variant="outlined" startIcon={<LocationOffIcon />} onClick={() => handleOpenRemoveDialog(nextItem)}>
                    No está en esta área
                  </Button>
                </Box>
              )}

              <Box role="group" aria-label="Filtrar ítems" sx={{ px: { xs: 2, md: 2.5 }, py: 1.25, display: "flex", gap: 1, flexWrap: "wrap", borderBottom: "1px solid", borderColor: "#EEF2F1" }}>
                {([
                  { key: "pending", label: `Pendientes ${pendingItems.length}` },
                  { key: "diff", label: `Con diferencia ${diffItems.length}` },
                  { key: "all", label: `Todos ${sessionItems.length}` },
                ] as const).map((f) => (
                  <Chip
                    key={f.key}
                    clickable
                    aria-pressed={itemFilter === f.key}
                    onClick={() => setItemFilter(f.key)}
                    label={f.label}
                    variant={itemFilter === f.key ? "filled" : "outlined"}
                    sx={{
                      height: 34,
                      borderRadius: 999,
                      fontWeight: 600,
                      bgcolor: itemFilter === f.key ? "#0E2A24" : "background.paper",
                      color: itemFilter === f.key ? "#FFFFFF" : "text.primary",
                      borderColor: "#C9D6D2",
                      "&:hover": { bgcolor: itemFilter === f.key ? "#0E2A24" : "#F4F7F6" },
                    }}
                  />
                ))}
              </Box>

              {listedItems.length === 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ p: 3, textAlign: "center" }}>
                  {itemFilter === "pending" ? "No quedan ítems pendientes: ya puedes finalizar." : "No hay ítems en este filtro."}
                </Typography>
              )}

              {listedItems.map((item) => {
                const statusInfo = VALIDATION_ITEM_STATUS_LABELS[item.status];
                const diff = item.actual_quantity !== null ? item.actual_quantity - item.expected_quantity : 0;
                return (
                  <Box
                    key={item.validation_item_id}
                    // En móvil el siguiente pendiente ya se muestra en la tarjeta grande de arriba.
                    sx={{ px: { xs: 2, md: 2.5 }, py: 1.75, display: { xs: item === nextItem ? "none" : "flex", md: "flex" }, flexWrap: "wrap", alignItems: "center", gap: 1.75, borderBottom: "1px solid", borderColor: "#EEF2F1" }}
                  >
                    <Box sx={{ flex: "1 1 220px", minWidth: 0 }}>
                      <Typography sx={{ fontSize: 15, fontWeight: 600 }}>{item.product_name || "N/A"}</Typography>
                      <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
                        Lote {item.batch_number || "N/A"} · vence {item.expiry_date ? formatDate(item.expiry_date) : "N/A"}
                        {hasExpiryCorrection(item) && ` → real ${formatDate(item.actual_expiry_date as string)}`}
                      </Typography>
                    </Box>
                    <Box sx={{ width: 76 }}>
                      <Typography sx={{ fontSize: 11, color: "text.secondary" }}>Esperado</Typography>
                      <Typography sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{item.expected_quantity}</Typography>
                    </Box>
                    <Box sx={{ width: 76 }}>
                      <Typography sx={{ fontSize: 11, color: "text.secondary" }}>Contado</Typography>
                      <Typography sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", color: diff !== 0 ? "warning.dark" : item.actual_quantity === null ? "text.secondary" : "text.primary" }}>
                        {item.actual_quantity ?? "—"}
                        {diff !== 0 && ` (${diff > 0 ? "+" : ""}${diff})`}
                      </Typography>
                    </Box>
                    <Box sx={{ width: { sm: 150 } }}>
                      <Chip label={statusInfo.label} color={statusInfo.color} size="small" />
                    </Box>
                    {/* Un ítem 'added' nace verificado (el lote ya se creó con la
                        cantidad contada) — no se re-verifica desde aquí. */}
                    {item.status !== "added" && (
                      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, ml: { xs: "auto", sm: 0 } }}>
                        <Button
                          variant={item.status !== "pending" ? "outlined" : "contained"}
                          size="small"
                          onClick={() => handleOpenVerifyDialog(item)}
                          startIcon={item.status !== "pending" ? <EditIcon /> : <VerifiedIcon />}
                          sx={{ minHeight: 40 }}
                        >
                          {item.status !== "pending" ? "Editar" : "Verificar"}
                        </Button>
                        <Tooltip title="El producto ya no está en esta área">
                          <IconButton
                            aria-label="No está en esta área"
                            size="small"
                            onClick={() => handleOpenRemoveDialog(item)}
                            sx={{ border: "1px solid #C9D6D2" }}
                          >
                            <LocationOffIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    )}
                  </Box>
                );
              })}
            </Card>

            <Box component="aside" sx={{ flex: "1 1 300px", minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
              <Card sx={{ p: 2.5, display: "flex", flexDirection: "column", gap: 1.25 }}>
                <Typography variant="h6" component="h2">Resumen de la sesión</Typography>
                {sessionSummary
                  .filter((s) => s.count > 0 || s.label === "Pendientes" || s.label === "Verificados")
                  .map((s) => (
                    <Box key={s.label} sx={{ display: "flex", alignItems: "center", gap: 1.25, fontSize: 14 }}>
                      <Box sx={{ width: 10, height: 10, borderRadius: "3px", bgcolor: s.dot }} />
                      <Box component="span" sx={{ flex: 1 }}>{s.label}</Box>
                      <Box component="strong" sx={{ fontVariantNumeric: "tabular-nums" }}>{s.count}</Box>
                    </Box>
                  ))}
                <Box sx={{ display: "flex", flexDirection: "column", gap: 1, pt: 1 }}>
                  {activeValidation.type === "area" && (
                    <Button variant="outlined" startIcon={<AddIcon />} onClick={() => setOpenAddItemDialog(true)}>
                      Agregar ítem encontrado
                    </Button>
                  )}
                  <Button variant="contained" onClick={handleFinishVerification}>
                    Finalizar
                  </Button>
                  <Button variant="outlined" startIcon={<DownloadIcon />} onClick={handleExportVerification}>
                    Exportar para auditar
                  </Button>
                  <Button color="error" onClick={handleCancelVerification}>
                    Cancelar validación
                  </Button>
                </Box>
              </Card>
            </Box>
          </Box>
        )}
      </TabPanel>

      <TabPanel value={tabValue} index={1}>
        <CoverageTab
          areas={areas}
          verificationMode={verificationMode}
          onStartValidation={handleStartAreaValidation}
        />
      </TabPanel>

      <TabPanel value={tabValue} index={2}>
        <HistoryTab areas={areas} onNotify={notify} />
      </TabPanel>

      <VerifyItemDialog
        open={openVerifyDialog}
        item={currentValidationItem}
        onClose={() => setOpenVerifyDialog(false)}
        onSubmit={handleVerifyItem}
      />

      <RemoveItemDialog
        open={openRemoveDialog}
        item={currentValidationItem}
        areas={areas}
        currentAreaId={activeValidation?.area_id}
        onClose={() => setOpenRemoveDialog(false)}
        onSubmit={handleRemoveItem}
      />

      {activeValidation?.type === "area" && (
        <AddItemDialog
          open={openAddItemDialog}
          areaName={activeValidation.area_name || "área en validación"}
          products={products}
          inventory={inventory}
          existingInventoryIds={activeValidation.items
            .map((i) => i.inventory_id)
            .filter((id): id is number => id !== null)}
          onClose={() => setOpenAddItemDialog(false)}
          onSubmit={handleAddItem}
        />
      )}

      {confirmDialog}

      {/* Snackbar para notificaciones */}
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
