"use client";

import { BottomNavigation, BottomNavigationAction, Paper } from "@mui/material";
import DashboardIcon from "@mui/icons-material/SpaceDashboardOutlined";
import PointOfSaleIcon from "@mui/icons-material/PointOfSaleOutlined";
import InventoryIcon from "@mui/icons-material/Inventory2Outlined";
import FactCheckIcon from "@mui/icons-material/FactCheckOutlined";
import MenuIcon from "@mui/icons-material/Menu";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { roleCanAccess } from "@/lib/permissions";
import { useCurrentUser } from "@/hooks/useCurrentUser";

export const MOBILE_TAB_BAR_HEIGHT = 64;

const tabs = [
  { label: "Inicio", icon: <DashboardIcon />, href: "/dashboard" },
  { label: "Vender", icon: <PointOfSaleIcon />, href: "/sells" },
  { label: "Inventario", icon: <InventoryIcon />, href: "/inventory" },
  { label: "Validar", icon: <FactCheckIcon />, href: "/inventory-validations" },
];

export function MobileTabBar() {
  const pathname = usePathname();
  const { user } = useCurrentUser();

  const visibleTabs = tabs.filter((tab) => !user || roleCanAccess(user.role, tab.href));
  const active = visibleTabs.find(
    (tab) => pathname === tab.href || pathname?.startsWith(tab.href + "/")
  );

  return (
    <Paper
      component="nav"
      aria-label="Navegación principal"
      square
      sx={{
        display: { xs: "block", md: "none" },
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: (theme) => theme.zIndex.appBar,
        borderTop: "1px solid",
        borderColor: "divider",
        pb: "env(safe-area-inset-bottom)",
      }}
    >
      <BottomNavigation
        showLabels
        value={active?.href ?? "more"}
        sx={{
          height: MOBILE_TAB_BAR_HEIGHT,
          "& .MuiBottomNavigationAction-root": {
            minWidth: 0,
            px: 0.5,
            color: "text.secondary",
            gap: 0.25,
          },
          "& .MuiBottomNavigationAction-label": { fontSize: 11, fontWeight: 500 },
          "& .MuiSvgIcon-root": {
            width: 56,
            height: 30,
            py: "4px",
            boxSizing: "border-box",
            borderRadius: 999,
          },
          "& .Mui-selected": { color: "primary.main" },
          "& .Mui-selected .MuiBottomNavigationAction-label": { fontSize: 11, fontWeight: 700 },
          "& .Mui-selected .MuiSvgIcon-root": { bgcolor: "#E3F1EC" },
        }}
      >
        {visibleTabs.map((tab) => (
          <BottomNavigationAction
            key={tab.href}
            value={tab.href}
            label={tab.label}
            icon={tab.icon}
            component={Link}
            href={tab.href}
          />
        ))}
        {/* "Más" queda activo también en las secciones que se abren desde ese menú. */}
        <BottomNavigationAction value="more" label="Más" icon={<MenuIcon />} component={Link} href="/mas" />
      </BottomNavigation>
    </Paper>
  );
}
