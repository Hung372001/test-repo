/**
 * @file receiptRepository.ts
 * @description Triển khai Repository Pattern cho phiếu nhập kho, sử dụng PostgreSQL qua thư viện pg (libpq).
 *              Chịu trách nhiệm thực thi SQL queries, mapping dữ liệu DB ↔ domain, và xử lý transaction.
 */

import type { Pool, PoolClient } from "pg";
import type {
  ReceiptInput,
  ReceiptItemRecord,
  ReceiptRecord,
  ReceiptRepository,
  ReceiptSummary
} from "../domain/receipt";
import { ConflictError } from "../errors";

// ============================================================================
// INTERFACES — Kiểu dữ liệu hàng (row) trả về từ PostgreSQL
// ============================================================================

/** Kiểu lỗi PostgreSQL — có thêm trường code (mã lỗi SQL) */
interface PgError extends Error {
  code?: string;
}

/** Hàng dữ liệu phiếu nhập kho từ bảng inventory_receipts */
interface ReceiptRow {
  id: string | number;
  unit_name: string;
  department_name: string | null;
  receipt_no: string;
  receipt_date: Date | string;
  delivery_person: string;
  source_document_no: string | null;
  warehouse_name: string;
  warehouse_location: string | null;
  debit_account: string | null;
  credit_account: string | null;
  /** NUMERIC trong PostgreSQL trả về string trong node-pg */
  total_amount: string | number;
  total_amount_words: string | null;
  notes: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

/** Hàng dữ liệu dòng hàng hóa từ bảng inventory_receipt_items */
interface ReceiptItemRow {
  id: string | number;
  line_no: string | number;
  product_name: string;
  product_code: string | null;
  unit: string;
  /** NUMERIC trả về string — cần Number() khi mapping */
  document_quantity: string | number | null;
  actual_quantity: string | number;
  unit_price: string | number;
  amount: string | number;
}

/** Hàng dữ liệu tóm tắt phiếu (dùng cho danh sách) */
interface ReceiptSummaryRow {
  id: string | number;
  receipt_no: string;
  receipt_date: Date | string;
  unit_name: string;
  warehouse_name: string;
  delivery_person: string;
  total_amount: string | number;
  /** COUNT() trả về string trong node-pg */
  item_count: string | number;
  created_at: Date | string;
}

// ============================================================================
// HÀM TIỆN ÍCH CHUYỂN ĐỔI DỮ LIỆU (DB Row → Domain Object)
// ============================================================================

/**
 * Chuyển giá trị NUMERIC (string | number) từ PostgreSQL sang number.
 * PostgreSQL NUMERIC trả về string qua node-pg để giữ độ chính xác.
 */
function toNumber(value: string | number | null): number | null {
  if (value === null) {
    return null;
  }
  return Number(value);
}

/**
 * Chuyển Date/string sang chuỗi ngày YYYY-MM-DD (chỉ lấy phần date).
 * Dùng cho trường receipt_date (kiểu DATE trong PostgreSQL).
 */
function toDateOnly(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return value.slice(0, 10);
}

/**
 * Chuyển Date/string sang chuỗi ISO 8601 đầy đủ (có thời gian + timezone).
 * Dùng cho trường created_at, updated_at (kiểu TIMESTAMPTZ).
 */
function toIsoString(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return new Date(value).toISOString();
}

/**
 * Map hàng dữ liệu dòng hàng hóa (DB row) → domain object (ReceiptItemRecord).
 * Chuyển snake_case → camelCase và string → number.
 */
function mapItem(row: ReceiptItemRow): ReceiptItemRecord {
  return {
    id: Number(row.id),
    lineNo: Number(row.line_no),
    productName: row.product_name,
    productCode: row.product_code,
    unit: row.unit,
    documentQuantity: toNumber(row.document_quantity),
    actualQuantity: Number(row.actual_quantity),
    unitPrice: Number(row.unit_price),
    amount: Number(row.amount)
  };
}

/**
 * Map hàng dữ liệu phiếu (DB row) + danh sách items → domain object (ReceiptRecord).
 * Chuyển snake_case → camelCase, date → ISO string, numeric → number.
 */
function mapReceipt(row: ReceiptRow, items: ReceiptItemRecord[]): ReceiptRecord {
  return {
    id: Number(row.id),
    unitName: row.unit_name,
    departmentName: row.department_name,
    receiptNo: row.receipt_no,
    receiptDate: toDateOnly(row.receipt_date),
    deliveryPerson: row.delivery_person,
    sourceDocumentNo: row.source_document_no,
    warehouseName: row.warehouse_name,
    warehouseLocation: row.warehouse_location,
    debitAccount: row.debit_account,
    creditAccount: row.credit_account,
    totalAmount: Number(row.total_amount),
    totalAmountWords: row.total_amount_words,
    notes: row.notes,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
    items
  };
}

/**
 * Kiểm tra lỗi PostgreSQL có phải vi phạm UNIQUE constraint không.
 * Mã lỗi 23505 = unique_violation (ví dụ: trùng receipt_no).
 */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as PgError).code === "23505"
  );
}

