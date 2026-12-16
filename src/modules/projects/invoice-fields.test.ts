import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseInvoiceDate,
  parseInvoiceKind,
  parseInvoiceMatch,
  parseInvoiceMoney,
} from "@/modules/projects/invoice-fields";

describe("invoice-fields", () => {
  it("parse loại đầu vào / đầu ra", () => {
    assert.equal(parseInvoiceKind("dau_vao"), "dau_vao");
    assert.equal(parseInvoiceKind("dau_ra"), "dau_ra");
    assert.throws(() => parseInvoiceKind("khac"));
  });

  it("parse ngày và tiền", () => {
    assert.equal(parseInvoiceDate("2026-12-15"), "2026-12-15");
    assert.throws(() => parseInvoiceDate("15/12/2026"));
    assert.equal(parseInvoiceMoney("1.234.567", "tiền"), 1234567n);
    assert.equal(parseInvoiceMoney("0", "VAT"), 0n);
  });

  it("parse đối chiếu — lệch cần lý do ở tầng service", () => {
    assert.equal(parseInvoiceMatch(""), "chua_doi_chieu");
    assert.equal(parseInvoiceMatch("khop"), "khop");
    assert.equal(parseInvoiceMatch("lech"), "lech");
  });
});
