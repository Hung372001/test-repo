# Bài test lập trình VIMES - Quản lý phiếu nhập kho

Ứng dụng TypeScript/Node.js/Express cho phép nhập phiếu nhập kho theo mẫu 01-VT, lưu dữ liệu vào PostgreSQL và có unit test cho nghiệp vụ tạo phiếu.

## Chức năng

- Thiết kế CSDL PostgreSQL cho phiếu nhập kho và các dòng hàng hóa.
- Giao diện nhập liệu trên trình duyệt, thêm/xóa dòng hàng và tính tổng tạm thời.
- API Express để tạo phiếu, liệt kê phiếu và xem chi tiết.
- Backend validate dữ liệu và tự tính tổng tiền trước khi lưu.
- Unit test cho validation, tính tổng và truy xuất phiếu.

## Thiết kế cơ sở dữ liệu

Schema nằm tại [database/schema.sql](./database/schema.sql).

- `inventory_receipts`: lưu thông tin đầu phiếu gồm đơn vị, bộ phận, số phiếu, ngày nhập, người giao, kho, tài khoản Nợ/Có, tổng tiền và ghi chú.
- `inventory_receipt_items`: lưu chi tiết hàng hóa của từng phiếu gồm tên hàng, mã số, đơn vị tính, số lượng theo chứng từ, số lượng thực nhập, đơn giá và thành tiền.
- Quan hệ `inventory_receipts.id` 1-n `inventory_receipt_items.receipt_id`.
- `receipt_no` là duy nhất để tránh nhập trùng số phiếu.
- `amount` ở bảng chi tiết là generated column từ `actual_quantity * unit_price`.

## Cài đặt

```powershell
npm.cmd install
```

Tạo database PostgreSQL:

```sql
CREATE DATABASE vimes_inventory;
```

Chạy schema:

```powershell
psql -d vimes_inventory -f database/schema.sql
```

Tạo file `.env` từ `.env.example` và chỉnh chuỗi kết nối nếu cần:

```env
PORT=3000
DATABASE_URL=postgres://postgres:postgres@localhost:5432/vimes_inventory
```

## Chạy ứng dụng

```powershell
npm.cmd run dev
```

Mở `http://localhost:3000`.

## API

- `GET /health`
- `GET /api/receipts`
- `GET /api/receipts/:id`
- `POST /api/receipts`

Ví dụ payload tạo phiếu:

```json
{
  "unitName": "Công ty VIMES",
  "departmentName": "Kho vận",
  "receiptNo": "PNK-001",
  "receiptDate": "2026-04-25",
  "deliveryPerson": "Nguyễn Văn A",
  "sourceDocumentNo": "CT-001",
  "warehouseName": "Kho chính",
  "warehouseLocation": "Hà Nội",
  "debitAccount": "152",
  "creditAccount": "331",
  "totalAmountWords": "Bốn mươi nghìn đồng",
  "items": [
    {
      "productName": "Vật tư A",
      "productCode": "VT-A",
      "unit": "cái",
      "documentQuantity": 2,
      "actualQuantity": 2,
      "unitPrice": 12500
    }
  ]
}
```

## Kiểm thử

```powershell
npm.cmd test
```

Kiểm tra TypeScript:

```powershell
npm.cmd run typecheck
```
