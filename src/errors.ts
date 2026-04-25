/**
 * @file errors.ts
 * @description Định nghĩa các lớp lỗi tùy chỉnh (custom error classes) cho ứng dụng.
 *              Mỗi lớp lỗi tương ứng với một mã HTTP status code cụ thể,
 *              giúp error handler middleware trả về response thống nhất.
 */

/**
 * Lớp lỗi cơ sở cho toàn ứng dụng.
 *
 * Kế thừa từ Error gốc của JavaScript, bổ sung thêm:
 * - statusCode: mã HTTP tương ứng (400, 404, 409, 500, ...)
 * - details: thông tin chi tiết bổ sung (ví dụ: danh sách lỗi validation)
 *
 * Middleware xử lý lỗi trong app.ts sẽ nhận diện AppError
 * và tự động trả về JSON response với status code phù hợp.
 */
export class AppError extends Error {
  constructor(
    /** Mã HTTP status code (400, 404, 409, ...) */
    public readonly statusCode: number,
    /** Thông báo lỗi chính */
    message: string,
    /** Thông tin chi tiết bổ sung (tùy chọn) — ví dụ: mảng các lỗi validation */
    public readonly details?: unknown
  ) {
    super(message);
    // Đặt tên class đúng cho Error.name (giúp debug và log chính xác)
    this.name = new.target.name;
  }
}

/**
 * Lỗi validation dữ liệu đầu vào — HTTP 400 Bad Request.
 *
 * Được ném ra khi dữ liệu từ client không hợp lệ.
 * Trường `details` chứa mảng các lỗi chi tiết theo từng trường.
 *
 * @example
 * throw new ValidationError([
 *   { field: "receiptNo", message: "Số phiếu là bắt buộc" },
 *   { field: "items", message: "Phiếu cần ít nhất một dòng hàng" }
 * ]);
 */
export class ValidationError extends AppError {
  constructor(details: unknown) {
    super(400, "Dữ liệu không hợp lệ", details);
  }
}

/**
 * Lỗi không tìm thấy tài nguyên — HTTP 404 Not Found.
 *
 * Được ném ra khi tìm kiếm phiếu nhập kho theo ID nhưng không tồn tại.
 *
 * @example
 * throw new NotFoundError("Không tìm thấy phiếu nhập kho");
 */
export class NotFoundError extends AppError {
  constructor(message = "Không tìm thấy dữ liệu") {
    super(404, message);
  }
}

/**
 * Lỗi xung đột dữ liệu — HTTP 409 Conflict.
 *
 * Được ném ra khi tạo phiếu mới nhưng số phiếu đã tồn tại (vi phạm UNIQUE constraint).
 *
 * @example
 * throw new ConflictError("Số phiếu đã tồn tại");
 */
export class ConflictError extends AppError {
  constructor(message = "Dữ liệu đã tồn tại") {
    super(409, message);
  }
}
