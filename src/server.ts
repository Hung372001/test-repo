/**
 * @file server.ts
 * @description Entry point của ứng dụng — khởi động HTTP server và xử lý graceful shutdown.
 *              Tách riêng khỏi app.ts để app có thể được import trong test mà không listen port.
 */

import { createApp } from "./app";
import { pool } from "./db/pool";

/** Đọc PORT từ biến môi trường, mặc định 3000 */
const port = Number(process.env.PORT ?? 3000);

/** Tạo Express app đã cấu hình đầy đủ */
const app = createApp();

/** Khởi động HTTP server và lắng nghe kết nối trên port đã chỉ định */
const server = app.listen(port, () => {
  console.log(`VIMES inventory receipt app is running at http://localhost:${port}`);
});

/**
 * Tắt server một cách an toàn (graceful shutdown).
 *
 * Quy trình:
 * 1. Ngừng nhận kết nối mới (server.close)
 * 2. Đợi các request đang xử lý hoàn tất
 * 3. Đóng tất cả kết nối trong PostgreSQL connection pool (pool.end)
 * 4. Thoát process với mã 0 (thành công)
 *
 * Điều này đảm bảo:
 * - Không mất dữ liệu từ request đang xử lý
 * - Không rò rỉ kết nối database
 */
async function shutdown() {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

// Bắt tín hiệu SIGINT (Ctrl+C trong terminal) → tắt server an toàn
process.on("SIGINT", () => {
  void shutdown();
});

// Bắt tín hiệu SIGTERM (từ process manager như PM2, Docker) → tắt server an toàn
process.on("SIGTERM", () => {
  void shutdown();
});
