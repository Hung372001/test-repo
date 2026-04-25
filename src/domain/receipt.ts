/**
 * @file receipt.ts
 * @description Định nghĩa các kiểu dữ liệu (types/interfaces) cho domain phiếu nhập kho.
 *              Đây là tầng domain — chỉ chứa cấu trúc dữ liệu thuần túy,
 *              không phụ thuộc vào framework hay database cụ thể.
 */

// ============================================================================
// INPUT TYPES — Dữ liệu đầu vào từ client
// ============================================================================

/**
 * Dữ liệu đầu vào cho một dòng hàng hóa trong phiếu nhập kho.
 * Được gửi từ client khi tạo phiếu mới.
 */
export interface ReceiptItemInput {
  /** Tên hàng hóa / vật tư (bắt buộc) */
  productName: string;
  /** Mã số hàng hóa (tùy chọn) */
  productCode: string | null;
  /** Đơn vị tính: cái, kg, m, ... (bắt buộc) */
  unit: string;
  /** Số lượng theo chứng từ gốc (tùy chọn, có thể null nếu không có chứng từ) */
  documentQuantity: number | null;
  /** Số lượng thực nhập vào kho (bắt buộc, phải > 0) */
  actualQuantity: number;
  /** Đơn giá của hàng hóa (bắt buộc, >= 0) */
  unitPrice: number;
  /** Thành tiền = actualQuantity × unitPrice (được tính tự động ở server) */
  amount: number;
}

/**
 * Dữ liệu đầu vào cho phiếu nhập kho (header + danh sách hàng hóa).
 * Được gửi từ client khi tạo phiếu mới.
 */
export interface ReceiptInput {
  /** Tên đơn vị (công ty, tổ chức) */
  unitName: string;
  /** Tên bộ phận sử dụng (tùy chọn) */
  departmentName: string | null;
  /** Số phiếu nhập kho — duy nhất, không trùng lặp */
  receiptNo: string;
  /** Ngày lập phiếu nhập kho (định dạng YYYY-MM-DD) */
  receiptDate: string;
  /** Họ tên người giao hàng */
  deliveryPerson: string;
  /** Số chứng từ gốc kèm theo (hóa đơn, phiếu giao, ...) (tùy chọn) */
  sourceDocumentNo: string | null;
  /** Tên kho nhập hàng */
  warehouseName: string;
  /** Địa điểm kho (tùy chọn) */
  warehouseLocation: string | null;
  /** Tài khoản Nợ trong hạch toán kế toán (tùy chọn) */
  debitAccount: string | null;
  /** Tài khoản Có trong hạch toán kế toán (tùy chọn) */
  creditAccount: string | null;
  /** Tổng số tiền của phiếu (được tính tự động = tổng thành tiền các dòng hàng) */
  totalAmount: number;
  /** Tổng số tiền viết bằng chữ (tùy chọn) */
  totalAmountWords: string | null;
  /** Ghi chú thêm (tùy chọn) */
  notes: string | null;
  /** Danh sách các dòng hàng hóa (ít nhất 1 dòng) */
  items: ReceiptItemInput[];
}

// ============================================================================
// RECORD TYPES — Dữ liệu đã lưu trong database (có thêm id, timestamps)
// ============================================================================

/**
 * Dòng hàng hóa đã lưu trong database.
 * Kế thừa toàn bộ trường từ ReceiptItemInput, thêm id và số thứ tự dòng.
 */
export interface ReceiptItemRecord extends ReceiptItemInput {
  /** ID tự tăng trong database */
  id: number;
  /** Số thứ tự dòng trong phiếu (1, 2, 3, ...) */
  lineNo: number;
}

/**
 * Phiếu nhập kho đã lưu trong database.
 * Kế thừa toàn bộ trường từ ReceiptInput (trừ items), thêm id và timestamps.
 */
export interface ReceiptRecord extends Omit<ReceiptInput, "items"> {
  /** ID tự tăng trong database */
  id: number;
  /** Thời điểm tạo phiếu (ISO 8601) */
  createdAt: string;
  /** Thời điểm cập nhật lần cuối (ISO 8601) */
  updatedAt: string;
  /** Danh sách các dòng hàng hóa đã lưu (có id và lineNo) */
  items: ReceiptItemRecord[];
}

// ============================================================================
// SUMMARY TYPE — Dữ liệu tóm tắt cho danh sách phiếu
// ============================================================================

/**
 * Dữ liệu tóm tắt của phiếu nhập kho, dùng cho danh sách hiển thị.
 * Chỉ chứa các trường cần thiết để hiển thị overview, không bao gồm chi tiết hàng hóa.
 */
export interface ReceiptSummary {
  id: number;
  /** Số phiếu nhập */
  receiptNo: string;
  /** Ngày nhập kho */
  receiptDate: string;
  /** Tên đơn vị */
  unitName: string;
  /** Tên kho nhập */
  warehouseName: string;
  /** Người giao hàng */
  deliveryPerson: string;
  /** Tổng số tiền */
  totalAmount: number;
  /** Số lượng dòng hàng hóa trong phiếu */
  itemCount: number;
  /** Thời điểm tạo phiếu */
  createdAt: string;
}

// ============================================================================
// REPOSITORY INTERFACE — Hợp đồng truy xuất dữ liệu (Repository Pattern)
// ============================================================================

/**
 * Interface định nghĩa các thao tác truy xuất dữ liệu phiếu nhập kho.
 *
 * Sử dụng Repository Pattern để tách biệt logic nghiệp vụ (Service)
 * khỏi chi tiết truy xuất database (Repository).
 * Giúp dễ dàng mock trong unit test và thay đổi database engine khi cần.
 */
export interface ReceiptRepository {
  /** Tạo phiếu nhập kho mới (bao gồm header và các dòng hàng hóa) */
  create(input: ReceiptInput): Promise<ReceiptRecord>;
  /** Tìm phiếu nhập kho theo ID. Trả về null nếu không tìm thấy */
  findById(id: number): Promise<ReceiptRecord | null>;
  /** Lấy danh sách tóm tắt tất cả phiếu nhập kho (tối đa 100 phiếu gần nhất) */
  list(): Promise<ReceiptSummary[]>;
}
