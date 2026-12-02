"use client";

import { useState, useEffect } from "react";
import {
  Box,
  Button,
  Card,
  IconButton,
  Typography,
  Skeleton,
  Snackbar,
  useMediaQuery,
} from "@mui/material";
import type { Theme } from "@mui/material/styles";
import { DataGrid, GridColDef, GridRenderCellParams } from "@mui/x-data-grid";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import { UserForm } from "@/components/users/UserForm";
import { User, UserFormData } from "@/types/user";
import { Employee } from "@/types/employee";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useUsers } from "@/hooks/useUsers";
import { PageHeader } from "@/components/layout/PageHeader";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { GridEmptyState } from "@/components/common/GridEmptyState";
import { MobileRecordList } from "@/components/common/MobileRecordList";
import Chip from "@mui/material/Chip";
import Alert from "@mui/material/Alert";
import { ROLE_LABELS, type UserRole } from "@/lib/permissions";

const ROLE_CHIP_COLOR: Record<UserRole, "info" | "success" | "default"> = {
  admin: "info",
  farmaceutico: "success",
  cajero: "default",
};

function LoadingState() {
  return (
    <Box sx={{ width: "100%", p: 3 }}>
      <Skeleton height={40} sx={{ mb: 2 }} />
      <Skeleton height={400} />
    </Box>
  );
}

