"use client";

import { Box, CssBaseline } from "@mui/material";
import { Sidebar, DRAWER_WIDTH } from "./Sidebar";
import { MobileTabBar, MOBILE_TAB_BAR_HEIGHT } from "./MobileTabBar";

interface ResponsiveLayoutProps {
  children: React.ReactNode;
}

export function ResponsiveLayout({ children }: ResponsiveLayoutProps) {
  return (
    <Box sx={{ display: "flex", minHeight: "100vh" }}>
      <CssBaseline />

      <Sidebar />

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0,
          width: {
            xs: "100%",
            md: `calc(100% - ${DRAWER_WIDTH}px)`,
          },
          minHeight: "100vh",
          backgroundColor: "background.default",
          px: { xs: 2, sm: 3, md: 5 },
          pt: { xs: 2.5, md: 3.5 },
          // En móvil se deja sitio para la barra de pestañas fija.
          pb: {
            xs: `calc(${MOBILE_TAB_BAR_HEIGHT + 24}px + env(safe-area-inset-bottom))`,
            md: 5,
          },
        }}
      >
        <Box sx={{ maxWidth: 1180, mx: "auto", display: "flex", flexDirection: "column", minHeight: "100%" }}>
          {children}
        </Box>
      </Box>

      <MobileTabBar />
    </Box>
  );
}
