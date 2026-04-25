const currencyFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0
});

const form = document.querySelector("#receipt-form");
const itemsBody = document.querySelector("#items-body");
const addItemButton = document.querySelector("#add-item");
const resetButton = document.querySelector("#reset-form");
const reloadButton = document.querySelector("#reload-list");
const totalAmount = document.querySelector("#total-amount");
const statusLine = document.querySelector("#form-status");
const receiptList = document.querySelector("#receipt-list");
const receiptDetail = document.querySelector("#receipt-detail");

function formatCurrency(value) {
  return currencyFormatter.format(Number.isFinite(value) ? value : 0);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };

    return entities[character];
  });
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function fieldValue(name) {
  const field = document.querySelector(`[data-field="${name}"]`);
  return field ? field.value.trim() : "";
}

function setFieldValue(name, value) {
  const field = document.querySelector(`[data-field="${name}"]`);
  if (field) {
    field.value = value;
  }
}

function numberValue(row, name) {
  const input = row.querySelector(`[data-item-field="${name}"]`);
  if (!input || input.value === "") {
    return null;
  }

  const value = Number(input.value);
  return Number.isFinite(value) ? value : null;
}

function setStatus(message, type = "") {
  statusLine.textContent = message;
  statusLine.className = `form-status ${type}`.trim();
}

function renumberRows() {
  [...itemsBody.querySelectorAll("tr")].forEach((row, index) => {
    row.querySelector(".row-index").textContent = String(index + 1);
  });
}

function calculateTotals() {
  let total = 0;

  [...itemsBody.querySelectorAll("tr")].forEach((row) => {
    const actualQuantity = numberValue(row, "actualQuantity") ?? 0;
    const unitPrice = numberValue(row, "unitPrice") ?? 0;
    const amount = actualQuantity * unitPrice;
    total += amount;
    row.querySelector(".line-amount").textContent = formatCurrency(amount);
  });

  totalAmount.textContent = formatCurrency(total);
}

function itemInput(name, type = "text", attributes = {}) {
  const input = document.createElement("input");
  input.dataset.itemField = name;
  input.type = type;

  for (const [key, value] of Object.entries(attributes)) {
    input.setAttribute(key, value);
  }

  if (type === "number") {
    input.addEventListener("input", calculateTotals);
  }

  return input;
}

function addItemRow(item = {}) {
  const row = document.createElement("tr");

  const cells = [
    document.createElement("td"),
    document.createElement("td"),
    document.createElement("td"),
    document.createElement("td"),
    document.createElement("td"),
    document.createElement("td"),
    document.createElement("td"),
    document.createElement("td"),
    document.createElement("td")
  ];

  const index = document.createElement("span");
  index.className = "row-index";
  cells[0].append(index);

  const productName = itemInput("productName");
  productName.value = item.productName ?? "";
  productName.required = true;
  cells[1].append(productName);

  const productCode = itemInput("productCode");
  productCode.value = item.productCode ?? "";
  cells[2].append(productCode);

  const unit = itemInput("unit");
  unit.value = item.unit ?? "";
  unit.required = true;
  cells[3].append(unit);

  const documentQuantity = itemInput("documentQuantity", "number", {
    min: "0",
    step: "0.001"
  });
  documentQuantity.value = item.documentQuantity ?? "";
  cells[4].append(documentQuantity);

  const actualQuantity = itemInput("actualQuantity", "number", {
    min: "0.001",
    step: "0.001"
  });
  actualQuantity.value = item.actualQuantity ?? "";
  actualQuantity.required = true;
  cells[5].append(actualQuantity);

  const unitPrice = itemInput("unitPrice", "number", {
    min: "0",
    step: "100"
  });
  unitPrice.value = item.unitPrice ?? "";
  unitPrice.required = true;
  cells[6].append(unitPrice);

  const amount = document.createElement("output");
  amount.className = "line-amount";
  amount.textContent = formatCurrency(0);
  cells[7].append(amount);

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "remove-row";
  removeButton.title = "Xóa dòng";
  removeButton.setAttribute("aria-label", "Xóa dòng");
  removeButton.textContent = "×";
  removeButton.addEventListener("click", () => {
    if (itemsBody.children.length === 1) {
      row.querySelectorAll("input").forEach((input) => {
        input.value = "";
      });
    } else {
      row.remove();
    }

    renumberRows();
    calculateTotals();
  });
  cells[8].append(removeButton);

  cells.forEach((cell) => row.append(cell));
  itemsBody.append(row);
  renumberRows();
  calculateTotals();
}

