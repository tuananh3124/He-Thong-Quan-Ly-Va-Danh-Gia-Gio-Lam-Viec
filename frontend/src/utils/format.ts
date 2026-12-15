const numberFormatter = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 2,
});

export const formatNumber = (value: number | null | undefined) =>
  value == null ? '—' : numberFormatter.format(Number(value.toFixed(2)));

export const formatHours = (value: number | null | undefined) =>
  value == null ? 'Chưa tính' : formatNumber(value);
