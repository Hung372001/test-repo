/**
 * @file app.ts
 * @description Cấu hình Express application — middleware, routes, error handling.
 *              Tách riêng khỏi server.ts để dễ dàng test (không cần listen port).
 *
 * Kiến trúc Dependency Injection:
 * - createApp() nhận dependencies tùy chọn (có thể inject mock cho test)
 * - Mặc định tạo service/repository thật kết nối PostgreSQL
 */

import express, { type NextFunction, type Request, type Response } from "express";
import path from "path";
import { pool } from "./db/pool";
import { AppError } from "./errors";
import { PostgresReceiptRepository } from "./repositories/receiptRepository";
import { createReceiptRouter } from "./routes/receiptRoutes";
import { ReceiptService } from "./services/receiptService";

/** Dependencies có thể inject từ bên ngoài (chủ yếu dùng cho testing) */
interface AppDependencies {
  /** Cho phép inject mock ReceiptService trong unit test */
  receiptService?: ReceiptService;
}

/**
 * Kiểm tra lỗi có phải do vấn đề kết nối/setup database không.
 *
 * Các mã lỗi PostgreSQL:
 * - ECONNREFUSED: Không kết nối được đến server PostgreSQL
 * - ENOTFOUND: Hostname không tồn tại
 * - 28P01: Sai mật khẩu (invalid_password)
 * - 3D000: Database không tồn tại (invalid_catalog_name)
 * - 42P01: Bảng không tồn tại (undefined_table) — chưa chạy schema.sql
 *
 * @returns true nếu lỗi liên quan đến database setup
 */
function isDatabaseSetupError(error: unknown): boolean {
  const code =
    typeof error === "object" && error !== null
      ? (error as { code?: string }).code
      : undefined;

  return ["ECONNREFUSED", "ENOTFOUND", "28P01", "3D000", "42P01"].includes(
    code ?? ""
  );
}

/**
 * Tạo và cấu hình Express application.
 *
 * Bao gồm:
 * 1. Middleware: JSON parser (giới hạn 1MB), URL-encoded parser, static files
 * 2. Health check endpoint: GET /health
 * 3. API routes: /api/receipts/*
 * 4. SPA fallback: Trả về index.html cho các route không phải API
 * 5. Error handling middleware: Xử lý thống nhất mọi lỗi
 *
 * @param dependencies - Dependencies inject từ bên ngoài (mặc định tạo thật)
 * @returns Express application đã cấu hình đầy đủ
 */
export function createApp(dependencies: AppDependencies = {}) {
  const app = express();
  const publicDir = path.join(__dirname, "..", "public");

  // Tạo service: dùng dependency inject hoặc tạo mới với PostgreSQL repository
  const receiptService =
    dependencies.receiptService ??
    new ReceiptService(new PostgresReceiptRepository(pool));

  // ── Middleware ──────────────────────────────────────────────────────
  app.use(express.json({ limit: "1mb" }));      // Parse JSON body, giới hạn 1MB
  app.use(express.urlencoded({ extended: true })); // Parse form data
  app.use(express.static(publicDir));             // Serve file tĩnh từ /public

  // ── Health Check ───────────────────────────────────────────────────
  /** GET /health — Kiểm tra server đang chạy (dùng cho monitoring/load balancer) */
  app.get("/health", (_request, response) => {
    response.json({ status: "ok" });
  });

  // ── API Routes ─────────────────────────────────────────────────────
  /** Mount router phiếu nhập kho tại /api/receipts */
  app.use("/api/receipts", createReceiptRouter(receiptService));

  // ── SPA Fallback ───────────────────────────────────────────────────
  /**
   * Xử lý route không khớp:
   * - Nếu path bắt đầu bằng /api → trả 404 JSON (API không tồn tại)
   * - Nếu không → trả index.html (cho Single Page Application routing)
   */
  app.use((request, response, next) => {
    if (request.path.startsWith("/api")) {
      response.status(404).json({ error: { message: "API không tồn tại" } });
      return;
    }

    response.sendFile(path.join(publicDir, "index.html"), (error) => {
      if (error) {
        next(error);
      }
    });
  });

  // ── Error Handling Middleware ───────────────────────────────────────
  /**
   * Middleware xử lý lỗi tập trung (Express error handler — 4 tham số).
   *
   * Phân loại lỗi:
   * 1. AppError (ValidationError, NotFoundError, ConflictError) → trả status code tương ứng
   * 2. Database setup error → 503 Service Unavailable (hướng dẫn chạy schema.sql)
   * 3. Lỗi không xác định → 500 Internal Server Error (log ra console)
   */
  app.use(
    (error: unknown, _request: Request, response: Response, _next: NextFunction) => {
      // Lỗi nghiệp vụ đã biết (AppError và các lớp con)
      if (error instanceof AppError) {
        response.status(error.statusCode).json({
          error: {
            message: error.message,
            details: error.details
          }
        });
        return;
      }

      // Lỗi kết nối/setup database → trả 503 với hướng dẫn
      if (isDatabaseSetupError(error)) {
        response.status(503).json({
          error: {
            message:
              "Không kết nối được PostgreSQL hoặc chưa chạy database/schema.sql"
          }
        });
        return;
      }

      // Lỗi không xác định → log + trả 500
      console.error(error);
      response.status(500).json({
        error: {
          message: "Lỗi hệ thống"
        }
      });
    }
  );

  return app;
}
