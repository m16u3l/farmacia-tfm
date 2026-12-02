"use client";

import { Box, Typography } from "@mui/material";
import { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  // Línea corta sobre el título (fecha, sesión en curso…).
  eyebrow?: string;
  action?: ReactNode;
}

export function PageHeader({ title, subtitle, eyebrow, action }: PageHeaderProps) {
  return (
    <Box
      component="header"
      sx={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "flex-end",
        justifyContent: "space-between",
        gap: 2,
        mb: 3,
      }}
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5, minWidth: 0 }}>
        {eyebrow && (
          <Typography
            sx={{
              fontSize: 13,
              fontWeight: 600,
              color: "text.secondary",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
            }}
          >
            {eyebrow}
          </Typography>
        )}
        <Typography component="h1" variant="h3" sx={{ fontSize: { xs: 26, md: 32 } }}>
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="body2" color="text.secondary">
            {subtitle}
          </Typography>
        )}
      </Box>
      {action && (
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.25, width: { xs: "100%", sm: "auto" } }}>
          {action}
        </Box>
      )}
    </Box>
  );
}
