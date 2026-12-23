import * as XLSX from "xlsx";

/** 3 kiểu nhập trên form HĐ. */
export type ContractVarInput = "so" | "chuoi" | "doan_van";

export type ContractTemplateVar = {
  key: string;
  label: string;
  cell: string;
  input: ContractVarInput;
  /** Biến do hệ thống tính (không hiện ô nhập). */
  computed?: boolean;
};

const TOKEN = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

const COMPUTED_KEYS = new Set([
  "dieu_khoan_thanh_toan",
  "dong_gia_tri_1",
  "dong_gia_tri_2",
  "dong_gia_tri_3",
]);

/** Nhãn hiển thị kiểu nhập. */
export const NHAN_KIEU_NHAP: Record<ContractVarInput, string> = {
  so: "Số",
  chuoi: "Chuỗi",
  doan_van: "Đoạn văn",
};

export function chuanKieuNhap(raw: unknown): ContractVarInput {
  const t = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (t === "so" || t === "số" || t === "number" || t === "num") return "so";
  if (t === "doan_van" || t === "đoạn văn" || t === "textarea" || t === "ta" || t === "multi") return "doan_van";
  if (t === "chuoi" || t === "chuỗi" || t === "text" || t === "input" || t === "string") return "chuoi";
  // Tương thích bản cũ trong DB.
  if (t === "textarea") return "doan_van";
  return "chuoi";
}

function nhanTuKey(key: string) {
  return key.replace(/_/g, " ");
}

/** Một dòng mẫu: cột trái (A) + cột phải (thường D — Bên B / chữ ký). */
export type TemplateLine = {
  left: string;
  right?: string;
};

function dongTrong(line: TemplateLine) {
  return !String(line.left ?? "").trim() && !String(line.right ?? "").trim();
}

/** Dòng chỉ còn một {{bien}} (ô đệm Excel sau biến khối). */
function dongChiMotBien(line: TemplateLine) {
  if (line.right?.trim()) return false;
  return /^\{\{\s*[a-zA-Z0-9_]+\s*\}\}$/.test(String(line.left ?? "").trim());
}

/**
 * Bỏ dòng trống đệm Excel ngay sau {{bien}} đứng riêng (vd. sau điều khoản TT trước 3.2),
 * và gộp chuỗi trống còn lại còn tối đa 1 dòng.
 */
export function locDongMau(lines: TemplateLine[]): TemplateLine[] {
  const out: TemplateLine[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (dongTrong(line)) {
      const prev = lines[i - 1];
      if (prev && dongChiMotBien(prev)) continue;
      // Đang còn trong chuỗi trống sau {{bien}} (đã bỏ prev nhưng lines[i-2] là bien…)
      let j = i - 1;
      while (j >= 0 && dongTrong(lines[j])) j--;
      if (j >= 0 && dongChiMotBien(lines[j])) continue;
      const last = out[out.length - 1];
      if (last && dongTrong(last)) continue;
    }
    out.push(line);
  }
  return out;
}

function dongTuHang(row: (string | number)[]): TemplateLine {
  const cells: { i: number; text: string }[] = [];
  row.forEach((cell, i) => {
    const text = String(cell ?? "");
    if (text.trim()) cells.push({ i, text });
  });
  if (!cells.length) return { left: "" };
  if (cells.length === 1) return { left: cells[0].text };
  // Hai cột trở lên: ô đầu = trái, ô cuối = phải (Excel chữ ký A | D).
  return { left: cells[0].text, right: cells[cells.length - 1].text };
}

/**
 * Chỉ quét {{bien}} trên sheet hợp đồng — không đọc sheet danh mục.
 * Mặc định mọi biến = chuỗi; user chỉnh kiểu trên màn Cài đặt.
 */
