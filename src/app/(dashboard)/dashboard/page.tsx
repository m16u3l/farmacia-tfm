"use client";

import { useEffect, useMemo, useState } from "react";
import { Box, Button, Card, CardActionArea, Chip, LinearProgress, Skeleton, Typography } from "@mui/material";
import MedicationIcon from "@mui/icons-material/MedicationOutlined";
import PointOfSaleIcon from "@mui/icons-material/PointOfSaleOutlined";
import LocalMallIcon from "@mui/icons-material/LocalMallOutlined";
import TrendingDownIcon from "@mui/icons-material/TrendingDownOutlined";
import FactCheckIcon from "@mui/icons-material/FactCheckOutlined";
import QrCodeScannerIcon from "@mui/icons-material/QrCodeScannerOutlined";
import SavingsIcon from "@mui/icons-material/SavingsOutlined";
import Link from "next/link";
import moment from "moment";
import { PageHeader } from "@/components/layout/PageHeader";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { roleCanAccess } from "@/lib/permissions";
import { formatMoney } from "@/utils/money";
import { formatDate } from "@/utils/dateUtils";
import { getDaysUntilExpiry } from "@/utils/stockAlerts";
import { COVERAGE_STATUS_LABELS } from "@/utils/validationLabels";
import { buildAreaOptions } from "@/utils/areaTree";
import { PAYMENT_METHOD_LABELS, type InventoryArea, type PaymentMethod, type ValidationCoverage } from "@/types";

interface AttentionItem {
  inventory_id: number;
  product_name: string;
  batch_number: string | null;
  expiry_date: string | null;
  quantity_available: number;
  area_name: string | null;
  kind: "expired" | "expiring" | "low_stock";
}

interface DashboardStats {
  products: number;
  low_stock_lots: number;
  expired_lots: number;
  expiring_lots: number;
  sells_today: number;
  sales_today_total: number;
  sales_today_by_method: Record<PaymentMethod, number>;
  sales_last_7_days: { day: string; total: number }[];
  recent_sales: { sell_id: number; sell_date: string; total_amount: number; payment_method: PaymentMethod; items: string }[];
  attention: AttentionItem[];
  pending_orders: number;
}

const sectionSx = { p: 2.5, display: "flex", flexDirection: "column", gap: 1 } as const;

function SectionTitle({ title, href, linkText }: { title: string; href?: string; linkText?: string }) {
  return (
    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 0.5 }}>
      <Typography variant="h6" component="h2">
        {title}
      </Typography>
      {href && (
        <Typography component={Link} href={href} sx={{ fontSize: 13, fontWeight: 600, color: "primary.main" }}>
          {linkText}
        </Typography>
      )}
    </Box>
  );
}

function attentionChip(item: AttentionItem) {
  if (item.kind === "expired") return <Chip size="small" color="error" label="Vencido" />;
  if (item.kind === "expiring") {
    const days = getDaysUntilExpiry(item.expiry_date);
    return <Chip size="small" color="warning" label={days === 0 ? "Vence hoy" : `Vence en ${days} d`} />;
  }
  return <Chip size="small" color="warning" label="Stock bajo" />;
}