export default function UsersPage() {
  const {
    users,
    isLoading,
    error,
    fetchUsers,
    saveUsuario,
    deleteUsuario,
  } = useUsers();
  const { confirm, confirmDialog } = useConfirmDialog();
  const isMobile = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"));
  const [openDialog, setOpenDialog] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [formData, setFormData] = useState<UserFormData>({
    first_name: "",
    last_name: "",
    email: "",
    role: "cajero",
    is_active: true,
    employee_id: null,
  });

  const fetchEmployees = async () => {
    try {
      const response = await fetch("/api/employees");
      const data = await response.json();
      if (response.ok && Array.isArray(data)) setEmployees(data);
    } catch (error) {
      console.error("Error al cargar empleados:", error);
    }
  };

  useEffect(() => {
    fetchUsers();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al montar; la regla no distingue el setState posterior al await
    fetchEmployees();
  }, [fetchUsers]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveUsuario(formData, isEditing);
      setOpenDialog(false);
      resetForm();
    } catch (err) {
      setActionError((err as Error).message);
    }
  };

  const handleEdit = (usuario: User) => {
    setFormData({ ...usuario, password: "" });
    setIsEditing(true);
    setOpenDialog(true);
  };

  const handleDelete = async (id: number) => {
    const confirmed = await confirm({
      title: "Eliminar usuario",
      message: "¿Está seguro de eliminar este usuario? Perderá el acceso al sistema.",
    });
    if (confirmed) {
      try {
        await deleteUsuario(id);
      } catch (err) {
        setActionError((err as Error).message);
      }
    }
  };

  const resetForm = () => {
    setFormData({
      first_name: "",
      last_name: "",
      email: "",
      role: "cajero",
      is_active: true,
      employee_id: null,
    });
    setIsEditing(false);
  };

  const handleFormChange = (
    field: keyof UserFormData,
    value: string | boolean | number | null
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const columns = useUsersColumns({
    onEdit: handleEdit,
    onDelete: handleDelete,
  });

  if (error) {
    return <ErrorBoundary error={error} reset={fetchUsers} />;
  }

  if (isLoading && !users.length) {
    return <LoadingState />;
  }

  const openCreate = () => {
    resetForm();
    setOpenDialog(true);
  };

  return (
    <Box sx={{ width: "100%" }}>
      <PageHeader
        title="Usuarios"
        subtitle={`${users.length} cuentas con acceso al sistema`}
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
            Nuevo usuario
          </Button>
        }
      />

      <Alert severity="info" sx={{ mb: 2, mt: -1 }}>
        Un <b>usuario</b> es la cuenta de acceso al sistema (correo, contraseña, rol). Un{" "}
        <b>empleado</b> es la ficha de RR.HH. de la persona. Vincula ambos al crear el
        usuario si esa persona también está en Empleados — no es obligatorio.
      </Alert>

      {isMobile ? (
        <MobileRecordList
          label="Usuarios"
          editLabel="Editar usuario"
          deleteLabel="Eliminar usuario"
          emptyMessage="No hay usuarios registrados todavía"
          emptyActionLabel="Nuevo usuario"
          onEmptyAction={openCreate}
          items={users.map((u) => ({
            id: u.id,
            primary: `${u.first_name} ${u.last_name}`,
            secondary: u.email,
            aside: (
              <>
                <Chip size="small" label={ROLE_LABELS[u.role]} color={ROLE_CHIP_COLOR[u.role]} />
                <Typography sx={{ fontSize: 11, color: u.is_active ? "success.main" : "error.main" }}>
                  {u.is_active ? "Activa" : "Inactiva"}
                </Typography>
              </>
            ),
            onEdit: () => handleEdit(u),
            onDelete: () => handleDelete(u.id),
          }))}
        />
      ) : (
        <Card sx={{ overflowX: "auto" }}>
          <DataGrid
            slots={{
              noRowsOverlay: () => (
                <GridEmptyState
                  message="No hay usuarios registrados todavía"
                  actionLabel="Nuevo usuario"
                  onAction={openCreate}
                />
              ),
            }}
            rows={users}
            columns={columns}
            getRowId={(row) => row.id}
            initialState={{
              pagination: { paginationModel: { pageSize: 10 } },
            }}
            pageSizeOptions={[10, 25, 50]}
            disableRowSelectionOnClick
            loading={isLoading}
            autoHeight
            columnVisibilityModel={{ id: false }}
            sx={{
              "& .MuiDataGrid-cell:focus": { outline: "none" },
              "& .MuiDataGrid-overlay": { backgroundColor: "transparent" },
            }}
          />
        </Card>
      )}

      {confirmDialog}

      <UserForm
        open={openDialog}
        isEditing={isEditing}
        formData={formData}
        employees={employees}
        onClose={() => setOpenDialog(false)}
        onSubmit={handleSubmit}
        onChange={handleFormChange}
      />

      <Snackbar
        open={actionError !== null}
        autoHideDuration={6000}
        onClose={() => setActionError(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        sx={{ bottom: { xs: 88, md: 24 } }}
      >
        <Alert severity="error" onClose={() => setActionError(null)} variant="filled">
          {actionError}
        </Alert>
      </Snackbar>
    </Box>
  );
}

function useUsersColumns({
  onEdit,
  onDelete,
}: {
  onEdit: (usuario: User) => void;
  onDelete: (id: number) => void;
}): GridColDef[] {
  return [
    {
      field: "id",
      headerName: "ID",
      flex: 0.5,
      minWidth: 90,
    },
    {
      field: "first_name",
      headerName: "Nombre",
      flex: 1,
      minWidth: 130,
    },
    {
      field: "last_name",
      headerName: "Apellidos",
      flex: 1,
      minWidth: 200,
    },
    {
      field: "email",
      headerName: "Correo",
      flex: 1.5,
      minWidth: 200,
    },
    {
      field: "role",
      headerName: "Rol",
      flex: 1,
      minWidth: 130,
      renderCell: (params: GridRenderCellParams) => (
        <Chip
          size="small"
          label={ROLE_LABELS[params.value as UserRole] || params.value}
          color={ROLE_CHIP_COLOR[params.value as UserRole] ?? "default"}
        />
      ),
    },
    {
      field: "is_active",
      headerName: "Estado",
      flex: 0.8,
      minWidth: 110,
      renderCell: (params: GridRenderCellParams) => (
        <Chip
          size="small"
          label={params.value ? "Activo" : "Inactivo"}
          color={params.value ? "success" : "default"}
          variant={params.value ? "filled" : "outlined"}
        />
      ),
    },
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
            aria-label="Editar usuario"
            onClick={() => onEdit(params.row)}
            color="primary"
            size="small"
          >
            <EditIcon />
          </IconButton>
          <IconButton
            aria-label="Eliminar usuario"
            onClick={() => onDelete(params.row.id)}
            color="error"
            size="small"
          >
            <DeleteIcon />
          </IconButton>
        </Box>
      ),
    },
  ];
}
