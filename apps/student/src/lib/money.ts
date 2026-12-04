/** ₹ with Indian digit grouping (1,23,456), without relying on Intl locale data. */
export function rupees(n: number): string {
  const neg = n < 0;
  const [int, dec] = Math.abs(Math.round(n * 100) / 100).toFixed(2).split('.');
  const last3 = int.slice(-3);
  const rest = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  const grouped = rest ? `${rest},${last3}` : last3;
  return `${neg ? '−' : ''}₹${grouped}${dec === '00' ? '' : `.${dec}`}`;
}
