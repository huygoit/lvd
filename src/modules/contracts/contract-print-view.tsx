import { tachHaiCotNhan, type TemplateLine } from "@/modules/contracts/template-scan";

type DongIn = {
  left: string;
  right?: string;
};

/** Lọc dòng trống sau khi đã thay biến (ẩn dòng giá trị rỗng…). */
export function locDongSauDoBien(lines: DongIn[]): DongIn[] {
  const out: DongIn[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const left = String(line.left ?? "");
    const right = line.right?.trim() ? line.right : undefined;
    const trong = !left.trim() && !right;

    if (trong) {
      // Giữ tối đa 1 dòng trống liên tiếp; trước chữ ký giữ khoảng ký.
      const prev = out[out.length - 1];
      if (prev && !prev.left.trim() && !prev.right?.trim()) continue;
      out.push({ left: "" });
      continue;
    }

    // Bỏ dòng chỉ còn khoảng trắng sau khi đổ biến (vd. dong_gia trống).
    if (!left.trim() && !right) continue;
    out.push({ left, right });
  }
  return out;
}

function canhGiuaChu(trim: string) {
  return (
    /^(CỘNG HÒA|Độc lập|HỢP ĐỒNG|Số:|V\/v:)/i.test(trim) ||
    /^[─–—\-_=]{5,}$/.test(trim)
  );
}

function damChu(trim: string) {
  return /^(ĐIỀU|BÊN |CỘNG HÒA|HỢP ĐỒNG)/i.test(trim);
}

/** Bản in / PDF: layout theo biểu mẫu Excel (2 cột chữ ký, cặp nhãn…). */
export function ContractPrintView({
  lines,
  title,
}: {
  lines: TemplateLine[] | DongIn[];
  title?: string;
}) {
  const dong = locDongSauDoBien(
    lines.map((line) => ({
      left: line.left ?? "",
      right: line.right?.trim() ? line.right : undefined,
    })),
  );

  return (
    <article className="hd-in text-[13px] leading-[1.7] text-[#1c1917] sm:text-[13.5px]">
      {title ? <h1 className="sr-only">{title}</h1> : null}
      <div className="space-y-1">
        {dong.map((line, index) => {
          const left = line.left;
          const right = line.right;
          if (!left.trim() && !right) {
            // Khoảng trống trước tên người ký (ô đóng dấu).
            const next = dong[index + 1];
            const truocTenKy = next && /^(Ông|Bà|[A-ZÀ-Ỵ])/i.test(next.left.trim()) && next.right;
            return <div key={`e-${index}`} className={truocTenKy ? "h-14" : "h-2.5"} />;
          }

          if (right) {
            const chu = `${left} ${right}`;
            const laTieuDeKy = /ĐẠI DIỆN/i.test(chu);
            const laHuongDanKy = /^\(Ký/i.test(left.trim());
            const laTenKy = !laTieuDeKy && !laHuongDanKy;
            return (
              <div
                key={`r-${index}`}
                className={[
                  "grid grid-cols-2 gap-x-8",
                  laTieuDeKy ? "mt-8" : "",
                  laHuongDanKy ? "mt-0" : "",
                  laTenKy ? "mt-12" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <p
                  className={[
                    "text-center",
                    laTieuDeKy ? "font-bold uppercase tracking-wide text-[#1e3a5f]" : "",
                    laHuongDanKy ? "text-[12px] text-[#57534e]" : "font-semibold",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {left || "\u00a0"}
                </p>
                <p
                  className={[
                    "text-center",
                    laTieuDeKy ? "font-bold uppercase tracking-wide text-[#1e3a5f]" : "",
                    laHuongDanKy ? "text-[12px] text-[#57534e]" : "font-semibold",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {right || "\u00a0"}
                </p>
              </div>
            );
          }

          // Nhiều đợt TT nằm trong 1 ô mẫu (xuống dòng) — tách thành từng đoạn in, không tạo hàng Excel.
          if (left.includes("\n")) {
            const cacDong = left.split(/\n/).map((s) => s.trim()).filter(Boolean);
            return (
              <div key={`m-${index}`} className="space-y-1.5">
                {cacDong.map((phan, i) => (
                  <p key={`m-${index}-${i}`} className="text-justify">
                    {phan}
                  </p>
                ))}
              </div>
            );
          }

          const cot = tachHaiCotNhan(left);
          if (cot) {
            return (
              <div key={`c-${index}`} className="grid grid-cols-2 gap-x-8">
                {cot.map((phan, i) => (
                  <p key={`c-${index}-${i}`} className="text-left">
                    {phan}
                  </p>
                ))}
              </div>
            );
          }

          const trim = left.trim();
          const giua = canhGiuaChu(trim);
          const dam = damChu(trim);
          const laGach = /^[─–—\-_=]{5,}$/.test(trim);
          const laDieu = /^ĐIỀU\s+\d+/i.test(trim);

          return (
            <p
              key={`p-${index}`}
              className={[
                giua ? "text-center font-semibold" : "text-justify",
                dam ? "font-bold text-[#1e3a5f]" : "",
                laDieu || /^(CỘNG HÒA|HỢP ĐỒNG)/i.test(trim) ? "mt-4" : "",
                /^(Độc lập)/i.test(trim) ? "mt-0.5" : "",
                laGach ? "tracking-[0.2em] text-[#44403c]" : "",
                /^BÊN [AB]/i.test(trim) ? "mt-3" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              {left}
            </p>
          );
        })}
      </div>
    </article>
  );
}
