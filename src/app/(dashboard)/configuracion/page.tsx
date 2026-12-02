"use client";

import { useState, useEffect } from "react";
import {
  Box,
  Card,
  TextField,
  Typography,
  Button,
  Alert,
  Snackbar,
  CircularProgress,
} from "@mui/material";
import TrendingDownIcon from "@mui/icons-material/TrendingDown";
import EventBusyIcon from "@mui/icons-material/EventBusyOutlined";
import FactCheckIcon from "@mui/icons-material/FactCheckOutlined";
import { PageHeader } from "@/components/layout/PageHeader";
import { ConfiguracionFormData, DEFAULT_THRESHOLDS } from "@/types/configuracion";

export default function ConfiguracionPage() {
  const [form, setForm] = useState<ConfiguracionFormData>(DEFAULT_THRESHOLDS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [openSnackbar, setOpenSnackbar] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");
  const [severity, setSeverity] = useState<"success" | "error">("success");

  const fetchConfiguracion = async () => {
    try {
      const response = await fetch("/api/configuracion");
      const data = await response.json();
      if (response.ok) {
        setForm({
          low_stock_threshold: data.low_stock_threshold,
          expiry_alert_days: data.expiry_alert_days,
          validation_due_day: data.validation_due_day,
        });
      }
    } catch (error) {
      console.error("Error al cargar configuración:", error);
      setSnackbarMessage("Error al cargar la configuración");
      setSeverity("error");
      setOpenSnackbar(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al montar; la regla no distingue el setState posterior al await
    fetchConfiguracion();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    try {
      const response = await fetch("/api/configuracion", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Error al guardar la configuración");
      }

      setSnackbarMessage("Configuración guardada exitosamente");
      setSeverity("success");
    } catch (error) {
      console.error("Error:", error);
      setSnackbarMessage(
        `Error al guardar la configuración: ${(error as Error).message}`
      );
      setSeverity("error");
    } finally {
      setSaving(false);
      setOpenSnackbar(true);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", p: 3 }}>
        <CircularProgress />
      </Box>
    );
  }

  const settings: {
    key: keyof ConfiguracionFormData;
    label: string;
    help: string;
    unit: string;
    icon: React.ReactNode;
    tone: { bg: string; fg: string };
    min: number;
    max?: number;
  }[] = [
    {
      key: "low_stock_threshold",
      label: "Umbral de bajo stock",
      help: "Un lote con esta cantidad o menos se marca como stock bajo. Cada producto puede tener su propio umbral desde Productos.",
      unit: "unidades",
      icon: <TrendingDownIcon />,
      tone: { bg: "#FDF1DF", fg: "#8A4B06" },
      min: 0,
    },
    {
      key: "expiry_alert_days",
      label: "Días de anticipación para alerta de vencimiento",
      help: "Los lotes que vencen dentro de estos días aparecen como próximos a vencer. Cada lote puede tener los suyos desde Inventario.",
      unit: "días",
      icon: <EventBusyIcon />,
      tone: { bg: "#FCE8E6", fg: "#A8231A" },
      min: 0,
    },
    {
      key: "validation_due_day",
      label: "Día del mes límite para validar el inventario",
      help: "Cada área se cuenta una vez al mes: el día 1 quedan todas pendientes y pasado este día se marcan fuera de plazo.",
      unit: "de cada mes",
      icon: <FactCheckIcon />,
      tone: { bg: "#E3F1EC", fg: "#0B6B58" },
      min: 1,
      max: 28,
    },
  ];

  return (
    <Box sx={{ width: "100%", maxWidth: 820, mx: "auto" }}>
      <PageHeader
        title="Configuración"
        subtitle="Valores por defecto de la farmacia. Cada producto o lote puede tener los suyos."
      />

      <Card component="form" onSubmit={handleSubmit}>
        {settings.map((setting) => (
          <Box
            key={setting.key}
            sx={{ px: { xs: 2, md: 3 }, py: { xs: 2, md: 2.75 }, borderBottom: "1px solid #EEF2F1", display: "flex", flexWrap: "wrap", alignItems: "center", gap: { xs: 1.5, md: 4 } }}
          >
            <Box sx={{ flex: "1 1 340px", display: "flex", gap: 1.75 }}>
              <Box sx={{ width: 40, height: 40, borderRadius: "10px", bgcolor: setting.tone.bg, color: setting.tone.fg, display: { xs: "none", sm: "flex" }, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                {setting.icon}
              </Box>
              <Box>
                <Typography component="label" htmlFor={`config-${setting.key}`} sx={{ display: "block", fontSize: 15, fontWeight: 700 }}>
                  {setting.label}
                </Typography>
                <Typography sx={{ fontSize: 13, color: "text.secondary", lineHeight: 1.45, mt: 0.5 }}>{setting.help}</Typography>
              </Box>
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
              <TextField
                id={`config-${setting.key}`}
                type="number"
                value={form[setting.key]}
                onChange={(e) => setForm((f) => ({ ...f, [setting.key]: Number(e.target.value) }))}
                required
                disabled={saving}
                slotProps={{ htmlInput: { min: setting.min, max: setting.max, inputMode: "numeric", style: { textAlign: "right", fontWeight: 700, fontSize: 18 } } }}
                sx={{ width: 104 }}
              />
              <Typography sx={{ fontSize: 14, color: "text.secondary", minWidth: 80 }}>{setting.unit}</Typography>
            </Box>
          </Box>
        ))}
        <Box sx={{ px: { xs: 2, md: 3 }, py: 2, display: "flex", justifyContent: "flex-end" }}>
          <Button type="submit" variant="contained" disabled={saving} sx={{ width: { xs: "100%", sm: "auto" }, px: 3 }}>
            {saving ? "Guardando..." : "Guardar"}
          </Button>
        </Box>
      </Card>

      <Snackbar
        open={openSnackbar}
        autoHideDuration={6000}
        onClose={() => setOpenSnackbar(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        sx={{ bottom: { xs: 88, md: 24 } }}
      >
        <Alert
          severity={severity}
          onClose={() => setOpenSnackbar(false)}
          variant="filled"
        >
          {snackbarMessage}
        </Alert>
      </Snackbar>
    </Box>
  );
}
