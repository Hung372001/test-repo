/**
 * @file receiptRoutes.ts
 * @description Định nghĩa các API routes cho phiếu nhập kho.
 *              Mỗi route chỉ đọc request → gọi service → trả response.
 *              Không chứa logic nghiệp vụ hay validation (đó là việc của Service).
 */

import { Router } from "express";
import type { ReceiptService } from "../services/receiptService";
import { asyncHandler } from "../http/asyncHandler";

/**
 * Tạo Express Router cho các API endpoint phiếu nhập kho.
 *
 * Routes:
 * - GET  /           → Lấy danh sách tóm tắt tất cả phiếu
 * - GET  /:id        → Lấy chi tiết phiếu theo ID
 * - POST /           → Tạo phiếu nhập kho mới
 *
 * Router này được mount tại /api/receipts trong app.ts.
 *
 * @param receiptService - Instance của ReceiptService (được inject từ app.ts)
 * @returns Express Router đã đăng ký các routes
 */
export function createReceiptRouter(receiptService: ReceiptService): Router {
  const router = Router();

  /**
   * GET /api/receipts
   * Lấy danh sách tóm tắt phiếu nhập kho (tối đa 100 phiếu gần nhất).
   * Response: { data: ReceiptSummary[] }
   */
  router.get(
    "/",
    asyncHandler(async (_request, response) => {
      const receipts = await receiptService.listReceipts();
      response.json({ data: receipts });
    })
  );

  /**
   * GET /api/receipts/:id
   * Lấy chi tiết phiếu nhập kho theo ID (bao gồm danh sách hàng hóa).
   * Response: { data: ReceiptRecord }
   * Lỗi: 400 nếu ID không hợp lệ, 404 nếu không tìm thấy
   */
  router.get(
    "/:id",
    asyncHandler(async (request, response) => {
      const receipt = await receiptService.getReceipt(request.params.id);
      response.json({ data: receipt });
    })
  );

  /**
   * POST /api/receipts
   * Tạo phiếu nhập kho mới từ JSON body.
   * Response: 201 Created + { data: ReceiptRecord }
   * Lỗi: 400 nếu dữ liệu không hợp lệ, 409 nếu số phiếu đã tồn tại
   */
  router.post(
    "/",
    asyncHandler(async (request, response) => {
      const receipt = await receiptService.createReceipt(request.body);
      response.status(201).json({ data: receipt });
    })
  );

  return router;
}
