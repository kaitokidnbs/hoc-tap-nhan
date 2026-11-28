// Lộ trình đến kì thi tốt nghiệp THPT tháng 6/2028 (tổ hợp Toán – Lý – Anh).
// Thứ tự chương theo SGK Kết nối tri thức; anh sửa ngày ở đây nếu trên lớp học nhanh/chậm hơn.
export const EXAM_DATE = "2028-06-25";

export const SUBJECTS = {
  toan: { name: "Toán", color: "var(--toan)" },
  ly: { name: "Vật lí", color: "var(--ly)" },
  anh: { name: "Tiếng Anh", color: "var(--anh)" },
};

// Thứ trong tuần (0 = Chủ nhật) -> môn
export const DEFAULT_SCHEDULE = { 0: null, 1: "toan", 2: "ly", 3: "toan", 4: "ly", 5: "anh", 6: "anh" };

export const ROADMAP = {
  toan: [
    { from: "2026-11-30", to: "2026-12-20", title: "Ôn lượng giác (lỗi hay sai) + Dãy số, cấp số cộng, cấp số nhân", note: "Lớp 11 – Chương 1, 2" },
    { from: "2026-12-21", to: "2027-01-10", title: "Mẫu số liệu ghép nhóm: số trung bình, trung vị, tứ phân vị, mốt", note: "Lớp 11 – Chương 3" },
    { from: "2027-01-11", to: "2027-02-28", title: "Quan hệ song song trong không gian (nghỉ Tết)", note: "Lớp 11 – Chương 4" },
    { from: "2027-03-01", to: "2027-03-28", title: "Giới hạn dãy số, giới hạn hàm số, hàm số liên tục", note: "Lớp 11 – Chương 5" },
    { from: "2027-03-29", to: "2027-04-25", title: "Hàm số mũ và hàm số lôgarit", note: "Lớp 11 – Chương 6" },
    { from: "2027-04-26", to: "2027-05-23", title: "Quan hệ vuông góc: góc, khoảng cách", note: "Lớp 11 – Chương 7" },
    { from: "2027-05-24", to: "2027-06-20", title: "Quy tắc tính xác suất + Đạo hàm", note: "Lớp 11 – Chương 8, 9" },
    { from: "2027-06-21", to: "2027-08-29", title: "HÈ: ôn toàn bộ lớp 11 + học trước Ứng dụng đạo hàm", note: "Kiểm tra định kì mỗi 2 tuần" },
    { from: "2027-08-30", to: "2027-10-31", title: "Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số", note: "Lớp 12 – Chương 1 (rất hay ra thi)" },
    { from: "2027-11-01", to: "2027-11-28", title: "Vectơ và hệ trục tọa độ trong không gian", note: "Lớp 12 – Chương 2" },
    { from: "2027-11-29", to: "2027-12-19", title: "Số đặc trưng đo mức độ phân tán (mẫu ghép nhóm)", note: "Lớp 12 – Chương 3" },
    { from: "2027-12-20", to: "2028-02-20", title: "Nguyên hàm – Tích phân – Ứng dụng tích phân", note: "Lớp 12 – Chương 4" },
    { from: "2028-02-21", to: "2028-03-26", title: "Phương pháp tọa độ trong không gian", note: "Lớp 12 – Chương 5" },
    { from: "2028-03-27", to: "2028-04-23", title: "Xác suất có điều kiện, công thức Bayes", note: "Lớp 12 – Chương 6" },
    { from: "2028-04-24", to: "2028-06-25", title: "LUYỆN ĐỀ THI TỐT NGHIỆP", note: "Mỗi tuần 1 đề đầy đủ 90 phút" },
  ],
  ly: [
    { from: "2026-11-30", to: "2026-12-20", title: "Dao động: dao động điều hòa, vận tốc – gia tốc, vòng tròn lượng giác", note: "Lớp 11 – Chương 1" },
    { from: "2026-12-21", to: "2027-01-10", title: "Dao động: năng lượng, con lắc, dao động tắt dần – cưỡng bức", note: "Lớp 11 – Chương 1" },
    { from: "2027-01-11", to: "2027-03-07", title: "Sóng: sóng cơ, sóng dừng, giao thoa, sóng điện từ (nghỉ Tết)", note: "Lớp 11 – Chương 2" },
    { from: "2027-03-08", to: "2027-04-25", title: "Điện trường: định luật Coulomb, cường độ điện trường, điện thế, tụ điện", note: "Lớp 11 – Chương 3" },
    { from: "2027-04-26", to: "2027-06-20", title: "Dòng điện, mạch điện: điện trở, nguồn điện, năng lượng – công suất điện", note: "Lớp 11 – Chương 4" },
    { from: "2027-06-21", to: "2027-08-29", title: "HÈ: ôn toàn bộ lớp 11 + học trước Vật lí nhiệt", note: "Kiểm tra định kì mỗi 2 tuần" },
    { from: "2027-08-30", to: "2027-10-17", title: "Vật lí nhiệt: cấu trúc chất, nội năng, nhiệt dung riêng, nhiệt nóng chảy – hóa hơi", note: "Lớp 12 – Chương 1" },
    { from: "2027-10-18", to: "2027-11-28", title: "Khí lí tưởng: các định luật chất khí, phương trình trạng thái, động học phân tử", note: "Lớp 12 – Chương 2" },
    { from: "2027-11-29", to: "2028-02-20", title: "Từ trường: lực từ, cảm ứng từ, cảm ứng điện từ, dòng điện xoay chiều", note: "Lớp 12 – Chương 3" },
    { from: "2028-02-21", to: "2028-04-16", title: "Vật lí hạt nhân và phóng xạ", note: "Lớp 12 – Chương 4" },
    { from: "2028-04-17", to: "2028-06-25", title: "LUYỆN ĐỀ THI TỐT NGHIỆP", note: "Mỗi tuần 1 đề đầy đủ 50 phút" },
  ],
  anh: [
    { from: "2026-11-30", to: "2027-02-28", title: "NỀN TẢNG: 12 thì, từ loại, cấu trúc câu + 300 từ vựng cơ bản", note: "Mục tiêu ~4.5" },
    { from: "2027-03-01", to: "2027-06-20", title: "Ngữ pháp trọng tâm THPT: bị động, điều kiện, mệnh đề quan hệ, tường thuật, so sánh", note: "Từ vựng Global Success 11" },
    { from: "2027-06-21", to: "2027-08-29", title: "HÈ: IELTS nền tảng – Listening & Reading band 4.5–5.0, 1000 từ học thuật", note: "" },
    { from: "2027-08-30", to: "2027-12-19", title: "Đề THPT đầy đủ dạng mới + IELTS Reading/Listening 5.0–5.5, Writing Task 1 cơ bản", note: "Từ vựng Global Success 12" },
    { from: "2027-12-20", to: "2028-04-16", title: "Luyện đề THPT + ôn thi IELTS mục tiêu 5.5 (thi thật khoảng 3–4/2028)", note: "Để kịp quy đổi điểm xét tuyển" },
    { from: "2028-04-17", to: "2028-06-25", title: "LUYỆN ĐỀ THI TỐT NGHIỆP", note: "Mỗi tuần 1 đề đầy đủ 50 phút" },
  ],
};
