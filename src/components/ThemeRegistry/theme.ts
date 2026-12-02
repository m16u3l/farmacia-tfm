import { createTheme } from "@mui/material/styles";
import type {} from "@mui/x-data-grid/themeAugmentation";
import { esES as coreEsES } from "@mui/material/locale";
import { esES as dataGridEsES } from "@mui/x-data-grid/locales";
import { fluidFontSize } from "@/utils/fluidType";

// Sistema visual "Mostrador": verde clínico de BioFarm, barra lateral oscura
// y superficies blancas para los datos. Los colores de estado (warning/error/
// info/success) solo se usan para avisos de stock, vencimiento y pago.
const HEADING_FONT = "var(--font-manrope), var(--font-inter), system-ui, sans-serif";

// Pares fondo suave + texto oscuro (contraste ≥ 4.5:1) para chips de estado.
const SOFT = {
  success: { bg: "#E3F1EC", fg: "#0B6B58" },
  warning: { bg: "#FDF1DF", fg: "#8A4B06" },
  error: { bg: "#FCE8E6", fg: "#A8231A" },
  info: { bg: "#E6EEFB", fg: "#1D4FA3" },
} as const;

const theme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#0B6B58",
      light: "#2FB592",
      dark: "#08503F",
      contrastText: "#FFFFFF",
    },
    secondary: {
      main: "#E8720C",
      light: "#F2924A",
      dark: "#B85A09",
      contrastText: "#FFFFFF",
    },
    error: {
      main: "#B42318",
    },
    warning: {
      main: "#B45309",
    },
    info: {
      main: "#1D4FA3",
    },
    success: {
      main: "#0B6B58",
    },
    background: {
      default: "#F4F7F6",
      paper: "#FFFFFF",
    },
    text: {
      primary: "#12211E",
      secondary: "#55665F",
    },
    divider: "#E1E8E6",
  },
  shape: {
    borderRadius: 12,
  },
  typography: {
    fontFamily: "var(--font-inter), system-ui, sans-serif",
    h1: {
      fontFamily: HEADING_FONT,
      fontSize: fluidFontSize(2.1, 2.75),
      fontWeight: 800,
      letterSpacing: "-0.02em",
    },
    h2: {
      fontFamily: HEADING_FONT,
      fontSize: fluidFontSize(1.75, 2.1),
      fontWeight: 800,
      letterSpacing: "-0.02em",
    },
    h3: {
      fontFamily: HEADING_FONT,
      fontSize: fluidFontSize(1.5, 2),
      fontWeight: 800,
      letterSpacing: "-0.02em",
    },
    h4: {
      fontFamily: HEADING_FONT,
      fontSize: fluidFontSize(1.3, 1.5),
      fontWeight: 800,
      letterSpacing: "-0.01em",
    },
    h5: {
      fontFamily: HEADING_FONT,
      fontSize: fluidFontSize(1.125, 1.25),
      fontWeight: 700,
    },
    h6: {
      fontFamily: HEADING_FONT,
      fontSize: fluidFontSize(1, 1.125),
      fontWeight: 700,
    },
    subtitle1: {
      color: "#55665F",
    },
    overline: {
      fontWeight: 700,
      letterSpacing: "0.08em",
    },
    button: {
      fontWeight: 600,
    },
  },
  breakpoints: {
    values: {
      xs: 0,
      sm: 600,
      md: 900,
      lg: 1200,
      xl: 1536,
    },
  },
  shadows: [
    "none",
    "0px 1px 2px rgba(16, 40, 34, 0.06)",
    "0px 2px 6px rgba(16, 40, 34, 0.07)",
    "0px 4px 10px rgba(16, 40, 34, 0.08)",
    "0px 6px 14px rgba(16, 40, 34, 0.09)",
    "0px 8px 18px rgba(16, 40, 34, 0.10)",
    "0px 10px 22px rgba(16, 40, 34, 0.10)",
    "0px 12px 26px rgba(16, 40, 34, 0.11)",
    "0px 14px 30px rgba(16, 40, 34, 0.11)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
    "0px 16px 34px rgba(16, 40, 34, 0.12)",
  ],
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundColor: "#F4F7F6",
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: "none",
          borderRadius: 10,
          minHeight: 44,
          fontWeight: 600,
          boxShadow: "none",
          "@media (max-width:600px)": {
            minHeight: 48,
            fontSize: "0.875rem",
          },
        },
        contained: {
          boxShadow: "none",
          "&:hover": {
            boxShadow: "none",
          },
        },
        outlined: {
          borderColor: "#C9D6D2",
          color: "#12211E",
          backgroundColor: "#FFFFFF",
          "&:hover": {
            borderColor: "#9DB3AD",
            backgroundColor: "#F4F7F6",
          },
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          minWidth: 44,
          minHeight: 44,
          borderRadius: 10,
          "@media (max-width:600px)": {
            minWidth: 48,
            minHeight: 48,
          },
        },
      },
    },
    MuiListItem: {
      styleOverrides: {
        root: {
          minHeight: 48,
          "@media (max-width:600px)": {
            minHeight: 56,
          },
        },
      },
    },
    MuiTextField: {
      defaultProps: {
        size: "small",
      },
      styleOverrides: {
        root: {
          "& .MuiOutlinedInput-root": {
            borderRadius: 10,
            backgroundColor: "#FFFFFF",
          },
          "& .MuiOutlinedInput-notchedOutline": {
            borderColor: "#C9D6D2",
          },
          "& .MuiInputBase-root": {
            minHeight: 44,
            "@media (max-width:600px)": {
              minHeight: 48,
            },
          },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: "none",
        },
        rounded: {
          borderRadius: 16,
        },
        elevation1: {
          boxShadow: "none",
          border: "1px solid #E1E8E6",
        },
      },
    },
    MuiCard: {
      defaultProps: {
        elevation: 0,
      },
      styleOverrides: {
        root: {
          borderRadius: 16,
          border: "1px solid #E1E8E6",
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          fontWeight: 700,
          borderRadius: 6,
        },
      },
      variants: (Object.keys(SOFT) as (keyof typeof SOFT)[]).map((color) => ({
        props: { variant: "filled" as const, color },
        style: {
          backgroundColor: SOFT[color].bg,
          color: SOFT[color].fg,
          "& .MuiChip-icon": { color: SOFT[color].fg },
        },
      })),
    },
    MuiTabs: {
      styleOverrides: {
        root: {
          display: "inline-flex",
          maxWidth: "100%",
          minHeight: 44,
          padding: 4,
          borderRadius: 10,
          backgroundColor: "#E7EEEC",
        },
        indicator: {
          display: "none",
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          minHeight: 36,
          padding: "0 14px",
          borderRadius: 7,
          textTransform: "none",
          fontWeight: 600,
          fontSize: "0.8125rem",
          color: "#3E4F4A",
          "&.Mui-selected": {
            color: "#12211E",
            backgroundColor: "#FFFFFF",
            boxShadow: "0px 1px 2px rgba(18, 33, 30, 0.12)",
          },
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          boxShadow: "none",
        },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: {
          borderRight: "none",
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          fontWeight: 700,
          fontSize: "0.75rem",
          textTransform: "uppercase",
          letterSpacing: "0.05em",
          color: "#55665F",
        },
      },
    },
    MuiDataGrid: {
      styleOverrides: {
        root: {
          border: "none",
          borderRadius: 16,
          "--DataGrid-rowBorderColor": "#EEF2F1",
          "--DataGrid-containerBackground": "#FFFFFF",
        },
        columnHeaders: {
          borderRadius: 0,
        },
        columnHeaderTitle: {
          fontWeight: 700,
          fontSize: "0.75rem",
          textTransform: "uppercase",
          letterSpacing: "0.05em",
          color: "#55665F",
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: {
          fontFamily: HEADING_FONT,
          fontWeight: 800,
        },
      },
    },
  },
}, dataGridEsES, coreEsES);

export default theme;
