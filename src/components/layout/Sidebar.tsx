"use client";

import { useEffect, useState } from "react";
import Drawer from "@mui/material/Drawer";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import Avatar from "@mui/material/Avatar";
import IconButton from "@mui/material/IconButton";

import InventoryIcon from "@mui/icons-material/Inventory2Outlined";
import PointOfSaleIcon from "@mui/icons-material/PointOfSaleOutlined";
import LocalMallIcon from "@mui/icons-material/LocalMallOutlined";
import LocalShippingIcon from "@mui/icons-material/LocalShippingOutlined";
import MedicationIcon from "@mui/icons-material/MedicationOutlined";
import DashboardIcon from "@mui/icons-material/SpaceDashboardOutlined";
import PeopleIcon from "@mui/icons-material/GroupsOutlined";
import BadgeIcon from "@mui/icons-material/BadgeOutlined";
import SettingsIcon from "@mui/icons-material/SettingsOutlined";
import AssessmentIcon from "@mui/icons-material/AssessmentOutlined";
import PaymentsIcon from "@mui/icons-material/PaymentsOutlined";
import AccountTreeIcon from "@mui/icons-material/AccountTreeOutlined";
import FactCheckIcon from "@mui/icons-material/FactCheckOutlined";
import SavingsIcon from "@mui/icons-material/SavingsOutlined";
import LogoutIcon from "@mui/icons-material/LogoutOutlined";
import LocalPharmacyIcon from "@mui/icons-material/LocalPharmacy";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { roleCanAccess, ROLE_LABELS } from "@/lib/permissions";
import { useCurrentUser } from "@/hooks/useCurrentUser";

export const DRAWER_WIDTH = 248;

// Colores de la barra lateral oscura (tablero "Barra lateral" del rediseño).
const NAV = {
  bg: "#0E2A24",
  text: "#CFE3DD",
  muted: "#8FB0A7",
  activeBg: "#1F4E44",
  hoverBg: "#173A33",
  line: "#23463E",
  logo: "#2FB592",
  badgeBg: "#F3B25E",
  badgeFg: "#2A1A04",
};

type BadgeKey = "inventory" | "orders";

