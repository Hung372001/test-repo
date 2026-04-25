import type {
  ReceiptInput,
  ReceiptRecord,
  ReceiptRepository,
  ReceiptSummary
} from "../src/domain/receipt";
import { ReceiptService } from "../src/services/receiptService";

class FakeReceiptRepository implements ReceiptRepository {
  savedReceipt: ReceiptInput | null = null;
  receipts = new Map<number, ReceiptRecord>();

  async create(input: ReceiptInput): Promise<ReceiptRecord> {
    this.savedReceipt = input;

    const record: ReceiptRecord = {
      id: 1,
      ...input,
      items: input.items.map((item, index) => ({
        id: index + 1,
        lineNo: index + 1,
        ...item
      })),
      createdAt: "2026-04-25T00:00:00.000Z",
      updatedAt: "2026-04-25T00:00:00.000Z"
    };

    this.receipts.set(record.id, record);
    return record;
  }

  async findById(id: number): Promise<ReceiptRecord | null> {
    return this.receipts.get(id) ?? null;
  }

  async list(): Promise<ReceiptSummary[]> {
    return [...this.receipts.values()].map((receipt) => ({
      id: receipt.id,
      receiptNo: receipt.receiptNo,
      receiptDate: receipt.receiptDate,
      unitName: receipt.unitName,
      warehouseName: receipt.warehouseName,
      deliveryPerson: receipt.deliveryPerson,
      totalAmount: receipt.totalAmount,
      itemCount: receipt.items.length,
      createdAt: receipt.createdAt
    }));
  }
}

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    unitName: "Công ty VIMES",
    departmentName: "Kho vận",
    receiptNo: "PNK-001",
    receiptDate: "2026-04-25",
    deliveryPerson: "Nguyễn Văn A",
    sourceDocumentNo: "CT-001",
    warehouseName: "Kho chính",
    warehouseLocation: "Hà Nội",
    debitAccount: "152",
    creditAccount: "331",
    totalAmountWords: "Bốn mươi nghìn đồng",
    notes: "",
    items: [
      {
        productName: "Vật tư A",
        productCode: "VT-A",
        unit: "cái",
        documentQuantity: "2",
        actualQuantity: "2",
        unitPrice: "12500"
      },
      {
        productName: "Vật tư B",
        productCode: "VT-B",
        unit: "kg",
        documentQuantity: "1.5",
        actualQuantity: "1.5",
        unitPrice: "10000"
      }
    ],
    ...overrides
  };
}

describe("ReceiptService", () => {
  it("validates, normalizes and calculates receipt total before saving", async () => {
    const repository = new FakeReceiptRepository();
    const service = new ReceiptService(repository);

    const receipt = await service.createReceipt(validPayload());

    expect(repository.savedReceipt?.totalAmount).toBe(40000);
    expect(receipt.totalAmount).toBe(40000);
    expect(receipt.items).toHaveLength(2);
    expect(receipt.items[0]).toMatchObject({
      productName: "Vật tư A",
      actualQuantity: 2,
      unitPrice: 12500,
      amount: 25000
    });
  });

  it("rejects a receipt without item rows", async () => {
    const repository = new FakeReceiptRepository();
    const service = new ReceiptService(repository);

    await expect(
      service.createReceipt(validPayload({ items: [] }))
    ).rejects.toMatchObject({
      statusCode: 400,
      details: expect.arrayContaining([
        expect.objectContaining({ field: "items" })
      ])
    });
  });

  it("rejects invalid item quantity", async () => {
    const repository = new FakeReceiptRepository();
    const service = new ReceiptService(repository);
    const payload = validPayload({
      items: [
        {
          productName: "Vật tư A",
          unit: "cái",
          actualQuantity: "0",
          unitPrice: "1000"
        }
      ]
    });

    await expect(service.createReceipt(payload)).rejects.toMatchObject({
      statusCode: 400,
      details: expect.arrayContaining([
        expect.objectContaining({
          field: "actualQuantity"
        })
      ])
    });
  });

  it("returns a saved receipt by id", async () => {
    const repository = new FakeReceiptRepository();
    const service = new ReceiptService(repository);
    await service.createReceipt(validPayload());

    await expect(service.getReceipt(1)).resolves.toMatchObject({
      id: 1,
      receiptNo: "PNK-001"
    });
  });

  it("rejects invalid or missing ids", async () => {
    const repository = new FakeReceiptRepository();
    const service = new ReceiptService(repository);

    await expect(service.getReceipt("abc")).rejects.toMatchObject({
      statusCode: 400
    });
    await expect(service.getReceipt(99)).rejects.toMatchObject({
      statusCode: 404
    });
  });
});
