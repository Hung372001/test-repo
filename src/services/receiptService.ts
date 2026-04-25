/**
 * @file receiptService.ts
 * @description Tầng Service (nghiệp vụ) cho phiếu nhập kho.
 *              Đứng giữa Routes (HTTP) và Repository (Database).
 *              Chịu trách nhiệm: validate input, áp dụng business rules, gọi repository.
 */

import type {
  ReceiptRecord,
  ReceiptRepository,
  ReceiptSummary
} from "../domain/receipt";
import { NotFoundError, ValidationError } from "../errors";
import { parseReceiptInput } from "../validation/receiptValidation";

/**
 * Service xử lý nghiệp vụ phiếu nhập kho.
 *
 * Sử dụng Dependency Injection — nhận ReceiptRepository qua constructor.
 * Nhờ vậy có thể mock repository trong unit test (không cần database thật).
 */
export class ReceiptService {
  constructor(private readonly receiptRepository: ReceiptRepository) {}

  /**
   * Tạo phiếu nhập kho mới.
   *
   * Quy trình:
   * 1. Validate và parse payload thô (unknown) → ReceiptInput
   * 2. Gọi repository.create() để lưu vào database
   *
   * @param payload - Dữ liệu thô từ request body (chưa validate)
   * @returns Phiếu nhập kho đã lưu (có id, timestamps)
   * @throws {ValidationError} nếu dữ liệu không hợp lệ
   * @throws {ConflictError} nếu số phiếu đã tồn tại
   */
  async createReceipt(payload: unknown): Promise<ReceiptRecord> {
    const receipt = parseReceiptInput(payload);
    return this.receiptRepository.create(receipt);
  }

  /**
   * Lấy chi tiết phiếu nhập kho theo ID.
   *
   * Quy trình:
   * 1. Validate ID (phải là số nguyên dương)
   * 2. Gọi repository.findById()
   * 3. Throw NotFoundError nếu không tìm thấy
   *
   * @param idInput - ID phiếu (có thể là string từ URL params)
   * @returns Phiếu nhập kho đầy đủ (header + items)
   * @throws {ValidationError} nếu ID không hợp lệ
   * @throws {NotFoundError} nếu không tìm thấy phiếu
   */
  async getReceipt(idInput: string | number): Promise<ReceiptRecord> {
    const id = Number(idInput);

    // Validate: ID phải là số nguyên dương
    if (!Number.isInteger(id) || id <= 0) {
      throw new ValidationError([
        { field: "id", message: "Id phiếu nhập không hợp lệ" }
      ]);
    }

    const receipt = await this.receiptRepository.findById(id);
    if (!receipt) {
      throw new NotFoundError("Không tìm thấy phiếu nhập kho");
    }

    return receipt;
  }

  /**
   * Lấy danh sách tóm tắt tất cả phiếu nhập kho.
   * Delegate trực tiếp cho repository (không có logic nghiệp vụ bổ sung).
   *
   * @returns Mảng ReceiptSummary (tối đa 100 phiếu gần nhất)
   */
  async listReceipts(): Promise<ReceiptSummary[]> {
    return this.receiptRepository.list();
  }
}
