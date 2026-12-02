"use client";
import { useEffect, useState } from "react";
import {
  Box,
  Typography,
  Card,
  Button,
  IconButton,
  Snackbar,
  Alert,
  useMediaQuery,
} from "@mui/material";
import type { Theme } from "@mui/material/styles";
import { DataGrid, GridColDef, GridRenderCellParams } from "@mui/x-data-grid";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import { Supplier, SupplierFormData } from "@/types";
import { SupplierForm } from "@/components/suppliers/SupplierForm";
import { useSuppliers } from "@/hooks/useSuppliers";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { PageHeader } from "@/components/layout/PageHeader";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { GridEmptyState } from "@/components/common/GridEmptyState";
import { MobileRecordList } from "@/components/common/MobileRecordList";

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openDialog, setOpenDialog] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<SupplierFormData>({
    name: "",
    contact_name: "",
    phone: "",
    email: "",
    address: "",
  });
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success" as "success" | "error",
  });

  const { createSupplier, updateSupplier, deleteSupplier } = useSuppliers();
  const { confirm, confirmDialog } = useConfirmDialog();
  const isMobile = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"));
  const { user } = useCurrentUser();
  // Los proveedores solo puede editarlos un administrador (la API también lo exige).
  const isAdmin = user?.role === "admin";

  const fetchSuppliers = async () => {
    try {
      const response = await fetch("/api/suppliers");
      const data = await response.json();
      setSuppliers(data);
      setLoading(false);
    } catch {
      setError("Error al cargar los proveedores");
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al montar; la regla no distingue el setState posterior al await
    fetchSuppliers();
  }, []);
  
  const handleEdit = (supplier: Supplier) => {
    setFormData({
      name: supplier.name ?? "",
      contact_name: supplier.contact_name ?? "",
      phone: supplier.phone ?? "",
      email: supplier.email ?? "",
      address: supplier.address ?? "",
    });
    setSelectedSupplier(supplier);
    setIsEditing(true);
    setOpenDialog(true);
  };

  const handleDelete = async (id: number) => {
    const confirmed = await confirm({
      title: "Eliminar proveedor",
      message: "¿Está seguro de que desea eliminar este proveedor? Esta acción no se puede deshacer.",
    });
    if (confirmed) {
      try {
        await deleteSupplier(id);
        setSnackbar({
          open: true,
          message: "Proveedor eliminado exitosamente",
          severity: "success",
        });
        await fetchSuppliers();
      } catch (error) {
        setSnackbar({
          open: true,
          message: `Error al eliminar el proveedor: ${(error as Error).message}`,
          severity: "error",
        });
      }
    }
  };

  const handleFormChange = (
    field: keyof SupplierFormData,
    value: string
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (data: SupplierFormData) => {
    try {
      if (isEditing) {
        await updateSupplier(selectedSupplier!.supplier_id, data);
        setSnackbar({
          open: true,
          message: "Proveedor actualizado exitosamente",
          severity: "success",
        });
      } else {
        await createSupplier(data);
        setSnackbar({
          open: true,
          message: "Proveedor creado exitosamente",
          severity: "success",
        });
      }
      setOpenDialog(false);
      await fetchSuppliers();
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
      contact_name: "",
      phone: "",
      email: "",
      address: "",
    });
    setIsEditing(false);
    setSelectedSupplier(null);
  };

  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);

  const columns: GridColDef[] = [
    { field: "supplier_id", headerName: "ID", flex: 0.5, minWidth: 50, maxWidth: 70 },
    { field: "name", headerName: "Nombre", flex: 2, minWidth: 150 },
    { field: "contact_name", headerName: "Contacto", flex: 1.8, minWidth: 140 },
    { field: "phone", headerName: "Teléfono", flex: 1.5, minWidth: 120 },
    { field: "email", headerName: "Email", flex: 2, minWidth: 160 },
    { field: "address", headerName: "Dirección", flex: 2.5, minWidth: 180 },
    {
      field: "actions",
      headerName: "Acciones",
      flex: 0.7,
      minWidth: 120,
      sortable: false,
      filterable: false,
      renderCell: (params: GridRenderCellParams) => (
        <Box sx={{ display: "flex", gap: 1 }}>
          <IconButton
            aria-label="Editar proveedor"
            color="primary"
            size="small"
            onClick={() => {
              handleEdit(params.row);
            }}
          >
            <EditIcon />
          </IconButton>
          <IconButton
            aria-label="Eliminar proveedor"
            color="error"
            size="small"
            onClick={() => handleDelete(params.row.supplier_id)}
          >
            <DeleteIcon />
          </IconButton>
        </Box>
      ),
    },
  ];

  const openCreate = () => {
    resetForm();
    setOpenDialog(true);
  };

  return (
    <Box sx={{ width: "100%" }}>
      <PageHeader
        title="Proveedores"
        subtitle={loading ? "Empresas y contactos que abastecen a la farmacia" : `${suppliers.length} proveedores`}
        action={
          isAdmin ? (
            <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
              Nuevo proveedor
            </Button>
          ) : undefined
        }
      />
      {isMobile ? (
        <MobileRecordList
          label="Proveedores"
          loading={loading}
          editLabel="Editar proveedor"
          deleteLabel="Eliminar proveedor"
          emptyMessage="No hay proveedores registrados todavía"
          emptyActionLabel={isAdmin ? "Nuevo proveedor" : undefined}
          onEmptyAction={isAdmin ? openCreate : undefined}
          items={suppliers.map((s) => ({
            id: s.supplier_id,
            primary: s.name,
            secondary: [s.contact_name, s.phone].filter(Boolean).join(" · ") || s.email,
            onEdit: isAdmin ? () => handleEdit(s) : undefined,
            onDelete: isAdmin ? () => handleDelete(s.supplier_id) : undefined,
          }))}
        />
      ) : (
        <Card sx={{ overflowX: "auto" }}>
          <DataGrid
            slots={{
              noRowsOverlay: () => (
                <GridEmptyState
                  message="No hay proveedores registrados todavía"
                  actionLabel={isAdmin ? "Nuevo proveedor" : undefined}
                  onAction={isAdmin ? openCreate : undefined}
                />
              ),
            }}
            rows={suppliers}
            columns={columns}
            getRowId={(row) => row.supplier_id}
            loading={loading}
            autoHeight
            pageSizeOptions={[10, 25, 50]}
            disableRowSelectionOnClick
            columnVisibilityModel={{ supplier_id: false, ...(isAdmin ? {} : { actions: false }) }}
            sx={{
              "& .MuiDataGrid-cell:focus": { outline: "none" },
              "& .MuiDataGrid-overlay": { backgroundColor: "transparent" },
              "--DataGrid-overlayHeight": "220px",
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

      <SupplierForm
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
