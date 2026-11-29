import {
  boNhanVv,
  dieuKhoanThanhToan,
  type ContractContent,
} from "@/modules/contracts/document";

/** Bản in chỉ đọc — giống bố cục Word trên trang chỉnh sửa. */
export function ContractPrintDocument({ content }: { content: ContractContent }) {
  const dongThanhToan = dieuKhoanThanhToan(content.paymentTerms, content.gia_tri_sau_thue);
  return (
    <article className="mx-auto max-w-[210mm] bg-white px-2 text-[13.5px] leading-[1.65] text-ink print:max-w-none">
      <header className="text-center">
        <p className="text-[15px] font-bold tracking-wide">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
        <p className="mt-0.5 font-semibold">Độc lập – Tự do – Hạnh phúc</p>
        <div className="mx-auto mt-1 h-px w-36 bg-ink/70" />
        <h1 className="mt-6 text-xl font-bold tracking-[0.08em] text-[#1e3a5f]">HỢP ĐỒNG KINH TẾ</h1>
        <p className="mt-2">
          Số: <span className="font-semibold uppercase">{content.so_hd || "—"}</span>
        </p>
        <p className="mt-1 font-semibold">{content.noi_dung_hd || "—"}</p>
      </header>

      <div className="mt-6 space-y-1 text-justify">
        <p>Căn cứ Bộ luật Dân sự số 91/2015/QH13 ngày 24/11/2015;</p>
        <p>Căn cứ Luật Thương mại số 36/2005/QH11 ngày 14/06/2005;</p>
        <p>Căn cứ nhu cầu và khả năng của hai bên.</p>
        <p className="mt-2 text-left">
          Hôm nay, ngày <span className="font-semibold">{content.ngay_ky}</span> tháng{" "}
          <span className="font-semibold">{content.thang_ky}</span> năm{" "}
          <span className="font-semibold">{content.nam_ky}</span>, tại{" "}
          <span className="font-semibold">{content.noi_ky}</span>, chúng tôi gồm:
        </p>
      </div>

      <section className="mt-5 space-y-1 text-justify">
        <p className="font-bold uppercase text-[#1e3a5f]">
          BÊN A (BÊN GIAO THẦU): <span className="font-semibold">{content.ten_ben_a}</span>
        </p>
        <p>
          Địa chỉ: <span className="font-semibold">{content.dia_chi_a}</span>
        </p>
        <p>
          Mã số thuế: <span className="font-semibold">{content.so_dinh_danh_a}</span>
          {" · "}
          Điện thoại: <span className="font-semibold">{content.dien_thoai_a}</span>
        </p>
        <p>
          Đại diện: <span className="font-semibold">{content.dai_dien_a}</span>
          {" · "}
          Chức vụ: <span className="font-semibold">{content.chuc_vu_a}</span>
        </p>
        <p>
          Tài khoản: <span className="font-semibold">{content.tai_khoan_a}</span>
        </p>
      </section>

      <section className="mt-5 space-y-1 text-justify">
        <p className="font-bold uppercase text-[#1e3a5f]">
          BÊN B (BÊN NHẬN THẦU): <span className="font-semibold">{content.ten_ben_b}</span>
        </p>
        <p>
          Địa chỉ: <span className="font-semibold">{content.dia_chi_b}</span>
        </p>
        <p>
          Mã số thuế: <span className="font-semibold">{content.mst_b}</span>
          {" · "}
          Điện thoại: <span className="font-semibold">{content.dien_thoai_b}</span>
        </p>
        <p>
          Email: <span className="font-semibold">{content.email_b}</span>
        </p>
        <p>
          Đại diện: <span className="font-semibold">{content.dai_dien_b}</span>
          {" · "}
          Chức vụ: <span className="font-semibold">{content.chuc_vu_b}</span>
        </p>
        <p>
          Tài khoản: <span className="font-semibold">{content.tai_khoan_b}</span>
        </p>
        <p>
          Lĩnh vực hoạt động của Bên B: <span className="font-semibold">{content.linh_vuc_b}</span>
        </p>
      </section>

      <p className="mt-5 text-justify">Hai bên thống nhất ký kết hợp đồng với các điều khoản sau:</p>

      <section className="mt-4 space-y-2 text-justify">
        <h2 className="text-left font-bold uppercase text-[#1e3a5f]">ĐIỀU 1: PHẠM VI HỢP ĐỒNG</h2>
        <p>
          1.1. Bên B nhận thực hiện cho Bên A công việc:{" "}
          <span className="font-semibold">{boNhanVv(content.noi_dung_hd)}</span>, tại địa điểm:{" "}
          <span className="font-semibold">{content.dia_diem_thi_cong}</span>, theo đúng Hợp đồng này, bản
          vẽ sản xuất và mẫu vật tư được Bên A phê duyệt.
        </p>
        <p>
          1.2. Khối lượng, chủng loại, quy cách được thể hiện chi tiết theo Báo giá/Phụ lục đính kèm, là
          phần không tách rời của Hợp đồng này.
        </p>
      </section>

      <section className="mt-4 space-y-2 text-justify">
        <h2 className="text-left font-bold uppercase text-[#1e3a5f]">
          ĐIỀU 2: GIÁ TRỊ HỢP ĐỒNG VÀ THỜI GIAN THỰC HIỆN
        </h2>
        <p className="font-medium">2.1. Giá trị Hợp đồng:</p>
        <p className="whitespace-pre-wrap">{content.dong_gia_tri_1}</p>
        <p className="whitespace-pre-wrap">{content.dong_gia_tri_2}</p>
        <p className="whitespace-pre-wrap">{content.dong_gia_tri_3}</p>
        <p>
          - Giá trị Hợp đồng đã bao gồm chi phí vật tư, nhân công, phụ kiện đồng bộ, vận chuyển và lắp đặt
          hoàn thiện tại công trình.
        </p>
        <p>
          - Đơn giá là giá cố định trong suốt thời gian thực hiện Hợp đồng. Khối lượng quyết toán là khối
          lượng thực tế bàn giao, được đại diện hợp pháp của hai Bên ký nghiệm thu.
        </p>
        <p className="font-medium">2.2. Thời gian thực hiện:</p>
        <p className="whitespace-pre-wrap">{content.thoi_gian_thuc_hien}</p>
        <p>
          - Trong vòng <span className="font-semibold">{content.ngay_khao_sat}</span> ngày kể từ ngày ký
          Hợp đồng, Bên B khảo sát thực tế tại công trình và trình bản vẽ sản xuất cho Bên A.
        </p>
        <p className="font-medium">2.3. Thông số kỹ thuật:</p>
        <p className="whitespace-pre-wrap">{content.thong_so_ky_thuat}</p>
      </section>

      <section className="mt-4 space-y-2 text-justify">
        <h2 className="text-left font-bold uppercase text-[#1e3a5f]">ĐIỀU 3: THANH TOÁN</h2>
        <p>
          3.1. Giá trị Hợp đồng được thanh toán bằng VNĐ, bằng{" "}
          <span className="font-semibold">{content.hinh_thuc_thanh_toan}</span> vào tài khoản của Bên B
          nêu ở phần đầu Hợp đồng. Các đợt thanh toán như sau:
        </p>
        <div className="space-y-1.5 pl-1">
          {dongThanhToan.length > 0 ? (
            dongThanhToan.map((dong, index) => <p key={`tt-${index}`}>{dong}</p>)
          ) : (
            <p className="italic text-muted">Chưa có đợt thanh toán.</p>
          )}
        </div>
        <p className="font-medium">3.2. Hồ sơ thanh toán gồm:</p>
        <p className="whitespace-pre-wrap">{content.ho_so_thanh_toan}</p>
      </section>

      <section className="mt-4 space-y-2 text-justify">
        <h2 className="text-left font-bold uppercase text-[#1e3a5f]">ĐIỀU 4: QUYỀN SỞ HỮU HÀNG HÓA</h2>
        <p>
          4.1. Quyền sở hữu hàng hóa chỉ chuyển từ Bên B sang Bên A sau khi Bên B nhận đủ 100% giá trị Hợp
          đồng hoặc giá trị quyết toán thực tế theo Điều 3.
        </p>
        <p>
          4.2. Khi Bên A chưa thanh toán đủ, Bên A không được tháo dỡ, chuyển nhượng, bán, thế chấp hoặc
          định đoạt hàng hóa; Bên A phối hợp cùng Bên B bảo quản hàng hóa an toàn tại công trình.
        </p>
      </section>

      <section className="mt-4 space-y-2 text-justify">
        <h2 className="text-left font-bold uppercase text-[#1e3a5f]">ĐIỀU 5: QUYỀN VÀ TRÁCH NHIỆM CỦA BÊN A</h2>
        <p className="font-medium">5.1. Quyền:</p>
        <p>- Giám sát quá trình sản xuất, giao hàng và lắp đặt của Bên B tại công trình.</p>
        <p>
          - Từ chối nhận hàng, nghiệm thu hoặc yêu cầu làm lại nếu sản phẩm không đúng chủng loại, quy
          cách, kích thước, màu sắc đã thỏa thuận, hoặc bị lỗi, trầy xước do vận chuyển, lắp đặt.
        </p>
        <p>- Tạm dừng thanh toán nếu Bên B vi phạm nghiêm trọng về tiến độ hoặc chất lượng đã cam kết.</p>
        <p className="font-medium">5.2. Trách nhiệm:</p>
        <p>- Bàn giao mặt bằng, xác nhận bản vẽ sản xuất và hỗ trợ nguồn điện phục vụ lắp đặt.</p>
        <p>
          - Thanh toán đúng hạn theo Điều 3. Nếu chậm thanh toán quá{" "}
          <span className="font-semibold">{content.ngay_cham_tt}</span> ngày kể từ ngày đến hạn mà không
          có lý do chính đáng được chấp thuận bằng văn bản, Bên A chịu phạt vi phạm{" "}
          <span className="font-semibold">{content.muc_phat_tt}</span> giá trị Hợp đồng cho mỗi ngày
          chậm, tổng mức phạt không quá <span className="font-semibold">{content.tran_phat_tt}</span>{" "}
          giá trị phần nghĩa vụ bị vi phạm.
        </p>
        <p>
          - Phối hợp nghiệm thu đúng thời hạn. Quá{" "}
          <span className="font-semibold">{content.ngay_phan_hoi_nt}</span> ngày kể từ ngày nhận thông
          báo của Bên B mà Bên A không tổ chức nghiệm thu và không có văn bản phản hồi lý do chính đáng,
          sản phẩm được coi là đạt chất lượng để tiếp tục công việc.
        </p>
      </section>

      <section className="mt-4 space-y-2 text-justify">
        <h2 className="text-left font-bold uppercase text-[#1e3a5f]">ĐIỀU 6: QUYỀN VÀ TRÁCH NHIỆM CỦA BÊN B</h2>
        <p className="font-medium">6.1. Quyền:</p>
        <p>- Yêu cầu Bên A thanh toán đúng và đầy đủ theo các đợt tại Điều 3.</p>
        <p>- Tạm dừng thi công và được kéo dài thời gian hoàn thành tương ứng nếu Bên A chậm thanh toán đợt trước.</p>
        <p className="font-medium">6.2. Trách nhiệm:</p>
        <p>
          - Cung cấp, lắp đặt đúng chất lượng, chủng loại, tiến độ theo Điều 2.2. Nếu chậm giao hàng hoặc
          chậm hoàn thành lắp đặt không do bất khả kháng, Bên B chịu phạt vi phạm{" "}
          <span className="font-semibold">{content.muc_phat_tien_do}</span> giá trị Hợp đồng cho mỗi ngày
          chậm, tổng mức phạt không quá{" "}
          <span className="font-semibold">{content.tran_phat_tien_do}</span> giá trị phần nghĩa vụ bị
          vi phạm.
        </p>
        <p>
          - Tự chịu trách nhiệm về biện pháp thi công, dụng cụ kỹ thuật và an toàn lao động cho nhân sự của
          mình tại công trình; dọn dẹp, vệ sinh khu vực lắp đặt trước khi bàn giao.
        </p>
      </section>

      <section className="mt-4 space-y-2 text-justify">
        <h2 className="text-left font-bold uppercase text-[#1e3a5f]">ĐIỀU 7: BẢO HÀNH</h2>
        <p>
          7.1. Bên B bảo hành sản phẩm, công trình{" "}
          <span className="font-semibold">{content.thang_bao_hanh}</span> tháng kể từ ngày nghiệm thu bàn
          giao. Nội dung bảo hành gồm khắc phục, sửa chữa, thay thế phần hư hỏng, khiếm khuyết do lỗi sản
          phẩm hoặc thi công của Bên B.
        </p>
        <p>
          7.2. Bên B từ chối bảo hành khi: hết thời hạn bảo hành; Bên A hoặc người sử dụng tự ý tháo dỡ,
          thay thế, sửa chữa mà chưa thông báo cho Bên B; lỗi do người sử dụng hoặc bên thứ ba gây ra; sự
          kiện bất khả kháng theo Điều 9.
        </p>
        <p>
          7.3. Trong vòng <span className="font-semibold">{content.gio_xac_nhan_bh}</span> giờ kể từ khi
          nhận thông báo của Bên A, Bên B xác nhận tiếp nhận yêu cầu bảo hành; với lỗi thuộc trách nhiệm của
          Bên B, Bên B khắc phục trong thời gian hợp lý, không quá{" "}
          <span className="font-semibold">{content.ngay_khac_phuc_bh}</span> ngày làm việc, trừ trường hợp
          phải đặt hàng/thay thế linh kiện hoặc có lý do kỹ thuật chính đáng đã thông báo cho Bên A.
        </p>
      </section>

      <section className="mt-4 space-y-2 text-justify">
        <h2 className="text-left font-bold uppercase text-[#1e3a5f]">ĐIỀU 8: GIẢI QUYẾT TRANH CHẤP</h2>
        <p>
          Tranh chấp phát sinh được hai Bên ưu tiên giải quyết bằng thương lượng, hòa giải. Nếu không giải
          quyết được trong <span className="font-semibold">{content.ngay_thuong_luong}</span> ngày kể từ
          ngày một Bên đưa ra yêu cầu, một trong hai Bên có quyền khởi kiện tại{" "}
          <span className="font-semibold">{content.co_quan_giai_quyet}</span>. Án phí và chi phí tố tụng
          do Tòa án quyết định theo quy định pháp luật.
        </p>
      </section>

      <section className="mt-4 space-y-2 text-justify">
        <h2 className="text-left font-bold uppercase text-[#1e3a5f]">ĐIỀU 9: BẤT KHẢ KHÁNG</h2>
        <p>
          Bất khả kháng là sự kiện khách quan, nằm ngoài tầm kiểm soát của các Bên như bão lớn, lũ lụt, động
          đất, sét đánh, hỏa hoạn, chiến tranh, dịch bệnh và các thảm họa khác chưa lường hết được. Việc một
          Bên không hoàn thành nghĩa vụ do bất khả kháng không là cơ sở để Bên kia chấm dứt Hợp đồng.
        </p>
        <p>
          Bên bị ảnh hưởng phải thực hiện các biện pháp hợp lý để hạn chế thiệt hại, thông báo ngay cho Bên
          kia trong vòng <span className="font-semibold">{content.gio_thong_bao_bkk}</span> giờ kể từ khi
          sự kiện xảy ra và gửi văn bản kèm căn cứ xác định thời gian bị ảnh hưởng trong vòng{" "}
          <span className="font-semibold">{content.ngay_ho_so_bkk}</span> ngày. Thời gian thực hiện Hợp
          đồng được kéo dài bằng thời gian sự kiện bất khả kháng diễn ra.
        </p>
      </section>

      <section className="mt-4 space-y-2 text-justify">
        <h2 className="text-left font-bold uppercase text-[#1e3a5f]">ĐIỀU 10: ĐIỀU KHOẢN CHUNG</h2>
        <p>
          10.1. Nếu Hợp đồng phải dừng hoặc chấm dứt do lỗi của Bên A, hai Bên xác nhận khối lượng thực tế
          đã thực hiện và nghiệm thu; Bên A thanh toán phần giá trị đã thực hiện, nghiệm thu và các chi phí
          hợp lý phát sinh do lỗi của Bên A (nếu có).
        </p>
        <p>
          10.2. Nếu Hợp đồng phải dừng hoặc chấm dứt do lỗi của Bên B, Bên B hoàn trả phần tiền đã nhận tương
          ứng với công việc chưa thực hiện hoặc chưa được nghiệm thu, đồng thời chịu phạt vi phạm, bồi
          thường thiệt hại theo Hợp đồng và quy định pháp luật.
        </p>
        <p>10.3. Hai Bên bảo mật Hợp đồng và các tài liệu, thông tin liên quan theo quy định hiện hành.</p>
        <p>
          10.4. Hợp đồng có hiệu lực từ ngày ký và được thanh lý khi Bên B hoàn thành giao hàng, lắp đặt,
          nghiệm thu và Bên A thanh toán đủ theo Điều 3.
        </p>
        <p>
          10.5. Hợp đồng được lập thành <span className="font-semibold">{content.tong_so_ban}</span> bản có
          giá trị pháp lý như nhau, mỗi Bên giữ{" "}
          <span className="font-semibold">{content.so_ban_moi_ben}</span> bản.
        </p>
      </section>

      <div className="mt-10 grid grid-cols-2 gap-6 sm:gap-10">
        <div className="text-center">
          <p className="font-bold uppercase">Đại diện bên A</p>
          <p className="text-xs text-muted">(Ký, ghi rõ họ tên, đóng dấu)</p>
          <p className="mt-16 font-semibold">{content.nguoi_ky_a || " "}</p>
        </div>
        <div className="text-center">
          <p className="font-bold uppercase">Đại diện bên B</p>
          <p className="text-xs text-muted">(Ký, ghi rõ họ tên, đóng dấu)</p>
          <p className="mt-16 font-semibold">{content.nguoi_ky_b || " "}</p>
        </div>
      </div>
    </article>
  );
}
