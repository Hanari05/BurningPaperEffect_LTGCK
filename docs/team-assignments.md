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
| 1 | Tiếp nhận hình giấy/UV từ TV4 và PaperMaterial/shader nền; tạo màu giấy, vân nhẹ bằng nhiễu; dùng fixture kiểm tra char/ash/glow/mask; FireEffect thử theo API pool | effects/PaperMaterial.js; shaders/paper.*.glsl; effects/FireEffect.js; shaders/fire.*.glsl | Giấy có màu/vân nền, không phụ thuộc ảnh ngoài; lửa thử bám nguồn; lỗ và UV giữ đúng hợp đồng; effect có step/sync/reset/dispose |
| 2 | Nối intensity thật; lửa tập trung vùng front; giấy sém/đen, tro và viền nóng; nhận gió chung | effects/PaperMaterial.js; FireLight.js; shaders/paper.*.glsl | Biên cháy và nguồn lửa khớp; không phát lửa trên giấy nguyên lạnh hoặc lỗ |
| 3 | Chỉnh lưỡi lửa, chi tiết viền không đều và glow; xử lý trong suốt/depth; cải thiện mask cùng TV4 nếu cần | Ảnh/video so sánh; PR mask CPU/GPU đồng bộ nếu đổi silhouette | Pause dừng cả shader; không tạo lỗ chỉ trên GPU; ánh sáng không tăng theo số ô |
| 4 | Tối ưu hình ảnh, sửa lỗi và ghi phần shader/vật liệu | docs/report/03-fire-and-materials.md; docs/images/fire/ | Có giải thích kênh texture, shader, tham số, giới hạn và tài nguyên tham khảo |

TV2 phụ trách chất liệu và vân giấy, phối hợp hình học do TV4 cung cấp. Nếu cần ảnh vân giấy có sẵn để hoàn thiện hình ảnh, TV2 đưa ảnh vào src/assets/textures/ và import với ?inline và ghi tác giả, nguồn, giấy phép trong THIRD_PARTY_NOTICES.md. Texture giấy là tùy chọn; không dùng ảnh cháy sẵn thay dữ liệu mô phỏng. TV2 không tự quyết định mất giấy bằng công thức riêng trong shader. TV1 quyết định coverage; TV2 trình bày dữ liệu đó. Tinh chỉnh màu/nhiễu không đổi mask có thể làm độc lập.

## TV3 — Hệ hạt, khói, tàn cháy và gió

| TT | Công việc | Sản phẩm GitHub | Nghiệm thu |
|---|---|---|---|
| 1 | Pool theo API chốt; hệ hạt dùng chung; WindField tối thiểu; khói đọc fixture | particles/ParticlePool.js, ParticleSystem.js; environment/WindField.js; effects/SmokeEffect.js | TV2 dùng được pool; capacity/thu hồi đúng; source chỉ khói vẫn hoạt động |
| 2 | Khói nâng lên, uốn lượn, nở và tan; tàn cháy nhỏ; nhận nguồn phát thật | effects/EmberEffect.js; shader smoke/ember | Hạt cũ sống tiếp khi nguồn mất; gió đúng hướng; emission tính area×coverage×intensity |
| 3 | Chồng lớp khói, depth với giấy/lỗ; giảm giật; giới hạn hạt, ngân sách chất lượng | docs/particle-budgets.md; test pool/reset; ảnh/video | Không phát tại gone; không tràn capacity hoặc xả backlog; khói không thành đám quá dày che bài |
| 4 | Đo cùng TV4, sửa rò tài nguyên; ghi thuật toán vòng đời và gió | docs/report/04-particles-smoke-embers.md | Lặp reset không tích lũy hạt; giải thích được rate, tuổi thọ, pool và tác động gió |

Tàn cháy dùng vừa phải, không biến cảnh giấy thành mưa tia lửa. Tro rơi có va chạm và khói dạng dải là mở rộng, không chặn mốc cơ bản.

## TV4 — Tạo hình tờ giấy, cảnh, chọn điểm, UI và tích hợp

