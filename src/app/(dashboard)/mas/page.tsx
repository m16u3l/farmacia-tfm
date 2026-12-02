"use client";

import { Box, Card, IconButton, List, ListItemButton, ListItemIcon, ListItemText, Typography, Avatar } from "@mui/material";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import LogoutIcon from "@mui/icons-material/LogoutOutlined";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { menuGroups } from "@/components/layout/Sidebar";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { roleCanAccess, ROLE_LABELS } from "@/lib/permissions";

// Secciones que ya están en la barra de pestañas móvil.
const TAB_BAR_HREFS = new Set(["/dashboard", "/sells", "/inventory", "/inventory-validations"]);

export default function MorePage() {
  const router = useRouter();
  const { user } = useCurrentUser();

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const groups = menuGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => !TAB_BAR_HREFS.has(item.href) && (!user || roleCanAccess(user.role, item.href))
      ),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2, maxWidth: 560 }}>
      <PageHeader title="Más" />

      <Box sx={{ mt: -1.5, bgcolor: "#0E2A24", color: "#CFE3DD", borderRadius: 4, p: 2, display: "flex", alignItems: "center", gap: 1.5 }}>
        <Avatar sx={{ bgcolor: "#23463E", color: "#FFFFFF", width: 42, height: 42, fontWeight: 700 }}>
          {user?.first_name?.[0]}
          {user?.last_name?.[0]}
        </Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap sx={{ fontSize: 15, fontWeight: 600, color: "#FFFFFF" }}>
            {user ? `${user.first_name} ${user.last_name}` : " "}
          </Typography>
          <Typography sx={{ fontSize: 12, color: "#8FB0A7" }}>{user ? ROLE_LABELS[user.role] : ""}</Typography>
        </Box>
        <IconButton aria-label="Cerrar sesión" onClick={handleLogout} sx={{ bgcolor: "#173A33", color: "#CFE3DD", "&:hover": { bgcolor: "#1F4E44" } }}>
          <LogoutIcon />
        </IconButton>
      </Box>

      <Box component="nav" aria-label="Más secciones" sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
        {groups.map((group) => (
          <Box key={group.label}>
            <Typography sx={{ px: 0.5, pb: 0.75, fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "text.secondary" }}>
              {group.label}
            </Typography>
            <Card>
              <List disablePadding>
                {group.items.map((item, i) => (
                  <ListItemButton
                    key={item.href}
                    component={Link}
                    href={item.href}
                    divider={i < group.items.length - 1}
                    sx={{ minHeight: 52 }}
                  >
                    <ListItemIcon sx={{ minWidth: 40, color: "primary.main" }}>{item.icon}</ListItemIcon>
                    <ListItemText primary={item.text} primaryTypographyProps={{ fontSize: 15, fontWeight: 500 }} />
                    <ChevronRightIcon sx={{ color: "#9DB3AD" }} />
                  </ListItemButton>
                ))}
              </List>
            </Card>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