function collectItems() {
  return [...itemsBody.querySelectorAll("tr")].map((row) => {
    const value = (name) => {
      const input = row.querySelector(`[data-item-field="${name}"]`);
      return input ? input.value.trim() : "";
    };

    return {
      productName: value("productName"),
      productCode: value("productCode"),
      unit: value("unit"),
      documentQuantity: value("documentQuantity"),
      actualQuantity: value("actualQuantity"),
      unitPrice: value("unitPrice")
    };
  });
}

function collectPayload() {
  return {
    unitName: fieldValue("unitName"),
    departmentName: fieldValue("departmentName"),
    receiptNo: fieldValue("receiptNo"),
    receiptDate: fieldValue("receiptDate"),
    deliveryPerson: fieldValue("deliveryPerson"),
    sourceDocumentNo: fieldValue("sourceDocumentNo"),
    warehouseName: fieldValue("warehouseName"),
    warehouseLocation: fieldValue("warehouseLocation"),
    debitAccount: fieldValue("debitAccount"),
    creditAccount: fieldValue("creditAccount"),
    totalAmountWords: fieldValue("totalAmountWords"),
    notes: fieldValue("notes"),
    items: collectItems()
  };
}

function errorMessage(payload) {
  const detailMessages = payload?.error?.details
    ?.map((detail) => detail.message)
    .filter(Boolean);

  if (detailMessages?.length) {
    return detailMessages.join("; ");
  }

  return payload?.error?.message ?? "Không thể xử lý yêu cầu";
}

async function submitReceipt(event) {
  event.preventDefault();
  setStatus("Đang lưu...", "");

  const response = await fetch("/api/receipts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(collectPayload())
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    setStatus(errorMessage(payload), "error");
    return;
  }

  setStatus(`Đã lưu phiếu ${payload.data.receiptNo}`, "success");
  await loadReceipts();
}

function resetForm() {
  form.reset();
  itemsBody.innerHTML = "";
  setFieldValue("receiptDate", today());
  addItemRow();
  setStatus("");
}

async function loadReceiptDetail(id) {
  receiptDetail.textContent = "Đang tải...";
  const response = await fetch(`/api/receipts/${id}`);
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    receiptDetail.innerHTML = `<p class="empty-state">${errorMessage(payload)}</p>`;
    return;
  }

  const receipt = payload.data;
  receiptDetail.innerHTML = `
    <div class="detail-lines">
      <div class="detail-line"><span>Số phiếu</span><b>${escapeHtml(receipt.receiptNo)}</b></div>
      <div class="detail-line"><span>Ngày nhập</span><b>${escapeHtml(receipt.receiptDate)}</b></div>
      <div class="detail-line"><span>Kho</span><b>${escapeHtml(receipt.warehouseName)}</b></div>
      <div class="detail-line"><span>Người giao</span><b>${escapeHtml(receipt.deliveryPerson)}</b></div>
      <div class="detail-line"><span>Số dòng</span><b>${receipt.items.length}</b></div>
      <div class="detail-line"><span>Tổng tiền</span><b>${formatCurrency(receipt.totalAmount)}</b></div>
    </div>
  `;
}

async function loadReceipts() {
  receiptList.textContent = "Đang tải...";
  receiptDetail.textContent = "";

  const response = await fetch("/api/receipts");
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    receiptList.innerHTML = `<p class="empty-state">${errorMessage(payload)}</p>`;
    return;
  }

  if (payload.data.length === 0) {
    receiptList.innerHTML = '<p class="empty-state">Chưa có phiếu nhập nào.</p>';
    return;
  }

  receiptList.innerHTML = "";
  for (const receipt of payload.data) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "receipt-item";
    button.innerHTML = `
      <strong>${escapeHtml(receipt.receiptNo)}</strong>
      <span>${escapeHtml(receipt.receiptDate)} · ${escapeHtml(receipt.warehouseName)}</span>
      <span>${receipt.itemCount} dòng · ${formatCurrency(receipt.totalAmount)}</span>
    `;
    button.addEventListener("click", () => {
      void loadReceiptDetail(receipt.id);
    });
    receiptList.append(button);
  }
}

addItemButton.addEventListener("click", () => addItemRow());
resetButton.addEventListener("click", resetForm);
reloadButton.addEventListener("click", () => {
  void loadReceipts();
});
form.addEventListener("submit", (event) => {
  void submitReceipt(event);
});

resetForm();
void loadReceipts();