| TT | Công việc | Sản phẩm GitHub | Nghiệm thu |
|---|---|---|---|
| 1 — Tạo hình giấy | Tiếp nhận và hoàn thiện mặt giấy tự dựng bằng mã; đặt kích thước/cao độ từ cấu hình chung; tạo UV theo +X/+Z và pháp tuyến; hỗ trợ hiển thị hai mặt qua vật liệu TV2; dựng camera/nền; bàn giao ánh xạ cho TV1/TV2 | scene/PaperMesh.js; scene/PaperSurface.js; config/defaults.js nếu cần chỉnh có thống nhất; tests/surface.test.js; ảnh trong docs/images/paper/ | Kích thước đúng cấu hình; height là cao độ, không phải độ dày; bốn góc UV/tâm ô khớp dữ liệu; không lật mặt hoặc trục; kiểm tra được hình giấy nguyên bằng snapshot khởi tạo |
| 1 — Tích hợp | Tiếp nhận mask; lập SceneController; chọn điểm giấy; ghép hiệu ứng fixture | core/SceneController.js; scene/PaperMask.js; interaction/IgnitionController.js | Một bản chung có giấy, lửa, khói thử; click lỗ không châm; không ai có vòng lặp riêng |
| 2 | Hàng đợi lệnh; UI gió/pause/reset/timeScale; thay fixture bằng simulation | ui/Controls.js; main.js; bộ điều phối | Chạy chu trình thật; reset khôi phục coverage/texture/mask/hạt; xử lý kết quả ignite bị từ chối |
| 3 | Debug heat/fuel/coverage/front/phase, thống kê; cấu hình chất lượng, đo máy trình diễn | debug/DebugView.js; config/qualityPresets.js; docs/test-checklist.md | Có bản kiểm tra đầy đủ, xử lý đổi tab; ghi số đo thật, không chỉ mục tiêu FPS |
| 4 | Kiểm tra bản một tệp bằng file:// trên máy trình diễn; kiểm tra build, tài nguyên nhúng và GitHub Pages; tổng hợp báo cáo/video/Release | vite.config.js; scripts/verify-singlefile.mjs; .github/workflows/deploy-pages.yml; docs/build-and-deploy.md; dist/index.html đính kèm Release; chương 01/05 và ZIP/PDF/video | HTML chạy độc lập không cần Node/mạng; Pages deploy thật thành công trên kho nhóm; có nguồn tài nguyên, lịch sử PR và kết quả kiểm tra |

### Phạm vi nhiệm vụ tạo hình tờ giấy

- TV4 tự dựng mặt giấy bằng mã từ bộ khung có sẵn; bản bắt buộc là tờ giấy phẳng, cố định. Chưa cần tải mô hình 3D hoặc làm cơ học cong/rách giấy.
- PaperMesh chỉ chịu trách nhiệm hình học và UV; nhận vật liệu từ TV2. PaperSurface cung cấp phép đổi tọa độ và xác định ô cho TV1/TV2/TV3 sử dụng.
- Lưới mô phỏng 64×48 là dữ liệu, không bắt buộc hình học có 64×48 mặt. Mặt phẳng có thể dùng hai tam giác trong khi shader đọc dữ liệu lưới.
- TV1 nhận kích thước và quy ước UV để tính cháy; TV1 quyết định coverage. TV2 tạo màu, vân, vết sém, viền nóng và dùng coverage để hiển thị lỗ. TV4 giữ PaperMask/picking khớp với shader.
- Bàn giao hình giấy và ánh xạ trong tuần 1 để TV2 có thể làm vật liệu và lửa song song. Mô tả phần tạo hình/UV trong docs/report/01-overview.md, có ảnh và hướng dẫn kiểm tra; phần shader/vân thuộc chương 03 của TV2.

## Trách nhiệm bàn giao chung

Mỗi PR có mã nguồn, hướng dẫn tái hiện, kết quả test/build, tài liệu tham số; thay đổi hình ảnh có ảnh/video. Người khác kiểm tra trước khi ghép. Mỗi người sửa lỗi trong phần mình, không dồn toàn bộ cho TV4 tuần cuối. Mỗi người viết phần báo cáo của mình, TV4 chỉ tổng hợp.
