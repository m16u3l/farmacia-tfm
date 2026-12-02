"use client";
import { useState, useEffect } from "react";
import {
  Box,
  Button,
  IconButton,
  Typography,
  Card,
  Skeleton,
  Snackbar,
  Alert,
  useMediaQuery,
} from "@mui/material";
import type { Theme } from "@mui/material/styles";
import { DataGrid, GridColDef, GridRenderCellParams } from "@mui/x-data-grid";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import { EmployeeForm } from "@/components/employees/EmployeeForm";
import { Employee, EmployeeFormData } from "@/types/employee";
import { useEmployees } from "@/hooks/useEmployees";
import { PageHeader } from "@/components/layout/PageHeader";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { GridEmptyState } from "@/components/common/GridEmptyState";
import { MobileRecordList } from "@/components/common/MobileRecordList";

function LoadingState() {
  return (
    <Box sx={{ width: "100%", p: 3 }}>
      <Skeleton height={40} sx={{ mb: 2 }} />
      <Skeleton height={400} />
    </Box>
  );
}

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openDialog, setOpenDialog] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [formData, setFormData] = useState<EmployeeFormData>({
    first_name: "",
    last_name: "",
    role: "",
    email: "",
    phone: "",
  });
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success" as "success" | "error",
  });
  const { createEmployee, updateEmployee, deleteEmployee } = useEmployees();
  const { confirm, confirmDialog } = useConfirmDialog();
  const isMobile = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"));

  const fetchEmployees = async () => {
    try {
      const response = await fetch("/api/employees");
      const data = await response.json();
      setEmployees(data);
      setLoading(false);
    } catch {
      setError("Error al cargar los empleados");
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al montar; la regla no distingue el setState posterior al await
    fetchEmployees();
  }, []);

  const handleSubmit = async (data: EmployeeFormData) => {
    try {
      if (isEditing && selectedEmployee) {
        await updateEmployee(selectedEmployee!.employee_id, data);
        setSnackbar({
          open: true,
          message: "Empleado actualizado exitosamente",
          severity: "success",
        });
      } else {
        await createEmployee(data);
        setSnackbar({
          open: true,
          message: "Empleado creado exitosamente",
          severity: "success",
        });
      }
      setOpenDialog(false);
      await fetchEmployees();
    } catch (error) {
      setSnackbar({
        open: true,
        message: `Error: ${(error as Error).message}`,
        severity: "error",
      });
    }
  };

  const handleEdit = (employee: Employee) => {
    setSelectedEmployee(employee);
    setFormData({
      first_name: employee.first_name,
      last_name: employee.last_name,
      role: employee.role || "",
      email: employee.email || "",
      phone: employee.phone || "",
    });
    setIsEditing(true);
    setOpenDialog(true);
  };

  const handleDelete = async (id: number) => {
    const confirmed = await confirm({
      title: "Eliminar empleado",
      message: "¿Está seguro de que desea eliminar este empleado? Esta acción no se puede deshacer.",
    });
    if (confirmed) {
      try {
        await deleteEmployee(id);
        setSnackbar({
          open: true,
          message: "Empleado eliminado exitosamente",
          severity: "success",
        });
        await fetchEmployees();
      } catch (error) {
        setSnackbar({
          open: true,
          message: `Error al eliminar el empleado: ${(error as Error).message}`,
          severity: "error",
        });
      }
    }
  };

  const resetForm = () => {
    setFormData({
      first_name: "",
      last_name: "",
      role: "",
      email: "",
      phone: "",
    });
    setIsEditing(false);
  };

  const handleFormChange = (field: keyof EmployeeFormData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const columns = useEmployeesColumns({
    onEdit: handleEdit,
    onDelete: handleDelete,
  });

  if (loading && !employees.length) {
    return <LoadingState />;
  }

  if (error) {
    return (
      <Typography color="error" mt={2}>
        {error}
      </Typography>
    );
  }

  const openCreate = () => {
    resetForm();
    setOpenDialog(true);
  };

  return (
    <Box sx={{ width: "100%" }}>
      <PageHeader
        title="Empleados"
        subtitle={`${employees.length} personas en la ficha de personal`}
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
            Nuevo empleado
          </Button>
        }
      />
      <Alert severity="info" sx={{ mb: 2, mt: -1 }}>
        Un <b>empleado</b> es la ficha de RR.HH. de la persona (no da acceso al sistema).
        Si además necesita iniciar sesión, crea o edita su cuenta en{" "}
        <b>Usuarios</b> y vincúlala a este empleado desde ahí.
      </Alert>
      {isMobile ? (
        <MobileRecordList
          label="Empleados"
          editLabel="Editar empleado"
          deleteLabel="Eliminar empleado"
          emptyMessage="No hay empleados registrados todavía"
          emptyActionLabel="Nuevo empleado"
          onEmptyAction={openCreate}
          items={employees.map((e) => ({
            id: e.employee_id,
            primary: `${e.first_name} ${e.last_name}`,
            secondary: [e.role, e.phone || e.email].filter(Boolean).join(" · "),
            onEdit: () => handleEdit(e),
            onDelete: () => handleDelete(e.employee_id),
          }))}
        />
      ) : (
        <Card sx={{ overflowX: "auto" }}>
          <DataGrid
            slots={{
              noRowsOverlay: () => (
                <GridEmptyState
                  message="No hay empleados registrados todavía"
                  actionLabel="Nuevo empleado"
                  onAction={openCreate}
                />
              ),
            }}
            rows={employees}
            columns={columns}
            getRowId={(row) => row.employee_id}
            loading={loading}
            autoHeight
            pageSizeOptions={[10, 25, 50]}
            disableRowSelectionOnClick
            columnVisibilityModel={{ employee_id: false }}
            sx={{
              "& .MuiDataGrid-cell:focus": { outline: "none" },
              "& .MuiDataGrid-overlay": { backgroundColor: "transparent" },
              "--DataGrid-overlayHeight": "220px",
            }}
          />
        </Card>
      )}

      {confirmDialog}

      <EmployeeForm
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

function useEmployeesColumns({
  onEdit,
  onDelete,
}: {
  onEdit: (employee: Employee) => void;
  onDelete: (id: number) => void;
}): GridColDef[] {
  const columns: GridColDef[] = [
    { field: "employee_id", headerName: "ID", flex: 0.5, minWidth: 50, maxWidth: 70 },
    { field: "first_name", headerName: "Nombre", flex: 1.5, minWidth: 120 },
    { field: "last_name", headerName: "Apellido", flex: 1.5, minWidth: 120 },
    { field: "email", headerName: "Email", flex: 2, minWidth: 160 },
    { field: "phone", headerName: "Teléfono", flex: 1.5, minWidth: 120 },
    { field: "role", headerName: "Cargo", flex: 1.5, minWidth: 120 },
    {
      field: "actions",
      headerName: "Acciones",
      flex: 0.7,
      minWidth: 120,
      renderCell: (params: GridRenderCellParams) => (
        <Box sx={{ display: "flex", gap: 1 }}>
          <IconButton
            aria-label="Editar empleado"
            onClick={() => onEdit(params.row)}
            color="primary"
            size="small"
          >
            <EditIcon />
          </IconButton>
          <IconButton
            aria-label="Eliminar empleado"
            onClick={() => onDelete(params.row.employee_id)}
            color="error"
            size="small"
          >
            <DeleteIcon />
          </IconButton>
        </Box>
      ),
    },
  ];
  
  return columns;
}
