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
  useMediaQuery,
} from "@mui/material";
import type { Theme } from "@mui/material/styles";
import { DataGrid, GridColDef, GridRenderCellParams } from "@mui/x-data-grid";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import { Expense, ExpenseFormData, EXPENSE_CATEGORY_LABELS } from "@/types";
import { ExpenseForm } from "@/components/expenses/ExpenseForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { GridEmptyState } from "@/components/common/GridEmptyState";
import { MobileRecordList } from "@/components/common/MobileRecordList";
import { fluidFontSize } from "@/utils/fluidType";
import { formatMoney } from "@/utils/money";

const emptyForm = (): ExpenseFormData => ({
  category: "administrativo",
  amount: "",
  expense_date: new Date().toISOString().slice(0, 10),
  description: "",
  order_id: null,
});

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openDialog, setOpenDialog] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [formData, setFormData] = useState<ExpenseFormData>(emptyForm());
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success" as "success" | "error",
  });
  const { confirm, confirmDialog } = useConfirmDialog();
  const isMobile = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"));

  const fetchExpenses = async () => {
    try {
      const response = await fetch("/api/expenses");
      const data = await response.json();
      setExpenses(data);
      setLoading(false);
    } catch {
      setError("Error al cargar los gastos");
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al montar; la regla no distingue el setState posterior al await
    fetchExpenses();
  }, []);

  const handleAdd = () => {
    setIsEditing(false);
    setSelectedExpense(null);
    setFormData(emptyForm());
    setOpenDialog(true);
  };

  const handleEdit = (expense: Expense) => {
    setIsEditing(true);
    setSelectedExpense(expense);
    setFormData({
      category: expense.category,
      amount: String(expense.amount),
      expense_date: String(expense.expense_date).slice(0, 10),
      description: expense.description || "",
      order_id: expense.order_id,
    });
    setOpenDialog(true);
  };

  const handleDelete = async (id: number) => {
    const confirmed = await confirm({
      title: "Eliminar gasto",
      message: "¿Eliminar este gasto? Esta acción no se puede deshacer.",
    });
    if (confirmed) {
      try {
        const response = await fetch(`/api/expenses/${id}`, {
          method: "DELETE",
        });
        if (response.ok) {
          setSnackbar({
            open: true,
            message: "Gasto eliminado correctamente",
            severity: "success",
          });
          fetchExpenses();
        } else {
          throw new Error("Error al eliminar");
        }
      } catch (error) {
        setSnackbar({
          open: true,
          message: `Error al eliminar el gasto: ${(error as Error).message}`,
          severity: "error",
        });
      }
    }
  };

  const handleFormChange = (field: keyof ExpenseFormData, value: unknown) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (data: ExpenseFormData) => {
    try {
      const url = isEditing && selectedExpense
        ? `/api/expenses/${selectedExpense.expense_id}`
        : "/api/expenses";
      const method = isEditing ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (response.ok) {
        setSnackbar({
          open: true,
          message: isEditing
            ? "Gasto actualizado correctamente"
            : "Gasto registrado correctamente",
          severity: "success",
        });
        setOpenDialog(false);
        fetchExpenses();
      } else {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || "Error en la operación");
      }
    } catch (error) {
      setSnackbar({
        open: true,
        message: `Error: ${(error as Error).message}`,
        severity: "error",
      });
    }
  };

  const columns: GridColDef[] = [
    {
      field: "expense_date",
      headerName: "Fecha",
      flex: 1,
      minWidth: 100,
      renderCell: (params: GridRenderCellParams) => (
        <Typography variant="body2" sx={{ fontSize: fluidFontSize(0.75, 0.875) }}>
          {formatDate(params.value)}
        </Typography>
      ),
    },
    {
      field: "category",
      headerName: "Categoría",
      flex: 1.2,
      minWidth: 130,
      renderCell: (params: GridRenderCellParams) => (
        <Chip
          label={EXPENSE_CATEGORY_LABELS[params.value as Expense["category"]] || params.value}
          color={params.value === "orden_compra" ? "info" : "default"}
          size="small"
          sx={{ fontSize: fluidFontSize(0.6, 0.75) }}
        />
      ),
    },
    {
      field: "description",
      headerName: "Descripción",
      flex: 2.5,
      minWidth: 180,
      renderCell: (params: GridRenderCellParams) => {
        const expense = params.row as Expense;
        return (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ fontSize: fluidFontSize(0.75, 0.875), whiteSpace: "normal" }}
          >
            {expense.description ||
              (expense.order_products ? `Compra: ${expense.order_products}` : "—")}
          </Typography>
        );
      },
    },
    {
      field: "amount",
      headerName: "Monto",
      flex: 1,
      minWidth: 100,
      renderCell: (params: GridRenderCellParams) => (
        <Typography
          variant="body2"
          sx={{
            fontSize: fluidFontSize(0.75, 0.875),
            fontWeight: "bold",
            color: "primary.main",
          }}
        >
          {formatMoney(params.value)}
        </Typography>
      ),
    },
    {
      field: "actions",
      headerName: "Acciones",
      width: 110,
      sortable: false,
      renderCell: (params: GridRenderCellParams) => (
        <Box>
          <IconButton
            aria-label="Editar gasto"
            size="small"
            onClick={() => handleEdit(params.row)}
            color="primary"
          >
            <EditIcon />
          </IconButton>
          <IconButton
            aria-label="Eliminar gasto"
            size="small"
            onClick={() => handleDelete(params.row.expense_id)}
            color="error"
          >
            <DeleteIcon />
          </IconButton>
        </Box>
      ),
    },
  ];

  const totalShown = expenses.reduce((sum, e) => sum + Number(e.amount), 0);

  return (
    <Box sx={{ width: "100%" }}>
      <PageHeader
        title="Gastos"
        subtitle="Gastos administrativos y de compras"
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleAdd}>
            Registrar gasto
          </Button>
        }
      />

      <Card sx={{ p: 2, mb: 2, mt: -1, display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 1 }}>
        <Typography color="text.secondary">Total de gastos</Typography>
        <Typography sx={{ fontFamily: "var(--font-manrope)", fontSize: 26, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>
          {formatMoney(totalShown)}
        </Typography>
      </Card>

      {isMobile ? (
        <MobileRecordList
          label="Gastos"
          loading={loading}
          editLabel="Editar gasto"
          deleteLabel="Eliminar gasto"
          emptyMessage="No hay gastos registrados todavía"
          emptyActionLabel="Registrar gasto"
          onEmptyAction={handleAdd}
          items={expenses.map((e) => ({
            id: e.expense_id,
            primary: e.description || (e.order_products ? `Compra: ${e.order_products}` : EXPENSE_CATEGORY_LABELS[e.category]),
            secondary: `${formatDate(e.expense_date)} · ${EXPENSE_CATEGORY_LABELS[e.category]}`,
            aside: (
              <Typography sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{formatMoney(e.amount)}</Typography>
            ),
            onEdit: () => handleEdit(e),
            onDelete: () => handleDelete(e.expense_id),
          }))}
        />
      ) : (
        <Card sx={{ overflowX: "auto" }}>
          <DataGrid
            slots={{
              noRowsOverlay: () => (
                <GridEmptyState
                  message="No hay gastos registrados todavía"
                  actionLabel="Registrar gasto"
                  onAction={handleAdd}
                />
              ),
            }}
            rows={expenses}
            columns={columns}
            getRowId={(row) => row.expense_id}
            loading={loading}
            autoHeight
            getRowHeight={() => "auto"}
            pageSizeOptions={[10, 25, 50]}
            disableRowSelectionOnClick
            sx={{
              "& .MuiDataGrid-cell:focus": { outline: "none" },
              "& .MuiDataGrid-overlay": { backgroundColor: "transparent" },
              "--DataGrid-overlayHeight": "220px",
              "& .MuiDataGrid-cell": { py: 1.25, display: "flex", alignItems: "center" },
            }}
          />
        </Card>
      )}

      {error && (
        <Typography color="error" mt={2}>
          {error}
        </Typography>
      )}

      {confirmDialog}

      <ExpenseForm
        open={openDialog}
        isEditing={isEditing}
        formData={formData}
        onClose={() => setOpenDialog(false)}
        onSubmit={handleSubmit}
        onChange={handleFormChange}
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
