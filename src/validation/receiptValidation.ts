/**
 * @file receiptValidation.ts
 * @description Validation dữ liệu phiếu nhập kho — thu thập TẤT CẢ lỗi trước khi throw.
 *              Server tự tính totalAmount, không tin tưởng giá trị client.
 */

import type { ReceiptInput, ReceiptItemInput } from "../domain/receipt";
import { ValidationError } from "../errors";
import { roundMoney } from "../utils/money";

/** Cấu trúc lỗi validation cho một trường */
export interface FieldError {
  field: string;
  message: string;
}

type RawObject = Record<string, unknown>;

interface StringOptions {
  required?: boolean;
  maxLength?: number;
}

interface NumberOptions {
  required?: boolean;
  min?: number;
  greaterThan?: number;
}

/** Kiểm tra value có phải plain object (không phải null/array) */
function isObject(value: unknown): value is RawObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Đọc và validate trường chuỗi — trim, kiểm tra required/maxLength.
 * Trả về null nếu rỗng (cho trường tùy chọn).
 */
function readString(
  source: RawObject,
  field: string,
  label: string,
  errors: FieldError[],
  options: StringOptions = {}
): string | null {
  const rawValue = source[field];
  const value =
    rawValue === undefined || rawValue === null ? "" : String(rawValue).trim();

  if (options.required && !value) {
    errors.push({ field, message: `${label} là bắt buộc` });
    return null;
  }

  if (value && options.maxLength && value.length > options.maxLength) {
    errors.push({
      field,
      message: `${label} không được vượt quá ${options.maxLength} ký tự`
    });
  }

  return value || null;
}

/**
 * Đọc và validate trường ngày — kiểm tra định dạng YYYY-MM-DD.
 * Thêm T00:00:00.000Z khi parse để tránh lỗi timezone.
 */
function readDate(
  source: RawObject,
  field: string,
  label: string,
  errors: FieldError[]
): string | null {
  const value = readString(source, field, label, errors, { required: true });

  if (!value) {
    return null;
  }

  const time = Date.parse(`${value}T00:00:00.000Z`);
  if (Number.isNaN(time)) {
    errors.push({ field, message: `${label} không đúng định dạng ngày` });
    return null;
  }

  return value;
}

/**
 * Đọc và validate trường số — hỗ trợ cả string lẫn number input.
 * Dùng Number.isFinite() để loại trừ NaN, Infinity.
 */
function readNumber(
  source: RawObject,
  field: string,
  label: string,
  errors: FieldError[],
  options: NumberOptions = {}
): number | null {
  const rawValue = source[field];

  if (rawValue === undefined || rawValue === null || rawValue === "") {
    if (options.required) {
      errors.push({ field, message: `${label} là bắt buộc` });
    }
    return null;
  }

  const value = Number(rawValue);
  if (!Number.isFinite(value)) {
    errors.push({ field, message: `${label} phải là số hợp lệ` });
    return null;
  }

  if (options.greaterThan !== undefined && value <= options.greaterThan) {
    errors.push({
      field,
      message: `${label} phải lớn hơn ${options.greaterThan}`
    });
  }

  if (options.min !== undefined && value < options.min) {
    errors.push({ field, message: `${label} không được nhỏ hơn ${options.min}` });
  }

  return value;
}

/**
 * Parse một dòng hàng hóa — validate các trường và tính thành tiền.
 * amount = actualQuantity × unitPrice (server tự tính).
 */
function parseItem(
  source: unknown,
  index: number,
  errors: FieldError[]
): ReceiptItemInput | null {
  const fieldPrefix = `items[${index}]`;

  if (!isObject(source)) {
    errors.push({ field: fieldPrefix, message: "Dòng hàng không hợp lệ" });
    return null;
  }

  const productName = readString(source, "productName", "Tên hàng hóa", errors, { required: true });
  const productCode = readString(source, "productCode", "Mã số", errors, { maxLength: 60 });
  const unit = readString(source, "unit", "Đơn vị tính", errors, { required: true });
  const documentQuantity = readNumber(source, "documentQuantity", "Số lượng theo chứng từ", errors, { min: 0 });
  const actualQuantity = readNumber(source, "actualQuantity", "Số lượng thực nhập", errors, { required: true, greaterThan: 0 });
  const unitPrice = readNumber(source, "unitPrice", "Đơn giá", errors, { required: true, min: 0 });

  if (!productName || !unit || actualQuantity === null || unitPrice === null) {
    return null;
  }

  return {
    productName,
    productCode,
    unit,
    documentQuantity,
    actualQuantity,
    unitPrice,
    amount: roundMoney(actualQuantity * unitPrice)
  };
}

/**
 * Parse và validate toàn bộ phiếu nhập kho từ request body.
 *
 * Quy trình:
 * 1. Kiểm tra payload là JSON object
 * 2. Validate từng trường header
 * 3. Kiểm tra items có ít nhất 1 dòng
 * 4. Parse từng dòng hàng
 * 5. Throw ValidationError nếu có lỗi (chứa TẤT CẢ lỗi)
 * 6. Tính totalAmount = tổng thành tiền (server tự tính)
 *
 * @throws {ValidationError} nếu dữ liệu không hợp lệ
 */
export function parseReceiptInput(payload: unknown): ReceiptInput {
  const errors: FieldError[] = [];

  if (!isObject(payload)) {
    throw new ValidationError([
      { field: "body", message: "Payload phải là JSON object" }
    ]);
  }

  // Validate các trường header phiếu nhập kho
  const unitName = readString(payload, "unitName", "Đơn vị", errors, { required: true });
  const departmentName = readString(payload, "departmentName", "Bộ phận", errors);
  const receiptNo = readString(payload, "receiptNo", "Số phiếu", errors, { required: true, maxLength: 50 });
  const receiptDate = readDate(payload, "receiptDate", "Ngày nhập", errors);
  const deliveryPerson = readString(payload, "deliveryPerson", "Người giao hàng", errors, { required: true });
  const sourceDocumentNo = readString(payload, "sourceDocumentNo", "Số chứng từ gốc", errors);
  const warehouseName = readString(payload, "warehouseName", "Kho nhập", errors, { required: true });
  const warehouseLocation = readString(payload, "warehouseLocation", "Địa điểm kho", errors);
  const debitAccount = readString(payload, "debitAccount", "Tài khoản Nợ", errors, { maxLength: 30 });
  const creditAccount = readString(payload, "creditAccount", "Tài khoản Có", errors, { maxLength: 30 });
  const totalAmountWords = readString(payload, "totalAmountWords", "Tổng số tiền bằng chữ", errors);
  const notes = readString(payload, "notes", "Ghi chú", errors);

  // Validate danh sách dòng hàng hóa
  const rawItems = Array.isArray(payload.items) ? payload.items : [];
  if (rawItems.length === 0) {
    errors.push({ field: "items", message: "Phiếu nhập cần ít nhất một dòng hàng" });
  }

  const items = rawItems
    .map((item, index) => parseItem(item, index, errors))
    .filter((item): item is ReceiptItemInput => item !== null);

  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  return {
    unitName: unitName as string,
    departmentName,
    receiptNo: receiptNo as string,
    receiptDate: receiptDate as string,
    deliveryPerson: deliveryPerson as string,
    sourceDocumentNo,
    warehouseName: warehouseName as string,
    warehouseLocation,
    debitAccount,
    creditAccount,
    // Server tự tính tổng tiền — KHÔNG dùng giá trị từ client
    totalAmount: roundMoney(items.reduce((total, item) => total + item.amount, 0)),
    totalAmountWords,
    notes,
    items
  };
}
