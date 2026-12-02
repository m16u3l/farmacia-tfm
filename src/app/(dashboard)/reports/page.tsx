"use client";
import { formatDate } from "@/utils/dateUtils";
import { useEffect, useState } from "react";
import {
  Box,
  Typography,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  TextField,
  Card,
  Alert,
} from "@mui/material";
import DownloadIcon from "@mui/icons-material/Download";
import moment from "moment";
import { PageHeader } from "@/components/layout/PageHeader";
import { formatMoney } from "@/utils/money";
import { TopProductsTab } from "./_components/TopProductsTab";

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`report-tabpanel-${index}`}
      aria-labelledby={`report-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 2.5 }}>{children}</Box>}
    </div>
  );
}

function StatCard({ label, value, highlight }: { label: string; value: React.ReactNode; highlight?: boolean }) {
  return (
    <Card sx={{ p: 2, bgcolor: highlight ? "primary.main" : "background.paper", color: highlight ? "#FFFFFF" : "text.primary", borderColor: highlight ? "primary.main" : undefined }}>
      <Typography sx={{ fontSize: 13, color: highlight ? "#D5EFE7" : "text.secondary" }}>{label}</Typography>
      <Typography sx={{ fontFamily: "var(--font-manrope)", fontSize: 24, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>
        {value}
      </Typography>
    </Card>
  );
}

const statGridSx = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 1.5, mb: 2.5 } as const;
const toolbarSx = { mb: 2.5, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1.5 } as const;

interface DailySales {
  date: string;
  total_sales: number;
  total_amount: number;
  products_sold: number;
}

interface MonthlySales {
  month: string;
  year: number;
  total_sales: number;
  total_amount: number;
  products_sold: number;
  // Solo presentes para admin: ganancia neta = ventas − costo − gastos
  total_cost?: number;
  total_expenses?: number;
  net_profit?: number;
}

const formatMonthLabel = (monthKey: string) => {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("es-ES", {
    month: "long",
    year: "numeric",
  });
};

export default function ReportsPage() {
  const [tabValue, setTabValue] = useState(0);
  const [dailySales, setDailySales] = useState<DailySales[]>([]);
  const [selectedDaySales, setSelectedDaySales] = useState<DailySales | null>(null);
  const [monthlySales, setMonthlySales] = useState<MonthlySales[]>([]);
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [selectedMonth, setSelectedMonth] = useState(
    new Date().toISOString().slice(0, 7)
  );

  const fetchDailySalesHistory = async () => {
    try {
      const response = await fetch("/api/sells/report?granularity=daily");
      const data = await response.json();
      if (!response.ok || !Array.isArray(data)) {
        console.error("Error al cargar ventas diarias:", data);
        setDailySales([]);
        return;
      }
      setDailySales(data);
    } catch (error) {
      console.error("Error al cargar ventas diarias:", error);
    }
  };

  const fetchSelectedDaySales = async (date: string) => {
    try {
      const response = await fetch(`/api/sells/report?granularity=daily&date=${date}`);
      const data = await response.json();
      if (!response.ok || !Array.isArray(data)) {
        console.error("Error al cargar ventas del día:", data);
        setSelectedDaySales(null);
        return;
      }
      setSelectedDaySales(data[0] ?? null);
    } catch (error) {
      console.error("Error al cargar ventas del día:", error);
    }
  };

  const fetchMonthlySales = async () => {
    try {
      const response = await fetch("/api/sells/report?granularity=monthly");
      const data = await response.json();
      if (!response.ok || !Array.isArray(data)) {
        console.error("Error al cargar ventas mensuales:", data);
        setMonthlySales([]);
        return;
      }
      // month se guarda crudo ("YYYY-MM") para poder filtrar por el selector
      // de mes; se formatea recién al mostrar/exportar.
      setMonthlySales(data);
    } catch (error) {
      console.error("Error al cargar ventas mensuales:", error);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al montar; la regla no distingue el setState posterior al await
    fetchDailySalesHistory();
    fetchMonthlySales();
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al montar; la regla no distingue el setState posterior al await
    fetchSelectedDaySales(selectedDate);
  }, [selectedDate]);

  const handleExportDailySales = () => {
    const csvContent = [
      ["Fecha", "Total Ventas", "Monto Total", "Productos Vendidos"],
      ...dailySales.map((sale) => [
        formatDate(sale.date),
        sale.total_sales,
        `$${sale.total_amount}`,
        sale.products_sold,
      ]),
    ]
      .map((row) => row.join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reporte-ventas-diarias-${
      new Date().toISOString().split("T")[0]
    }.csv`;
    a.click();
  };

  // El API solo incluye costo/gastos/ganancia para admin
  const hasProfit = monthlySales.some((sale) => sale.net_profit !== undefined);

  // El selector de mes filtra la tabla y el export; vacío = todos los meses.
  const visibleMonthlySales = selectedMonth
    ? monthlySales.filter((sale) => sale.month === selectedMonth)
    : monthlySales;

  const handleExportMonthlySales = () => {
    const csvContent = [
      [
        "Mes",
        "Total Ventas",
        "Monto Total",
        "Productos Vendidos",
        ...(hasProfit ? ["Costo Productos", "Gastos", "Ganancia Neta"] : []),
      ],
      ...visibleMonthlySales.map((sale) => [
        formatMonthLabel(sale.month),
        sale.total_sales,
        `$${sale.total_amount}`,
        sale.products_sold,
        ...(hasProfit
          ? [`$${sale.total_cost}`, `$${sale.total_expenses}`, `$${sale.net_profit}`]
          : []),
      ]),
    ]
      .map((row) => row.join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reporte-ventas-mensuales-${
      new Date().toISOString().split("T")[0]
    }.csv`;
    a.click();
  };


  const selectedMonthSales = selectedMonth ? visibleMonthlySales[0] ?? null : null;
  // Barras por día del mes elegido, a partir del historial diario ya cargado.
  const monthDays = selectedMonth
    ? dailySales
        .filter((d) => moment(d.date).format("YYYY-MM") === selectedMonth)
        .sort((a, b) => a.date.localeCompare(b.date))
    : [];
  const monthDayMax = Math.max(1, ...monthDays.map((d) => Number(d.total_amount)));

  return (
    <Box sx={{ width: "100%" }}>
      <PageHeader title="Reportes" subtitle="Desempeño de ventas y productos más vendidos" />

      <Tabs
        value={tabValue}
        onChange={(_, newValue) => setTabValue(newValue)}
        variant="scrollable"
        scrollButtons={false}
        aria-label="Tipo de reporte"
        sx={{ mt: -1 }}
      >
        <Tab label="Diario" />
        <Tab label="Mensual" />
        <Tab label="Más vendidos" />
      </Tabs>

      {/* TAB 1: Reporte Diario de Ventas */}
      <TabPanel value={tabValue} index={0}>
        <Box sx={toolbarSx}>
          <TextField
            type="date"
            label="Seleccionar Fecha"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
          <Button variant="outlined" startIcon={<DownloadIcon />} onClick={handleExportDailySales}>
            Exportar CSV
          </Button>
        </Box>

        {selectedDaySales ? (
          <Box sx={statGridSx}>
            <StatCard label="Ventas" value={selectedDaySales.total_sales} />
            <StatCard label="Monto total" value={formatMoney(selectedDaySales.total_amount)} highlight />
            <StatCard label="Productos vendidos" value={selectedDaySales.products_sold} />
          </Box>
        ) : (
          <Alert severity="info" sx={{ mb: 2.5 }}>
            No hay ventas registradas para esta fecha.
          </Alert>
        )}

        <Card sx={{ overflowX: "auto" }}>
          <Typography variant="h6" component="h2" sx={{ px: 2, pt: 2, pb: 1 }}>
            Historial de ventas diarias
          </Typography>
          <TableContainer>
            <Table sx={{ "& td": { fontVariantNumeric: "tabular-nums" } }}>
              <TableHead>
                <TableRow>
                  <TableCell>Fecha</TableCell>
                  <TableCell align="right">Ventas</TableCell>
                  <TableCell align="right">Monto</TableCell>
                  <TableCell align="right" sx={{ display: { xs: "none", sm: "table-cell" } }}>Productos</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {dailySales.map((sale) => (
                  <TableRow key={sale.date} hover>
                    <TableCell>{formatDate(sale.date)}</TableCell>
                    <TableCell align="right">{sale.total_sales}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>{formatMoney(sale.total_amount)}</TableCell>
                    <TableCell align="right" sx={{ display: { xs: "none", sm: "table-cell" } }}>{sale.products_sold}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      </TabPanel>

      {/* TAB 2: Reporte Mensual de Ventas */}
      <TabPanel value={tabValue} index={1}>
        <Box sx={toolbarSx}>
          <TextField
            type="month"
            label="Seleccionar Mes"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
          <Button variant="outlined" startIcon={<DownloadIcon />} onClick={handleExportMonthlySales}>
            Exportar CSV
          </Button>
        </Box>

        {selectedMonthSales && (
          <Box sx={statGridSx}>
            <StatCard label="Ventas" value={selectedMonthSales.total_sales} />
            <StatCard label="Monto total" value={formatMoney(selectedMonthSales.total_amount)} />
            <StatCard label="Productos vendidos" value={selectedMonthSales.products_sold} />
            {hasProfit && (
              <>
                <StatCard label="Costo de productos" value={formatMoney(selectedMonthSales.total_cost ?? 0)} />
                <StatCard label="Gastos" value={formatMoney(selectedMonthSales.total_expenses ?? 0)} />
                <StatCard label="Ganancia neta" value={formatMoney(selectedMonthSales.net_profit ?? 0)} highlight />
              </>
            )}
          </Box>
        )}

        {monthDays.length > 0 && (
          <Card sx={{ p: 2.5, mb: 2.5, display: { xs: "none", sm: "block" } }}>
            <Typography variant="h6" component="h2" sx={{ mb: 2, "&::first-letter": { textTransform: "uppercase" } }}>
              Ventas por día · {formatMonthLabel(selectedMonth)}
            </Typography>
            <Box
              role="img"
              aria-label={`Monto vendido por día: ${monthDays.map((d) => `${moment(d.date).format("D")}: ${formatMoney(d.total_amount)}`).join(", ")}`}
              sx={{ height: 200, display: "flex", alignItems: "flex-end", gap: 0.75, borderBottom: "1px solid", borderColor: "divider" }}
            >
              {monthDays.map((d) => (
                <Box
                  key={d.date}
                  title={`${formatDate(d.date)}: ${formatMoney(d.total_amount)}`}
                  sx={{ flex: 1, maxWidth: 32, height: `${(Number(d.total_amount) / monthDayMax) * 100}%`, minHeight: 2, bgcolor: "#9CCFC0", borderRadius: "4px 4px 0 0" }}
                />
              ))}
            </Box>
            <Box sx={{ display: "flex", justifyContent: "space-between", mt: 0.75, fontSize: 12, color: "text.secondary" }}>
              <span>{moment(monthDays[0].date).format("D MMM")}</span>
              <span>{moment(monthDays[monthDays.length - 1].date).format("D MMM")}</span>
            </Box>
          </Card>
        )}

        <Card sx={{ overflowX: "auto" }}>
          <TableContainer>
            <Table sx={{ "& td": { fontVariantNumeric: "tabular-nums" } }}>
              <TableHead>
                <TableRow>
                  <TableCell>Mes</TableCell>
                  <TableCell align="right">Ventas</TableCell>
                  <TableCell align="right">Monto</TableCell>
                  <TableCell align="right">Productos</TableCell>
                  {hasProfit && (
                    <>
                      <TableCell align="right">Costo</TableCell>
                      <TableCell align="right">Gastos</TableCell>
                      <TableCell align="right">Ganancia neta</TableCell>
                    </>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {visibleMonthlySales.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={hasProfit ? 7 : 4}>
                      <Typography color="text.secondary" align="center" sx={{ py: 2 }}>
                        Sin datos para el mes seleccionado
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
                {visibleMonthlySales.map((sale) => (
                  <TableRow key={sale.month} hover>
                    <TableCell sx={{ textTransform: "capitalize" }}>{formatMonthLabel(sale.month)}</TableCell>
                    <TableCell align="right">{sale.total_sales}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>{formatMoney(sale.total_amount)}</TableCell>
                    <TableCell align="right">{sale.products_sold}</TableCell>
                    {hasProfit && (
                      <>
                        <TableCell align="right">{formatMoney(sale.total_cost ?? 0)}</TableCell>
                        <TableCell align="right">{formatMoney(sale.total_expenses ?? 0)}</TableCell>
                        <TableCell
                          align="right"
                          sx={{ fontWeight: 700, color: Number(sale.net_profit) >= 0 ? "success.main" : "error.main" }}
                        >
                          {formatMoney(sale.net_profit ?? 0)}
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      </TabPanel>

      {/* TAB 3: Productos Más Vendidos */}
      <TabPanel value={tabValue} index={2}>
        <TopProductsTab />
      </TabPanel>
    </Box>
  );
}
