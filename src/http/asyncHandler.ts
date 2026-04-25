/**
 * @file asyncHandler.ts
 * @description Wrapper cho Express route handler để bắt lỗi từ hàm async.
 *
 * Express 4.x không tự động bắt lỗi từ Promise.
 * Nếu một async handler throw error hoặc Promise bị reject,
 * Express sẽ không chuyển lỗi đến error middleware → server bị treo.
 *
 * asyncHandler giải quyết vấn đề này bằng cách tự động .catch(next)
 * để chuyển mọi lỗi async đến error handling middleware.
 */

import type { NextFunction, Request, Response } from "express";

/**
 * Bọc (wrap) một async route handler để tự động bắt lỗi và chuyển đến Express error middleware.
 *
 * @param handler - Hàm xử lý request dạng async (trả về Promise)
 * @returns Hàm Express middleware thông thường (đồng bộ) đã được bọc try/catch
 *
 * @example
 * router.get("/receipts", asyncHandler(async (req, res) => {
 *   const data = await service.listReceipts(); // Nếu throw → tự động next(error)
 *   res.json({ data });
 * }));
 */
export function asyncHandler(
  handler: (request: Request, response: Response, next: NextFunction) => Promise<unknown>
) {
  return (request: Request, response: Response, next: NextFunction) => {
    // Gọi handler async và bắt mọi lỗi reject, chuyển đến next() (error middleware)
    void handler(request, response, next).catch(next);
  };
}
