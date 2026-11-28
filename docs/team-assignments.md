# Phân công nhóm 4 người — giấy cháy Level 3

## TV1 — Cháy lan, vật liệu và mất giấy

| TT | Công việc | Sản phẩm GitHub | Nghiệm thu |
|---|---|---|---|
| 1 | Lưới giấy, khởi tạo/reset, nhận nguồn châm, API snapshot; công bố ngưỡng/điều kiện biên | simulation/BurnGrid.js, CombustionModel.js; config/combustionParameters.js; docs/combustion-model.md | API chạy độc lập, snapshot qua validator; nguyên giấy coverage=1 |
| 2 | Truyền nhiệt, nhiên liệu, than/tro; coverage giảm và gone; chặn châm/truyền nhiệt vật liệu qua lỗ | Mô hình thật; tests/simulation.test.js | Cháy từ điểm châm, tạo lỗ, gone không cháy lại; fuel hết nhưng tro chưa nhất thiết biến mất |
| 3 | Front và bốn intensity; âm ỉ/nguội; điều chỉnh ổn định theo kích thước ô | docs/parameters.md; test front/coverage/reset/seed | Chạy được chu trình hoàn chỉnh; front khớp vùng hoạt động, coverage không tự tăng |
| 4 | Sửa lỗi cùng nhóm; viết phần mô hình, công thức, giả định và giới hạn | docs/report/02-combustion.md; ảnh dữ liệu | Giải thích được thuật toán và minh chứng test, không gọi dữ liệu mẫu là mô phỏng thật |

Các đường dẫn mã ở bảng tính từ src/ nếu không ghi tests/ hoặc docs/. TV1 sở hữu SimulationClock và điều phối shared/contracts, paperRules, assertSnapshot, fixture.

## TV2 — Lửa, giấy, mép cháy và viền than hồng

| TT | Công việc | Sản phẩm GitHub | Nghiệm thu |
|---|---|---|---|
| 1 | Tiếp nhận PaperMaterial/shader nền; dùng fixture kiểm tra char/ash/glow/mask; FireEffect thử theo API pool | effects/FireEffect.js; shaders/fire.*.glsl; cập nhật paper shader | Lửa thử bám nguồn; lỗ và UV giữ đúng hợp đồng; effect có step/sync/reset/dispose |
| 2 | Nối intensity thật; lửa tập trung vùng front; giấy sém/đen, tro và viền nóng; nhận gió chung | effects/PaperMaterial.js; FireLight.js; shaders/paper.*.glsl | Biên cháy và nguồn lửa khớp; không phát lửa trên giấy nguyên lạnh hoặc lỗ |
| 3 | Chỉnh lưỡi lửa, chi tiết viền không đều và glow; xử lý trong suốt/depth; cải thiện mask cùng TV4 nếu cần | Ảnh/video so sánh; PR mask CPU/GPU đồng bộ nếu đổi silhouette | Pause dừng cả shader; không tạo lỗ chỉ trên GPU; ánh sáng không tăng theo số ô |
| 4 | Tối ưu hình ảnh, sửa lỗi và ghi phần shader/vật liệu | docs/report/03-fire-and-materials.md; docs/images/fire/ | Có giải thích kênh texture, shader, tham số, giới hạn và tài nguyên tham khảo |

TV2 không tự quyết định mất giấy bằng công thức riêng trong shader. TV1 quyết định coverage; TV2 trình bày dữ liệu đó. Tinh chỉnh màu/nhiễu không đổi mask có thể làm độc lập.

## TV3 — Hệ hạt, khói, tàn cháy và gió

| TT | Công việc | Sản phẩm GitHub | Nghiệm thu |
|---|---|---|---|
| 1 | Pool theo API chốt; hệ hạt dùng chung; WindField tối thiểu; khói đọc fixture | particles/ParticlePool.js, ParticleSystem.js; environment/WindField.js; effects/SmokeEffect.js | TV2 dùng được pool; capacity/thu hồi đúng; source chỉ khói vẫn hoạt động |
| 2 | Khói nâng lên, uốn lượn, nở và tan; tàn cháy nhỏ; nhận nguồn phát thật | effects/EmberEffect.js; shader smoke/ember | Hạt cũ sống tiếp khi nguồn mất; gió đúng hướng; emission tính area×coverage×intensity |
| 3 | Chồng lớp khói, depth với giấy/lỗ; giảm giật; giới hạn hạt, ngân sách chất lượng | docs/particle-budgets.md; test pool/reset; ảnh/video | Không phát tại gone; không tràn capacity hoặc xả backlog; khói không thành đám quá dày che bài |
| 4 | Đo cùng TV4, sửa rò tài nguyên; ghi thuật toán vòng đời và gió | docs/report/04-particles-smoke-embers.md | Lặp reset không tích lũy hạt; giải thích được rate, tuổi thọ, pool và tác động gió |

Tàn cháy dùng vừa phải, không biến cảnh giấy thành mưa tia lửa. Tro rơi có va chạm và khói dạng dải là mở rộng, không chặn mốc cơ bản.

## TT — Cảnh, chọn điểm, UI và tích hợp

| Tuần | Công việc | Sản phẩm GitHub | Nghiệm thu |
|---|---|---|---|
| 1 | Tiếp nhận scene/mapping/mask; lập SceneController; chọn điểm giấy; ghép hiệu ứng fixture | core/SceneController.js; scene/*; interaction/IgnitionController.js | Một bản chung có giấy, lửa, khói thử; click lỗ không châm; không ai có vòng lặp riêng |
| 2 | Hàng đợi lệnh; UI gió/pause/reset/timeScale; thay fixture bằng simulation | ui/Controls.js; main.js; bộ điều phối | Chạy chu trình thật; reset khôi phục coverage/texture/mask/hạt; xử lý kết quả ignite bị từ chối |
| 3 | Debug heat/fuel/coverage/front/phase, thống kê; cấu hình chất lượng, đo máy trình diễn | debug/DebugView.js; config/qualityPresets.js; docs/test-checklist.md | Có bản kiểm tra đầy đủ, xử lý đổi tab; ghi số đo thật, không chỉ mục tiêu FPS |
| 4 | Test bộ nộp, ngoại tuyến và cách mở; tổng hợp báo cáo, video; tạo Release | README; docs/report/01-overview.md, 05-results.md; Release ZIP/PDF/video | Máy trình diễn chạy được theo hướng dẫn; có nguồn tài nguyên, lịch sử PR, phiên bản cuối |


## Trách nhiệm bàn giao chung

Mỗi PR có mã nguồn, hướng dẫn tái hiện, kết quả test/build, tài liệu tham số; thay đổi hình ảnh có ảnh/video. Người khác kiểm tra trước khi ghép. Mỗi người sửa lỗi trong phần mình, không dồn toàn bộ cho TV4 tuần cuối. Mỗi người viết phần báo cáo của mình, TV4 chỉ tổng hợp.
