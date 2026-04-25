/**
 * @file pool.ts
 * @description Khởi tạo và xuất connection pool PostgreSQL sử dụng thư viện `pg` (node-postgres / libpq binding).
 *              Pool cho phép tái sử dụng kết nối database, tránh tạo kết nối mới cho mỗi truy vấn.
 */

import dotenv from "dotenv";
import { Pool, type PoolConfig } from "pg";

// Đọc biến môi trường từ file .env vào process.env
dotenv.config();

/**
 * Xây dựng cấu hình kết nối cho PostgreSQL Pool.
 *
 * Hỗ trợ 2 cách cấu hình:
 * 1. Dùng DATABASE_URL (connection string đầy đủ) — ưu tiên nếu có
 * 2. Dùng các biến riêng lẻ: PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD
 *
 * Nếu biến PGSSLMODE=require, SSL được bật với rejectUnauthorized=false
 * (phù hợp cho môi trường cloud như Render, Railway).
 *
 * @returns Đối tượng PoolConfig cho thư viện pg
 */
function buildPoolConfig(): PoolConfig {
  // Cấu hình SSL: chỉ bật khi biến PGSSLMODE được đặt thành "require"
  const ssl =
    process.env.PGSSLMODE === "require"
      ? { rejectUnauthorized: false }
      : undefined;

  // Ưu tiên sử dụng DATABASE_URL nếu được cung cấp
  if (process.env.DATABASE_URL) {
    return {
      connectionString: process.env.DATABASE_URL,
      ssl
    };
  }

  // Nếu không có DATABASE_URL, dùng các biến riêng lẻ với giá trị mặc định
  return {
    host: process.env.PGHOST ?? "localhost",
    port: Number(process.env.PGPORT ?? 5432),
    database: process.env.PGDATABASE ?? "vimes_inventory",
    user: process.env.PGUSER ?? "postgres",
    password: process.env.PGPASSWORD ?? "postgres",
    ssl
  };
}

/**
 * Connection pool PostgreSQL dùng chung cho toàn ứng dụng.
 * Được tạo một lần khi module được import lần đầu.
 *
 * Pool tự động quản lý số lượng kết nối (mặc định tối đa 10),
 * giúp tối ưu hiệu suất khi xử lý nhiều request đồng thời.
 */
export const pool = new Pool(buildPoolConfig());
