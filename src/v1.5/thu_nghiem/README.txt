Kiểm thử v1.2 (chạy bằng Node trên máy, thư mục Nguon v1.2\thu_nghiem):
  node test12.js "<Nguon v1.1 hoặc v1.2>" "<thư mục ảnh>" "<thư mục ra>" [số ảnh mỗi lần]
     -> so sánh Tự động v1.1 và v1.2 (điểm, lệch còn lại, giữ thành ống, chiều dày thành, dải cấu trúc); sum.json, learn.json
  node rep12.js "<Nguon>" "<thư mục ảnh>" "<thư mục ra có learn.json>" "<tên ảnh>"  -> dữ liệu báo cáo (json.gz)
  python3 realrep.py <rep_*.json.gz>   (cần Chrome + playwright)  -> PDF báo cáo mẫu
  python3 gen_pipe.py pipeA 1 0 ; node sim12.js pipeA cal   -> ảnh ống mô phỏng, so với ảnh thật không lỗi
  ui12.py / folder12.py: kiểm thử giao diện tự động (playwright)
  node gp.js "<thư mục ảnh>" "<thư mục ra>" "<ảnh 1>" "<ảnh 2>" ...  -> thử tạo file nhóm HDR-IRD / MER-IRD (NOEVAL=1 để bỏ chấm điểm)

Kiểm thử v1.5 (01/12/2026):
  patch15.py          -> bản vá v1.4 -> v1.5 (đã áp vào ui.html / core6.js; giữ để đối chiếu)
  ui15.py             -> tính năng mới qua http://localhost:8765 (thư mục site giống GitHub Pages): service worker, mất mạng,
                         phím tắt R/T/M/P, lưu + khôi phục phép đo, báo cáo đo PDF, CSV, nơi lưu cạnh ảnh gốc, bắt lỗi, /v1.4/
  ui13.py, ui14.py, ui14_anh_that.py -> hồi quy v1.3 / v1.4 trên bản v1.5
  tpath.js <thư mục nguồn> <ảnh> -> đường vẽ dọc thành phải trên vùng cắt ảnh thật, so sánh hai phiên bản