// ============================================================================
// REPOSITORY CLASS — Triển khai truy xuất dữ liệu PostgreSQL
// ============================================================================

/**
 * Repository triển khai các thao tác CRUD phiếu nhập kho trên PostgreSQL.
 *
 * Sử dụng:
 * - Connection Pool (pg.Pool) để tái sử dụng kết nối
 * - Parameterized queries ($1, $2, ...) để chống SQL Injection
 * - Transaction (BEGIN/COMMIT/ROLLBACK) khi tạo phiếu (đảm bảo atomicity)
 * - Generic type trong pool.query<T>() để type-safe kết quả
 */
export class PostgresReceiptRepository implements ReceiptRepository {
  /** Nhận Pool qua constructor — hỗ trợ Dependency Injection */
  constructor(private readonly pool: Pool) {}

  /**
   * Tạo phiếu nhập kho mới (header + items) trong một transaction.
   *
   * Quy trình:
   * 1. Lấy client từ pool → BEGIN transaction
   * 2. INSERT phiếu vào inventory_receipts → lấy lại row (RETURNING *)
   * 3. INSERT từng dòng hàng vào inventory_receipt_items
   * 4. COMMIT nếu thành công, ROLLBACK nếu có lỗi
   * 5. Nếu lỗi UNIQUE (23505) → throw ConflictError (số phiếu trùng)
   *
   * @throws {ConflictError} khi số phiếu đã tồn tại
   */
  async create(input: ReceiptInput): Promise<ReceiptRecord> {
    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");
      const receiptRow = await this.insertReceipt(client, input);
      const items = await this.insertItems(client, Number(receiptRow.id), input.items);
      await client.query("COMMIT");

      return mapReceipt(receiptRow, items);
    } catch (error) {
      await client.query("ROLLBACK");

      if (isUniqueViolation(error)) {
        throw new ConflictError("Số phiếu đã tồn tại");
      }

      throw error;
    } finally {
      // Luôn trả client về pool (kể cả khi có lỗi)
      client.release();
    }
  }

  /**
   * Tìm phiếu nhập kho theo ID — trả về null nếu không tồn tại.
   * Thực hiện 2 queries: lấy header + lấy danh sách items.
   */
  async findById(id: number): Promise<ReceiptRecord | null> {
    // Query 1: Lấy thông tin phiếu (header)
    const receiptResult = await this.pool.query<ReceiptRow>(
      `
        SELECT *
        FROM inventory_receipts
        WHERE id = $1
      `,
      [id]
    );

    if (receiptResult.rowCount === 0) {
      return null;
    }

    // Query 2: Lấy danh sách dòng hàng hóa, sắp xếp theo số thứ tự
    const itemResult = await this.pool.query<ReceiptItemRow>(
      `
        SELECT *
        FROM inventory_receipt_items
        WHERE receipt_id = $1
        ORDER BY line_no ASC
      `,
      [id]
    );

    return mapReceipt(receiptResult.rows[0], itemResult.rows.map(mapItem));
  }

  /**
   * Lấy danh sách tóm tắt phiếu nhập kho (tối đa 100 phiếu gần nhất).
   * Sử dụng LEFT JOIN + COUNT để đếm số dòng hàng cho mỗi phiếu.
   */
  async list(): Promise<ReceiptSummary[]> {
    const result = await this.pool.query<ReceiptSummaryRow>(
      `
        SELECT
          r.id,
          r.receipt_no,
          r.receipt_date,
          r.unit_name,
          r.warehouse_name,
          r.delivery_person,
          r.total_amount,
          COUNT(i.id)::INTEGER AS item_count,
          r.created_at
        FROM inventory_receipts r
        LEFT JOIN inventory_receipt_items i ON i.receipt_id = r.id
        GROUP BY r.id
        ORDER BY r.created_at DESC
        LIMIT 100
      `
    );

    return result.rows.map((row) => ({
      id: Number(row.id),
      receiptNo: row.receipt_no,
      receiptDate: toDateOnly(row.receipt_date),
      unitName: row.unit_name,
      warehouseName: row.warehouse_name,
      deliveryPerson: row.delivery_person,
      totalAmount: Number(row.total_amount),
      itemCount: Number(row.item_count),
      createdAt: toIsoString(row.created_at)
    }));
  }

  /**
   * INSERT header phiếu nhập kho vào bảng inventory_receipts.
   * Sử dụng RETURNING * để lấy lại toàn bộ row (bao gồm id, created_at tự sinh).
   * Private — chỉ được gọi bên trong transaction của create().
   */
  private async insertReceipt(
    client: PoolClient,
    input: ReceiptInput
  ): Promise<ReceiptRow> {
    const result = await client.query<ReceiptRow>(
      `
        INSERT INTO inventory_receipts (
          unit_name,
          department_name,
          receipt_no,
          receipt_date,
          delivery_person,
          source_document_no,
          warehouse_name,
          warehouse_location,
          debit_account,
          credit_account,
          total_amount,
          total_amount_words,
          notes
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        RETURNING *
      `,
      [
        input.unitName,
        input.departmentName,
        input.receiptNo,
        input.receiptDate,
        input.deliveryPerson,
        input.sourceDocumentNo,
        input.warehouseName,
        input.warehouseLocation,
        input.debitAccount,
        input.creditAccount,
        input.totalAmount,
        input.totalAmountWords,
        input.notes
      ]
    );

    return result.rows[0];
  }

  /**
   * INSERT từng dòng hàng hóa vào bảng inventory_receipt_items.
   * line_no được tính từ index (1-based) để giữ thứ tự dòng.
   * Private — chỉ được gọi bên trong transaction của create().
   *
   * Lưu ý: amount là GENERATED ALWAYS column trong DB (tự tính từ actual_quantity × unit_price),
   * nên không cần INSERT giá trị amount.
   */
  private async insertItems(
    client: PoolClient,
    receiptId: number,
    items: ReceiptInput["items"]
  ): Promise<ReceiptItemRecord[]> {
    const savedItems: ReceiptItemRecord[] = [];

    for (const [index, item] of items.entries()) {
      const result = await client.query<ReceiptItemRow>(
        `
          INSERT INTO inventory_receipt_items (
            receipt_id,
            line_no,
            product_name,
            product_code,
            unit,
            document_quantity,
            actual_quantity,
            unit_price
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING *
        `,
        [
          receiptId,
          index + 1,
          item.productName,
          item.productCode,
          item.unit,
          item.documentQuantity,
          item.actualQuantity,
          item.unitPrice
        ]
      );

      savedItems.push(mapItem(result.rows[0]));
    }

    return savedItems;
  }
}
