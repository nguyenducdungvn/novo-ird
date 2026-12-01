Kiểm thử v1.2 (chạy bằng Node trên máy, thư mục Nguon v1.2\thu_nghiem):
  node test12.js "<Nguon v1.1 hoặc v1.2>" "<thư mục ảnh>" "<thư mục ra>" [số ảnh mỗi lần]
     -> so sánh Tự động v1.1 và v1.2 (điểm, lệch còn lại, giữ thành ống, chiều dày thành, dải cấu trúc); sum.json, learn.json
  node rep12.js "<Nguon>" "<thư mục ảnh>" "<thư mục ra có learn.json>" "<tên ảnh>"  -> dữ liệu báo cáo (json.gz)
  python3 realrep.py <rep_*.json.gz>   (cần Chrome + playwright)  -> PDF báo cáo mẫu
  python3 gen_pipe.py pipeA 1 0 ; node sim12.js pipeA cal   -> ảnh ống mô phỏng, so với ảnh thật không lỗi
  ui12.py / folder12.py: kiểm thử giao diện tự động (playwright)
  node gp.js "<thư mục ảnh>" "<thư mục ra>" "<ảnh 1>" "<ảnh 2>" ...  -> thử tạo file nhóm HDR-IRD / MER-IRD (NOEVAL=1 để bỏ chấm điểm)

Kiểm thử v1.3 / v1.4 (23/11/2026):
  python3 gen_pipe.py pipeA 1 0.35 ; python3 mktiff.py            -> ảnh ống thẳng mô phỏng SIM-P01/P02 (cần sim/pipeA_neg.u16 = 65535 - pipeA.u16)
  python3 gen_bend.py                                             -> data/SIM-BEND 1.tif: ống 1 có cút 90° (R 180, t 30, lưng cút mỏng còn 18),
                                                                     ống 2 chéo (R 110, t 18), 2 hố + 1 cặn trong lòng ống 1; đáp án data/SIM-BEND.json
  node t14.js "<ảnh.tif>" pipes                                   -> công cụ 2: thành, ống, cút, đoạn mỏng (IRD_DEBUG=1: in lý do dừng bám thành)
  node t14.js "<ảnh.tif>" click x,y x,y ...                       -> công cụ 3b: đo từ một điểm
  node t14.js "<ảnh.tif>" anom "h,a,b;v,a,b" [straight]           -> công cụ 3a: bản đồ bất thường (che các line lỗi đã liệt kê)
  node tfit.js "<ảnh.tif>" x,y ...                                -> so sánh đo đỉnh–mép và khớp mô hình
  ui13.py, ui14.py, ui14_anh_that.py, ui14_menu.py                -> kiểm thử giao diện (playwright + Chrome; sửa đường dẫn APP/IMG ở đầu file)
