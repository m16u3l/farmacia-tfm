"use client";
import { formatDate } from "@/utils/dateUtils";
import { useEffect, useState } from "react";
import {
  Box,
  Typography,
  Card,
  Button,
  IconButton,
  Snackbar,
  Alert,
  Chip,
  Tabs,
  Tab,
  Tooltip,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/EditOutlined";
import DeleteIcon from "@mui/icons-material/DeleteOutlined";
import CheckCircleIcon from "@mui/icons-material/CheckCircleOutline";
import { Order, OrderFormData, OrderStatus, ExpenseFormData } from "@/types";
import { OrderForm } from "@/components/orders/OrderForm";
import { ExpenseForm } from "@/components/expenses/ExpenseForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { GridEmptyState } from "@/components/common/GridEmptyState";
import { useCurrentUser } from "@/hooks/useCurrentUser";

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pendiente: "Pendiente",
  comprado: "Comprado",
  descartado: "Descartado",
};

const ORDER_STATUS_COLOR: Record<OrderStatus, "warning" | "success" | "default"> = {
  pendiente: "warning",
  comprado: "success",
  descartado: "default",
};

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openDialog, setOpenDialog] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [formData, setFormData] = useState<OrderFormData>({
    product_ids: [],
    note: "",
  });
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success" as "success" | "error",
  });
  const { confirm, confirmDialog } = useConfirmDialog();
  const { user } = useCurrentUser();
  const isAdmin = user?.role === "admin";
  // Gasto opcional ofrecido al admin al marcar una solicitud como comprada
  const [expenseFormOpen, setExpenseFormOpen] = useState(false);
  const [expenseFormData, setExpenseFormData] = useState<ExpenseFormData>({
    category: "orden_compra",
    amount: "",
    expense_date: new Date().toISOString().slice(0, 10),
    description: "",
    order_id: null,
  });

  const fetchOrders = async () => {
    try {
      const response = await fetch("/api/orders");
      const data = await response.json();
      setOrders(data);
      setLoading(false);
    } catch {
      setError("Error al cargar las órdenes");
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al montar; la regla no distingue el setState posterior al await
    fetchOrders();
  }, []);

  const handleAdd = () => {
    setIsEditing(false);
    setSelectedOrder(null);
    setFormData({ product_ids: [], note: "" });
    setOpenDialog(true);
  };

  const handleEdit = (order: Order) => {
    setIsEditing(true);
    setSelectedOrder(order);
    setFormData({
      product_ids: order.products.map((p) => p.product_id),
      note: order.note || "",
    });
    setOpenDialog(true);
  };

  const handleStatusChange = async (order: Order, status: OrderStatus) => {
    const confirmed = await confirm({
      title: status === "comprado" ? "Marcar como comprado" : "Descartar solicitud",
      message:
        status === "comprado"
          ? "¿Marcar esta solicitud como comprada?"
          : "¿Descartar esta solicitud? Quedará en el historial como descartada.",
      confirmLabel: status === "comprado" ? "Comprado" : "Descartar",
    });
    if (!confirmed) return;
    try {
      const response = await fetch(`/api/orders/${order.order_id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) throw new Error("Error al actualizar");
      setSnackbar({
        open: true,
        message:
          status === "comprado"
            ? "Solicitud marcada como comprada"
            : "Solicitud descartada",
        severity: "success",
      });
      fetchOrders();
      // Al comprar, el admin puede registrar de una vez el gasto real de la compra
      if (status === "comprado" && isAdmin) {
        setExpenseFormData({
          category: "orden_compra",
          amount: "",
          expense_date: new Date().toISOString().slice(0, 10),
          description: `Compra: ${order.products.map((p) => p.name).join(", ")}`,
          order_id: order.order_id,
        });
        setExpenseFormOpen(true);
      }
    } catch (error) {
      setSnackbar({
        open: true,
        message: `Error al actualizar la solicitud: ${(error as Error).message}`,
        severity: "error",
      });
    }
  };

  const handleDelete = async (id: number) => {
    const confirmed = await confirm({
      title: "Eliminar solicitud",
      message: "¿Eliminar esta solicitud de compra? Esta acción no se puede deshacer.",
    });
    if (confirmed) {
      try {
        const response = await fetch(`/api/orders/${id}`, {
          method: "DELETE",
        });

        if (response.ok) {
          setSnackbar({
            open: true,
            message: "Solicitud eliminada correctamente",
            severity: "success",
          });
          fetchOrders();
        } else {
          throw new Error("Error al eliminar");
        }
      } catch (error) {
        setSnackbar({
          open: true,
          message: `Error al eliminar la solicitud: ${(error as Error).message}`,
          severity: "error",
        });
      }
    }
  };

  const handleFormChange = (field: keyof OrderFormData, value: unknown) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (data: OrderFormData) => {
    try {
      if (data.product_ids.length === 0) {
        setSnackbar({
          open: true,
          message: "Selecciona al menos un producto faltante",
          severity: "error",
        });
        return;
      }

      const url = isEditing && selectedOrder
        ? `/api/orders/${selectedOrder.order_id}`
        : "/api/orders";

      const method = isEditing ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });

      if (response.ok) {
        setSnackbar({
          open: true,
          message: isEditing
            ? "Solicitud actualizada correctamente"
            : "Solicitud registrada correctamente",
          severity: "success",
        });
        setOpenDialog(false);
        fetchOrders();
      } else {
        throw new Error("Error en la operación");
      }
    } catch (error) {
      setSnackbar({
        open: true,
        message: `Error: ${(error as Error).message}`,
        severity: "error",
      });
    }
  };

  const [statusTab, setStatusTab] = useState<OrderStatus>("pendiente");
  const countByStatus = (status: OrderStatus) => orders.filter((o) => o.status === status).length;
  const visibleOrders = orders.filter((o) => o.status === statusTab);

  return (
    <Box sx={{ width: "100%" }}>
      <PageHeader
        title="Reposición"
        subtitle="Productos que faltan y hay que comprar"
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleAdd}>
            Reportar faltante
          </Button>
        }
      />

      <Tabs
        value={statusTab}
        onChange={(_, value) => setStatusTab(value)}
        variant="scrollable"
        scrollButtons={false}
        aria-label="Estado de las solicitudes"
        sx={{ mt: -1, mb: 2.5 }}
      >
        <Tab value="pendiente" label={`Pendientes · ${countByStatus("pendiente")}`} />
        <Tab value="comprado" label="Comprados" />
        <Tab value="descartado" label="Descartados" />
      </Tabs>

      {!loading && visibleOrders.length === 0 && (
        <Card sx={{ p: 2 }}>
          <GridEmptyState
            message={statusTab === "pendiente" ? "No hay productos faltantes por comprar" : "No hay solicitudes en este estado"}
            actionLabel="Reportar faltante"
            onAction={handleAdd}
          />
        </Card>
      )}

      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 340px), 1fr))", gap: 2 }}>
        {visibleOrders.map((order) => {
          const isPending = order.status === "pendiente";
          const uniqueProducts = Array.from(new Map(order.products.map((p) => [p.product_id, p])).values());
          return (
            <Card component="article" key={order.order_id} sx={{ p: { xs: 1.75, md: 2.25 }, display: "flex", flexDirection: "column", gap: 1.5 }}>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1 }}>
                <Typography sx={{ fontSize: 13, color: "text.secondary" }}>{formatDate(order.order_date)}</Typography>
                <Chip label={ORDER_STATUS_LABELS[order.status]} color={ORDER_STATUS_COLOR[order.status]} size="small" />
              </Box>
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                {uniqueProducts.map((p) => (
                  <Box
                    key={p.product_id}
                    component="span"
                    sx={{ fontSize: 13, fontWeight: 600, px: 1.25, py: 0.75, borderRadius: 2, bgcolor: "background.default", border: "1px solid", borderColor: "divider" }}
                  >
                    {p.name}
                  </Box>
                ))}
              </Box>
              {order.note && (
                <Typography sx={{ fontSize: 14, color: "#3E4F4A", lineHeight: 1.45 }}>{order.note}</Typography>
              )}
              <Box sx={{ display: "flex", gap: 1, alignItems: "center", pt: 1.25, mt: "auto", borderTop: "1px solid", borderColor: "#EEF2F1" }}>
                {isPending && (
                  <>
                    <Button
                      variant="contained"
                      size="small"
                      startIcon={<CheckCircleIcon />}
                      onClick={() => handleStatusChange(order, "comprado")}
                      sx={{ flex: { xs: 1, sm: "0 0 auto" } }}
                    >
                      <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>Marcar como comprado</Box>
                      <Box component="span" sx={{ display: { sm: "none" } }}>Comprado</Box>
                    </Button>
                    <Button
                      variant="outlined"
                      size="small"
                      onClick={() => handleStatusChange(order, "descartado")}
                      sx={{ flex: { xs: 1, sm: "0 0 auto" } }}
                    >
                      Descartar
                    </Button>
                    <Tooltip title="Editar">
                      <IconButton aria-label="Editar solicitud" size="small" onClick={() => handleEdit(order)} sx={{ ml: "auto" }}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </>
                )}
                <Tooltip title="Eliminar">
                  <IconButton
                    aria-label="Eliminar solicitud"
                    size="small"
                    color="error"
                    onClick={() => handleDelete(order.order_id)}
                    sx={{ ml: isPending ? 0 : "auto" }}
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            </Card>
          );
        })}
      </Box>

      {error && (
        <Typography color="error" mt={2}>
          {error}
        </Typography>
      )}

      {confirmDialog}

      <OrderForm
        open={openDialog}
        isEditing={isEditing}
        formData={formData}
        onClose={() => setOpenDialog(false)}
        onSubmit={handleSubmit}
        onChange={handleFormChange}
      />

      <ExpenseForm
        open={expenseFormOpen}
        isEditing={false}
        formData={expenseFormData}
        onClose={() => setExpenseFormOpen(false)}
        onSubmit={async (data) => {
          try {
            const response = await fetch("/api/expenses", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(data),
            });
            if (!response.ok) {
              const body = await response.json().catch(() => null);
              throw new Error(body?.error || "Error al registrar el gasto");
            }
            setExpenseFormOpen(false);
            setSnackbar({
              open: true,
              message: "Gasto de la compra registrado",
              severity: "success",
            });
          } catch (error) {
            setSnackbar({
              open: true,
              message: `Error: ${(error as Error).message}`,
              severity: "error",
            });
          }
        }}
        onChange={(field, value) =>
          setExpenseFormData((prev) => ({ ...prev, [field]: value }))
        }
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
