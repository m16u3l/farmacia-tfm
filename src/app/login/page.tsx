"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Box,
  TextField,
  Button,
  Typography,
  Alert,
  InputAdornment,
  IconButton,
} from "@mui/material";
import LocalPharmacyIcon from "@mui/icons-material/LocalPharmacy";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import PointOfSaleIcon from "@mui/icons-material/PointOfSaleOutlined";
import EventBusyIcon from "@mui/icons-material/EventBusyOutlined";
import FactCheckIcon from "@mui/icons-material/FactCheckOutlined";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "No se pudo iniciar sesión");
        setLoading(false);
        return;
      }
      const next = searchParams.get("next") || "/dashboard";
      router.push(next);
      router.refresh();
    } catch {
      setError("Error de conexión. Intenta nuevamente.");
      setLoading(false);
    }
  };

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexWrap: "wrap", bgcolor: "background.default" }}>
      <Box
        component="section"
        sx={{
          flex: "1 1 420px",
          bgcolor: "#0E2A24",
          color: "#CFE3DD",
          px: { xs: 3, md: 7 },
          pt: { xs: 7, md: 6 },
          pb: { xs: 4, md: 6 },
          borderRadius: { xs: "0 0 28px 28px", md: 0 },
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: { xs: 2.5, md: 5 },
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <Box
            sx={{
              width: { xs: 48, md: 42 },
              height: { xs: 48, md: 42 },
              borderRadius: "12px",
              bgcolor: "#2FB592",
              color: "#0E2A24",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <LocalPharmacyIcon sx={{ fontSize: 26 }} />
          </Box>
          <Typography sx={{ fontFamily: "var(--font-manrope)", fontWeight: 800, fontSize: 22, color: "#FFFFFF" }}>
            BioFarm
          </Typography>
        </Box>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5, maxWidth: 460 }}>
          <Typography
            variant="h2"
            component="p"
            sx={{ display: { xs: "none", md: "block" }, color: "#FFFFFF", fontSize: 44, lineHeight: 1.1 }}
          >
            Tu farmacia, del mostrador al depósito.
          </Typography>
          <Typography sx={{ fontSize: { xs: 15, md: 16 }, lineHeight: 1.55 }}>
            Ventas, lotes, vencimientos y validaciones de inventario en un solo panel, para todo el equipo.
          </Typography>
          <Box sx={{ display: { xs: "none", md: "flex" }, flexDirection: "column", gap: 1.5, fontSize: 15 }}>
            {[
              { icon: <PointOfSaleIcon />, text: "Venta rápida que descuenta primero el lote que vence antes" },
              { icon: <EventBusyIcon />, text: "Avisos de vencimiento y stock bajo por lote" },
              { icon: <FactCheckIcon />, text: "Validación mensual del inventario por áreas" },
            ].map((feature) => (
              <Box key={feature.text} sx={{ display: "flex", alignItems: "center", gap: 1.25, "& svg": { fontSize: 20, color: "#2FB592" } }}>
                {feature.icon}
                {feature.text}
              </Box>
            ))}
          </Box>
        </Box>
        <Typography sx={{ display: { xs: "none", md: "block" }, fontSize: 13, color: "#8FB0A7" }}>
          © {new Date().getFullYear()} BioFarm
        </Typography>
      </Box>

      <Box
        component="main"
        sx={{
          flex: "999 1 480px",
          minWidth: 0,
          display: "flex",
          alignItems: { xs: "flex-start", md: "center" },
          justifyContent: "center",
          px: 3,
          py: { xs: 4, md: 6 },
        }}
      >
        <Box
          component="form"
          onSubmit={handleSubmit}
          sx={{ width: "100%", maxWidth: 400, display: "flex", flexDirection: "column", gap: 2.5 }}
        >
          <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
            <Typography variant="h3" component="h1" sx={{ fontSize: { xs: 22, md: 28 } }}>
              Ingresar
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Usa el correo que te dio el administrador de tu farmacia.
            </Typography>
          </Box>

          <TextField
            fullWidth
            label="Correo electrónico"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoFocus
            disabled={loading}
          />
          <TextField
            fullWidth
            label="Contraseña"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            disabled={loading}
            slotProps={{
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setShowPassword((v) => !v)}
                      edge="end"
                      size="small"
                      aria-label={showPassword ? "Ocultar lo escrito" : "Mostrar lo escrito"}
                    >
                      {showPassword ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />

          {error && <Alert severity="error">{error}</Alert>}

          <Button
            type="submit"
            variant="contained"
            fullWidth
            size="large"
            disabled={loading}
            sx={{ minHeight: 48 }}
          >
            {loading ? "Ingresando..." : "Ingresar"}
          </Button>
          <Typography variant="body2" color="text.secondary" sx={{ textAlign: "center", fontSize: 13 }}>
            ¿Olvidaste tu contraseña? Pide al administrador que la restablezca.
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
