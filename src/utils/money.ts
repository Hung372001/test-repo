/**
 * @file money.ts
 * @description Hàm tiện ích xử lý số tiền — làm tròn chính xác đến 2 chữ số thập phân.
 */

/**
 * Làm tròn số tiền đến 2 chữ số thập phân (đồng/xu).
 *
 * Sử dụng Number.EPSILON để xử lý sai số floating-point của JavaScript.
 * Ví dụ: 0.1 + 0.2 = 0.30000000000000004 → sau roundMoney() = 0.3
 *
 * @param value - Số tiền cần làm tròn
 * @returns Số tiền đã làm tròn đến 2 chữ số thập phân
 *
 * @example
 * roundMoney(12500 * 2)       // → 25000
 * roundMoney(10000 * 1.5)     // → 15000
 * roundMoney(0.1 + 0.2)       // → 0.3  (không bị sai số float)
 */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