export default function DashboardHomePage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  // null = sin dato (p. ej. rol sin acceso a inventory-validations): se oculta.
  const [coverage, setCoverage] = useState<ValidationCoverage | null>(null);
  const [areas, setAreas] = useState<InventoryArea[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useCurrentUser();

  useEffect(() => {
    const load = async () => {
      try {
        const [statsRes, coverageRes, areasRes] = await Promise.all([
          fetch("/api/dashboard/stats"),
          // 403 para roles sin acceso a inventory-validations: la sección se oculta.
          fetch("/api/inventory-validations/coverage"),
          fetch("/api/inventory-areas"),
        ]);
        const [data, coverageData, areasData] = await Promise.all([
          statsRes.ok ? statsRes.json() : null,
          coverageRes.ok ? coverageRes.json() : null,
          areasRes.ok ? areasRes.json() : [],
        ]);
        setStats(data);
        setAreas(Array.isArray(areasData) ? areasData : []);
        setCoverage(coverageData && typeof coverageData.coverage_percent === "number" ? coverageData : null);
      } catch {
        // Silenciamos errores de red; las tarjetas muestran 0 por defecto.
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const can = (href: string) => !user || roleCanAccess(user.role, href);
  const lotAlerts = (stats?.expired_lots ?? 0) + (stats?.expiring_lots ?? 0) + (stats?.low_stock_lots ?? 0);

  const kpis = [
    { label: "Productos activos", value: stats?.products ?? 0, icon: <MedicationIcon />, href: "/products", tone: { bg: "#E3F1EC", fg: "#0B6B58" } },
    { label: "Lotes con alerta", value: lotAlerts, icon: <TrendingDownIcon />, href: "/inventory", tone: { bg: "#FDF1DF", fg: "#8A4B06" } },
    { label: "Reposición pendiente", value: stats?.pending_orders ?? 0, icon: <LocalMallIcon />, href: "/orders", tone: { bg: "#E6EEFB", fg: "#1D4FA3" } },
  ].filter((kpi) => can(kpi.href));

  const quickActions = [
    { text: "Nueva venta", icon: <PointOfSaleIcon />, href: "/sells" },
    { text: "Buscar producto", icon: <QrCodeScannerIcon />, href: "/products" },
    { text: "Validar un área", icon: <FactCheckIcon />, href: "/inventory-validations" },
    { text: "Cerrar caja", icon: <SavingsIcon />, href: "/cash-register-closures" },
  ].filter((action) => can(action.href));

  const week = stats?.sales_last_7_days ?? [];
  const weekMax = Math.max(1, ...week.map((d) => d.total));
  const weekTotal = week.reduce((sum, d) => sum + d.total, 0);
  const pendingAreas = (coverage?.areas ?? []).filter((a) => a.status !== "no_stock");
  // Las subáreas suelen llamarse "1", "2"…: se muestran con su ruta ("Estante A › 1").
  const areaLabels = useMemo(() => new Map(buildAreaOptions(areas).map(({ area, label }) => [area.area_id, label])), [areas]);

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: { xs: 2, md: 3 } }}>
      <PageHeader
        eyebrow={moment().format("dddd D [de] MMMM")}
        title="Inicio"
        action={
          <>
            {can("/inventory-validations") && (
              <Button
                component={Link}
                href="/inventory-validations"
                variant="outlined"
                startIcon={<FactCheckIcon />}
                sx={{ display: { xs: "none", sm: "inline-flex" } }}
              >
                Validar un área
              </Button>
            )}
            <Button
              component={Link}
              href="/sells"
              variant="contained"
              startIcon={<PointOfSaleIcon />}
              sx={{ display: { xs: "none", sm: "inline-flex" } }}
            >
              Nueva venta
            </Button>
          </>
        }
      />

      <Box component="section" aria-label="Resumen" sx={{ display: "grid", gap: 2, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", mt: -1 }}>
        <Box
          sx={{
            gridColumn: { sm: "span 2" },
            bgcolor: "primary.main",
            color: "#FFFFFF",
            borderRadius: 4,
            p: { xs: 2.25, md: 3 },
            display: "flex",
            flexDirection: "column",
            gap: 1.5,
          }}
        >
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Typography sx={{ fontSize: 14, fontWeight: 600, color: "#D5EFE7" }}>
              Ventas de hoy{stats ? ` · ${stats.sells_today}` : ""}
            </Typography>
          </Box>
          <Typography sx={{ fontFamily: "var(--font-manrope)", fontSize: { xs: 34, md: 40 }, fontWeight: 800, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>
            {loading ? <Skeleton width={180} sx={{ bgcolor: "rgba(255,255,255,0.2)" }} /> : formatMoney(stats?.sales_today_total ?? 0)}
          </Typography>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 3, fontSize: 13, color: "#D5EFE7" }}>
            {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((method) => (
              <span key={method}>
                {PAYMENT_METHOD_LABELS[method]}{" "}
                <Box component="strong" sx={{ color: "#FFFFFF", fontVariantNumeric: "tabular-nums" }}>
                  {formatMoney(stats?.sales_today_by_method[method] ?? 0)}
                </Box>
              </span>
            ))}
          </Box>
        </Box>

        {kpis.map((kpi) => (
          <Card key={kpi.label} sx={{ display: { xs: "none", sm: "block" } }}>
            <CardActionArea component={Link} href={kpi.href} sx={{ height: "100%", p: 2.5, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 1.25 }}>
              <Box sx={{ width: 36, height: 36, borderRadius: "10px", bgcolor: kpi.tone.bg, color: kpi.tone.fg, display: "flex", alignItems: "center", justifyContent: "center", "& svg": { fontSize: 20 } }}>
                {kpi.icon}
              </Box>
              <Typography sx={{ fontFamily: "var(--font-manrope)", fontSize: 28, fontWeight: 800, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>
                {loading ? <Skeleton width={48} /> : kpi.value}
              </Typography>
              <Typography sx={{ fontSize: 13, fontWeight: 500, color: "text.secondary" }}>{kpi.label}</Typography>
            </CardActionArea>
          </Card>
        ))}
      </Box>

      {/* Móvil: accesos rápidos en lugar de los KPI */}
      <Box sx={{ display: { xs: "grid", sm: "none" }, gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 1.25 }}>
        {quickActions.map((action) => (
          <Card key={action.href}>
            <CardActionArea component={Link} href={action.href} sx={{ minHeight: 76, p: 1.75, display: "flex", flexDirection: "column", alignItems: "flex-start", justifyContent: "space-between", gap: 1 }}>
              <Box sx={{ color: "primary.main", display: "flex" }}>{action.icon}</Box>
              <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{action.text}</Typography>
            </CardActionArea>
          </Card>
        ))}
      </Box>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" } }}>
        {can("/inventory") && (
          <Card component="section" sx={sectionSx}>
            <SectionTitle title="Requiere atención" href="/inventory" linkText="Ver inventario" />
            {loading && <Skeleton height={160} />}
            {!loading && (stats?.attention.length ?? 0) === 0 && (
              <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                Sin lotes vencidos, por vencer ni con stock bajo.
              </Typography>
            )}
            {stats?.attention.map((item) => (
              <Box key={item.inventory_id} sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 1.25, borderTop: "1px solid", borderColor: "#EEF2F1" }}>
                {attentionChip(item)}
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap sx={{ fontSize: 14, fontWeight: 600 }}>{item.product_name}</Typography>
                  <Typography noWrap sx={{ fontSize: 12, color: "text.secondary", display: { xs: "none", sm: "block" } }}>
                    {[item.batch_number && `Lote ${item.batch_number}`, item.area_name].filter(Boolean).join(" · ") || "Sin ubicación"}
                  </Typography>
                </Box>
                <Typography sx={{ fontSize: 13, fontWeight: 600, color: "text.secondary", whiteSpace: "nowrap" }}>
                  {item.quantity_available} u.
                </Typography>
              </Box>
            ))}
          </Card>
        )}

        <Card component="section" sx={{ ...sectionSx, display: { xs: "none", sm: "flex" }, gap: 2 }}>
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Typography variant="h6" component="h2">Ventas de la semana</Typography>
            <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
              Total <Box component="strong" sx={{ color: "text.primary" }}>{formatMoney(weekTotal)}</Box>
            </Typography>
          </Box>
          <Box
            role="img"
            aria-label={`Ventas por día de los últimos 7 días: ${week.map((d) => `${moment(d.day).format("dddd")} ${formatMoney(d.total)}`).join(", ")}`}
            sx={{ height: 200, display: "flex", alignItems: "flex-end", gap: 1.75, borderBottom: "1px solid", borderColor: "divider" }}
          >
            {week.map((d, i) => (
              <Box key={d.day} sx={{ flex: 1, height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: 0.75 }}>
                <Typography sx={{ fontSize: 11, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
                  {Math.round(d.total)}
                </Typography>
                <Box
                  sx={{
                    width: "100%",
                    maxWidth: 40,
                    height: `${(d.total / weekMax) * 85}%`,
                    minHeight: 2,
                    borderRadius: "6px 6px 0 0",
                    bgcolor: i === week.length - 1 ? "primary.main" : "#9CCFC0",
                  }}
                />
              </Box>
            ))}
          </Box>
          <Box sx={{ display: "flex", gap: 1.75 }}>
            {week.map((d, i) => (
              <Typography key={d.day} sx={{ flex: 1, textAlign: "center", fontSize: 12, fontWeight: 600, color: "text.secondary", textTransform: "capitalize" }}>
                {i === week.length - 1 ? "Hoy" : moment(d.day).format("dd")}
              </Typography>
            ))}
          </Box>
        </Card>
      </Box>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" } }}>
        {coverage && (
          <Card component="section" sx={{ ...sectionSx, gap: 1.5 }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <Typography variant="h6" component="h2" sx={{ "&::first-letter": { textTransform: "uppercase" } }}>
                Validación de {coverage.period_label.split(" ")[0]}
              </Typography>
              <Typography sx={{ fontSize: 13, color: "text.secondary" }}>Límite: día {coverage.validation_due_day}</Typography>
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
              <LinearProgress
                variant="determinate"
                value={coverage.coverage_percent}
                aria-label="Porcentaje del inventario validado este mes"
                sx={{ flex: 1, height: 10, borderRadius: 999, bgcolor: "#E3F1EC" }}
              />
              <Typography sx={{ fontSize: 14, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{coverage.coverage_percent}%</Typography>
            </Box>
            {pendingAreas.slice(0, 4).map((area) => (
              <Box key={area.area_id} sx={{ display: { xs: "none", sm: "flex" }, alignItems: "center", gap: 1.25, fontSize: 14 }}>
                <Box component="span" sx={{ flex: 1 }}>{areaLabels.get(area.area_id) || area.name}</Box>
                <Chip
                  size="small"
                  color={COVERAGE_STATUS_LABELS[area.status].color}
                  label={
                    area.status === "validated" && area.last_validated_at
                      ? `Validada el ${formatDate(area.last_validated_at)}`
                      : COVERAGE_STATUS_LABELS[area.status].label
                  }
                />
              </Box>
            ))}
          </Card>
        )}

        <Card component="section" sx={{ ...sectionSx, display: { xs: "none", sm: "flex" }, gap: 0.5 }}>
          <SectionTitle title="Últimas ventas" href="/sells" linkText="Ver todas" />
          {!loading && (stats?.recent_sales.length ?? 0) === 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>Todavía no hay ventas registradas.</Typography>
          )}
          {stats?.recent_sales.map((sale) => (
            <Box key={sale.sell_id} sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 1.25, borderTop: "1px solid", borderColor: "#EEF2F1", fontSize: 14 }}>
              <Typography sx={{ width: 52, fontSize: 14, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
                {moment(sale.sell_date).format(moment(sale.sell_date).isSame(moment(), "day") ? "HH:mm" : "DD/MM")}
              </Typography>
              <Typography noWrap sx={{ flex: 1, minWidth: 0, fontSize: 14 }}>{sale.items}</Typography>
              <Chip
                size="small"
                color={sale.payment_method === "efectivo" ? "success" : "info"}
                label={sale.payment_method === "efectivo" ? "Efectivo" : "QR"}
              />
              <Typography sx={{ width: 76, textAlign: "right", fontWeight: 700, fontSize: 14, fontVariantNumeric: "tabular-nums" }}>
                {formatMoney(sale.total_amount)}
              </Typography>
            </Box>
          ))}
        </Card>
      </Box>
    </Box>
  );
}