// Compartido con el menú móvil "Más" (src/app/(dashboard)/mas/page.tsx).
export const menuGroups: {
  label: string;
  items: { text: string; icon: React.ReactNode; href: string; badge?: BadgeKey }[];
}[] = [
  {
    label: "General",
    items: [{ text: "Inicio", icon: <DashboardIcon />, href: "/dashboard" }],
  },
  {
    label: "Mostrador",
    items: [
      { text: "Ventas", icon: <PointOfSaleIcon />, href: "/sells" },
      { text: "Cierres de caja", icon: <SavingsIcon />, href: "/cash-register-closures" },
    ],
  },
  {
    label: "Inventario",
    items: [
      { text: "Productos", icon: <MedicationIcon />, href: "/products" },
      { text: "Lotes y stock", icon: <InventoryIcon />, href: "/inventory", badge: "inventory" },
      { text: "Áreas", icon: <AccountTreeIcon />, href: "/areas" },
      { text: "Validación", icon: <FactCheckIcon />, href: "/inventory-validations" },
      { text: "Reposición", icon: <LocalMallIcon />, href: "/orders", badge: "orders" },
      { text: "Proveedores", icon: <LocalShippingIcon />, href: "/suppliers" },
    ],
  },
  {
    label: "Administración",
    items: [
      { text: "Reportes", icon: <AssessmentIcon />, href: "/reports" },
      { text: "Gastos", icon: <PaymentsIcon />, href: "/expenses" },
      { text: "Empleados", icon: <BadgeIcon />, href: "/employees" },
      { text: "Usuarios", icon: <PeopleIcon />, href: "/users" },
      { text: "Configuración", icon: <SettingsIcon />, href: "/configuracion" },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useCurrentUser();
  const [badges, setBadges] = useState<Record<BadgeKey, number>>({ inventory: 0, orders: 0 });

  // El layout del panel persiste entre navegaciones: una sola lectura al montar.
  useEffect(() => {
    fetch("/api/dashboard/stats")
      .then((res) => (res.ok ? res.json() : null))
      .then((stats) => {
        if (stats) {
          setBadges({
            inventory: (stats.expired_lots ?? 0) + (stats.expiring_lots ?? 0) + (stats.low_stock_lots ?? 0),
            orders: stats.pending_orders ?? 0,
          });
        }
      })
      .catch(() => {});
  }, []);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const visibleGroups = menuGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => !user || roleCanAccess(user.role, item.href)
      ),
    }))
    .filter((group) => group.items.length > 0);

  const drawerContent = (
    <Box
      component="nav"
      aria-label="Navegación principal"
      sx={{ display: "flex", flexDirection: "column", height: "100%", bgcolor: NAV.bg, color: NAV.text }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, px: 2.5, pt: 2.5, pb: 1.5 }}>
        <Box
          sx={{
            width: 34,
            height: 34,
            borderRadius: "10px",
            bgcolor: NAV.logo,
            color: NAV.bg,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <LocalPharmacyIcon sx={{ fontSize: 22 }} />
        </Box>
        <Box>
          <Typography sx={{ fontFamily: "var(--font-manrope)", fontWeight: 800, fontSize: 17, color: "#FFFFFF", lineHeight: 1.2 }}>
            BioFarm
          </Typography>
          <Typography sx={{ fontSize: 12, color: NAV.muted }}>Panel de gestión</Typography>
        </Box>
      </Box>

      <Box
        sx={{
          flexGrow: 1,
          // minHeight: 0 para que el hijo flexible pueda encogerse y hacer
          // scroll; overflowX oculto porque "auto" en un eje convierte el otro
          // en scrollable y el menú se desplazaba también en horizontal.
          minHeight: 0,
          overflowY: "auto",
          overflowX: "hidden",
          overscrollBehavior: "contain",
          px: 1.75,
          py: 1,
        }}
      >
        {visibleGroups.map((group) => (
          <Box key={group.label} sx={{ mb: 1.5 }}>
            <Typography
              sx={{
                px: 1.25,
                pb: 0.75,
                display: "block",
                color: NAV.muted,
                fontWeight: 700,
                fontSize: 11,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
              }}
            >
              {group.label}
            </Typography>
            <List disablePadding>
              {group.items.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname?.startsWith(item.href + "/"));
                const badge = item.badge ? badges[item.badge] : 0;
                return (
                  <ListItem
                    key={item.text}
                    component={Link}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    sx={{
                      minHeight: { xs: 44, md: 38 },
                      px: 1.25,
                      py: 0,
                      mb: 0.25,
                      borderRadius: "9px",
                      color: active ? "#FFFFFF" : NAV.text,
                      bgcolor: active ? NAV.activeBg : "transparent",
                      "&:hover": { bgcolor: active ? NAV.activeBg : NAV.hoverBg },
                      transition: "background-color 0.15s ease",
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 34, color: "inherit", "& svg": { fontSize: 20 } }}>
                      {item.icon}
                    </ListItemIcon>
                    <ListItemText
                      primary={item.text}
                      sx={{
                        my: 0,
                        "& .MuiListItemText-primary": {
                          fontSize: 14,
                          fontWeight: active ? 600 : 500,
                        },
                      }}
                    />
                    {badge > 0 && (
                      <Box
                        component="span"
                        sx={{
                          minWidth: 20,
                          height: 20,
                          px: 0.75,
                          boxSizing: "border-box",
                          borderRadius: 999,
                          bgcolor: NAV.badgeBg,
                          color: NAV.badgeFg,
                          fontSize: 11,
                          fontWeight: 700,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {badge}
                      </Box>
                    )}
                  </ListItem>
                );
              })}
            </List>
          </Box>
        ))}
      </Box>

      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, mx: 1.75, px: 1.25, py: 1.5, borderTop: `1px solid ${NAV.line}` }}>
        {user && (
          <>
            <Avatar sx={{ bgcolor: NAV.line, color: "#FFFFFF", width: 34, height: 34, fontSize: 13, fontWeight: 700 }}>
              {user.first_name?.[0]}
              {user.last_name?.[0]}
            </Avatar>
            <Box sx={{ minWidth: 0, flexGrow: 1 }}>
              <Typography
                sx={{ fontSize: 13, fontWeight: 600, color: "#FFFFFF", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
              >
                {user.first_name} {user.last_name}
              </Typography>
              <Typography sx={{ fontSize: 12, color: NAV.muted }}>{ROLE_LABELS[user.role]}</Typography>
            </Box>
          </>
        )}
        <IconButton
          onClick={handleLogout}
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
          sx={{ ml: "auto", color: NAV.text, "&:hover": { bgcolor: NAV.hoverBg } }}
        >
          <LogoutIcon fontSize="small" />
        </IconButton>
      </Box>
    </Box>
  );

  // En móvil no hay barra lateral: la reemplazan la barra de pestañas y la página "Más".
  return (
    <Box>
      <Drawer
        variant="permanent"
        sx={{
          display: { xs: "none", md: "block" },
          width: DRAWER_WIDTH,
          flexShrink: 0,
          "& .MuiDrawer-paper": {
            width: DRAWER_WIDTH,
            boxSizing: "border-box",
            overflowX: "hidden",
            bgcolor: NAV.bg,
          },
        }}
      >
        {drawerContent}
      </Drawer>
    </Box>
  );
}
