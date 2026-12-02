// Los montos pueden llegar como string desde el API (numeric de Postgres).
export const formatMoney = (value: number | string) => `$${(Number(value) || 0).toFixed(2)}`;