export function scanContractTemplate(buffer: Buffer | Uint8Array): {
  sheetName: string;
  vars: ContractTemplateVar[];
  lines: TemplateLine[];
} {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const sheetName =
    wb.SheetNames.find((name) => /h[oọ]p\s*đ[oồ]ng/i.test(name)) ||
    wb.SheetNames.find((name) => !/danh\s*m[uụ]c/i.test(name)) ||
    wb.SheetNames[0];
  if (!sheetName) throw new Error("File Excel không có sheet hợp đồng.");

  const order: string[] = [];
  const seen = new Set<string>();
  const firstCell = new Map<string, string>();
  const sheet = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<(string | number)[]>(sheet, { header: 1, defval: "" });
  const lines: TemplateLine[] = [];

  rows.forEach((row, ri) => {
    lines.push(dongTuHang(row));
    row.forEach((cell, ci) => {
      const text = String(cell ?? "");
      TOKEN.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = TOKEN.exec(text))) {
        const key = match[1];
        if (key === "ten_bien") continue;
        if (!seen.has(key)) {
          seen.add(key);
          order.push(key);
          firstCell.set(key, `${XLSX.utils.encode_col(ci)}${ri + 1}`);
        }
      }
    });
  });

  const vars: ContractTemplateVar[] = order.map((key) => ({
    key,
    label: nhanTuKey(key),
    cell: firstCell.get(key) || "",
    input: "chuoi",
    computed: COMPUTED_KEYS.has(key) || undefined,
  }));

  return { sheetName, vars, lines };
}

/** Giữ kiểu nhập / mô tả cũ khi quét lại file (biến mới = chuỗi). */
export function ghepBienMau(
  scanned: ContractTemplateVar[],
  previous: ContractTemplateVar[],
): ContractTemplateVar[] {
  const old = new Map(previous.map((item) => [item.key, item]));
  return scanned.map((item) => {
    const truoc = old.get(item.key);
    if (!truoc) return item;
    return {
      ...item,
      label: truoc.label?.trim() || item.label,
      input: item.computed ? item.input : chuanKieuNhap(truoc.input),
      computed: item.computed || truoc.computed,
    };
  });
}

/** Thay {{bien}} trong chuỗi bằng map giá trị. */
export function thayBienTrongChuoi(text: string, values: Record<string, string>) {
  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => {
    const v = values[key];
    return v == null || v === "" ? "" : v;
  });
}

/**
 * Tách dòng Excel kiểu «Nhãn: …        Nhãn: …» thành 2 cột.
 * Không áp điều khoản (7.4.…): biến trống tạo 2 khoảng trắng dễ tách nhầm.
 */
export function tachHaiCotNhan(text: string): [string, string] | null {
  const trim = String(text ?? "").trim();
  if (!trim) return null;
  // Điều / gạch đầu dòng / tiêu đề điều — luôn 1 cột.
  if (/^\d+(\.\d+)+\.?\s/.test(trim)) return null;
  if (/^(ĐIỀU|-|•)/i.test(trim)) return null;
  const parts = String(text)
    .split(/\s{2,}/)
    .map((phan) => phan.trim())
    .filter(Boolean);
  if (parts.length !== 2) return null;
  // Hai nửa đều dạng «Nhãn: …» (Đại diện / Chức vụ, MST / ĐT…).
  const laNhan = (phan: string) => /^[^:\n]{1,48}:\s*/.test(phan);
  if (!laNhan(parts[0]) || !laNhan(parts[1])) return null;
  return [parts[0], parts[1]];
}

function chuoiOExcel(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (typeof value === "object") {
    const row = value as { richText?: { text?: string }[]; text?: string; result?: unknown; formula?: string };
    if (Array.isArray(row.richText)) return row.richText.map((p) => String(p.text ?? "")).join("");
    if (typeof row.text === "string") return row.text;
    if (row.result != null && (typeof row.result === "string" || typeof row.result === "number")) {
      return String(row.result);
    }
  }
  return null;
}

/**
 * Đổ {{bien}} vào file mẫu Excel — dùng ExcelJS để giữ style/merge của biểu mẫu.
 * Ô nhiều dòng (điều khoản TT…) bật wrapText.
 */
export async function doBienVaoWorkbook(buffer: Buffer | Uint8Array, values: Record<string, string>) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  // Kiểu Buffer của Node mới lệch với khai báo của ExcelJS.
  await wb.xlsx.load(Buffer.from(buffer) as never);

  wb.eachSheet((sheet) => {
    sheet.eachRow({ includeEmpty: false }, (row) => {
      row.eachCell({ includeEmpty: false }, (cell) => {
        const raw = chuoiOExcel(cell.value);
        if (!raw || !raw.includes("{{")) return;
        const next = thayBienTrongChuoi(raw, values);
        cell.value = next;
        if (next.includes("\n")) {
          cell.alignment = {
            ...(cell.alignment ?? {}),
            wrapText: true,
            vertical: "top",
          };
          // Cao hàng tối thiểu theo số dòng (Excel tự nới khi mở file).
          const lines = next.split("\n").length;
          row.height = Math.max(row.height || 15, lines * 15);
        }
      });
    });
  });

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}
