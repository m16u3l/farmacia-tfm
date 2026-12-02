"use client";

import { ReactNode } from "react";
import { Box, Card, IconButton, Skeleton, Typography } from "@mui/material";
import EditIcon from "@mui/icons-material/EditOutlined";
import DeleteIcon from "@mui/icons-material/DeleteOutlined";
import { GridEmptyState } from "@/components/common/GridEmptyState";

export interface MobileRecord {
  id: number | string;
  primary: ReactNode;
  secondary?: ReactNode;
  // Chips o cifras a la derecha (rol, estado, monto…).
  aside?: ReactNode;
  onEdit?: () => void;
  onDelete?: () => void;
}

interface MobileRecordListProps {
  items: MobileRecord[];
  loading?: boolean;
  label: string;
  editLabel: string;
  deleteLabel: string;
  emptyMessage: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
}

// Versión en tarjetas de las tablas administrativas (proveedores, empleados,
// usuarios, gastos) para pantallas angostas, donde un DataGrid obliga a
// ocultar columnas o a hacer scroll horizontal.
export function MobileRecordList({
  items,
  loading,
  label,
  editLabel,
  deleteLabel,
  emptyMessage,
  emptyActionLabel,
  onEmptyAction,
}: MobileRecordListProps) {
  if (loading) {
    return (
      <Card sx={{ p: 2 }}>
        <Skeleton height={56} />
        <Skeleton height={56} />
        <Skeleton height={56} />
      </Card>
    );
  }

  if (items.length === 0) {
    return (
      <Card sx={{ p: 2 }}>
        <GridEmptyState message={emptyMessage} actionLabel={emptyActionLabel} onAction={onEmptyAction} />
      </Card>
    );
  }

  return (
    <Card component="ul" aria-label={label} sx={{ listStyle: "none", m: 0, p: 0 }}>
      {items.map((item, i) => (
        <Box
          component="li"
          key={item.id}
          sx={{
            minHeight: 64,
            px: 1.75,
            py: 1.25,
            display: "flex",
            alignItems: "center",
            gap: 1.25,
            borderBottom: i < items.length - 1 ? "1px solid #EEF2F1" : "none",
          }}
        >
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontSize: 15, fontWeight: 600 }}>{item.primary}</Typography>
            {item.secondary && (
              <Typography noWrap sx={{ fontSize: 12, color: "text.secondary" }}>
                {item.secondary}
              </Typography>
            )}
          </Box>
          {item.aside && <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 0.5 }}>{item.aside}</Box>}
          {item.onEdit && (
            <IconButton aria-label={editLabel} size="small" onClick={item.onEdit}>
              <EditIcon fontSize="small" />
            </IconButton>
          )}
          {item.onDelete && (
            <IconButton aria-label={deleteLabel} size="small" color="error" onClick={item.onDelete}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          )}
        </Box>
      ))}
    </Card>
  );
}
