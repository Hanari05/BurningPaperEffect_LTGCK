# Cấu trúc thư mục dự án

`[có]` = tệp đã kèm trong bộ khung; `[TVx]` = tệp dự kiến người đó phát triển, chưa có triển khai. Thư mục rỗng đã có `.gitkeep` để Git theo dõi.

```text
logfire-starter/
├── .github/
│   ├── workflows/build.yml                  [có] CI test và build
│   └── pull_request_template.md             [có]
├── public/
│   ├── textures/                            [tài nguyên ảnh; ghi nguồn]
│   ├── models/                              [mô hình ngoài nếu thật sự cần]
│   └── audio/                               [mở rộng, chưa thuộc phần cốt lõi]
├── src/
│   ├── main.js                              [có, TV4] preview rồi chuyển sang bootstrap
│   ├── styles.css                           [có, TV4]
│   ├── config/
│   │   ├── defaults.js                      [có] version, mặt gỗ, thời gian, gió
│   │   ├── combustionParameters.js          [TV1] ngưỡng và hệ số mô hình
│   │   ├── effectParameters.js              [TV2/TV3] tuổi hạt, kích thước, tốc độ sinh
│   │   └── qualityPresets.js                [TV4] ngân sách hạt và pixel ratio
│   ├── shared/
│   │   ├── contracts.js                     [có] JSDoc và enum công khai
│   │   ├── assertSnapshot.js                [có] kiểm tra dữ liệu trong development
│   │   └── random.js                        [TV3, TV1 duyệt] PRNG/seed theo từng hệ
│   ├── core/
│   │   ├── SimulationClock.js               [có, TV1] bước cố định
│   │   └── SceneController.js               [TV4] vòng lặp duy nhất, điều phối
│   ├── simulation/
│   │   ├── BurnCell.js                      [TV1] dữ liệu nội bộ của ô, nếu cần
│   │   ├── BurnGrid.js                      [TV1] lưới và vùng lân cận
│   │   └── CombustionModel.js               [TV1] API công khai cho cháy
│   ├── scene/
│   │   ├── LogSurface.js                    [có, TV4] UV, cellId, nguồn phát
│   │   ├── LogMesh.js                       [TV4] hình học, UV khớp hợp đồng
│   │   └── createScene.js                   [TV4] camera, nền và ánh sáng nền
│   ├── environment/
│   │   └── WindField.js                     [TV3] một trường gió dùng chung
│   ├── particles/
│   │   ├── ParticlePool.js                  [TV3] cấp/thu hồi slot
│   │   └── ParticleSystem.js                [TV3] nền tảng dùng chung với TV2
│   ├── effects/
│   │   ├── FireEffect.js                    [TV2]
│   │   ├── LogMaterial.js                   [TV2]
│   │   ├── FireLight.js                     [TV2]
│   │   ├── SmokeEffect.js                   [TV3]
│   │   └── EmberEffect.js                   [TV3]
│   ├── shaders/
│   │   ├── fire.vert.glsl / fire.frag.glsl   [TV2]
│   │   ├── log.vert.glsl / log.frag.glsl     [TV2]
│   │   ├── smoke.vert.glsl / smoke.frag.glsl [TV3]
│   │   └── ember.vert.glsl / ember.frag.glsl [TV3]
│   ├── interaction/
│   │   └── IgnitionController.js            [TV4] raycast -> UV -> lệnh
│   ├── ui/
│   │   └── Controls.js                      [TV4] thao tác và cài đặt
│   └── debug/
│       └── DebugView.js                     [TV4] nhiệt, nhiên liệu, phase, thống kê
├── tests/
│   ├── contracts.test.js                    [có] fixture và trường hợp lỗi
│   ├── surface.test.js                      [có] hướng trục, chọn ô, diện tích
│   ├── clock.test.js                        [có] FPS, pause, timeScale, quá tải
│   └── simulation.test.js                   [TV1] hành vi của mô hình thật
├── docs/
│   ├── data-contract.md                     [có] thỏa thuận bắt buộc khi ghép
│   ├── project-structure.md                 [có] tài liệu này
│   ├── team-workflow.md                     [có]
│   ├── fixtures/snapshot.v1.json            [có] dữ liệu mẫu dùng chung
│   ├── images/                              [ảnh chụp kết quả]
│   ├── report/README.md                     [có] khung phần báo cáo theo người
│   ├── combustion-model.md                  [TV1]
│   ├── parameters.md                        [TV1 tổng hợp; cả nhóm cung cấp]
│   ├── particle-budgets.md                  [TV3]
│   └── test-checklist.md                    [TV4; kết quả kiểm tra thực tế]
├── licenses/                                [thông báo giấy phép của tài nguyên/thư viện]
├── .gitignore                               [có]
├── index.html                               [có]
├── package.json                             [có]
├── package-lock.json                        [được tạo khi cài và phải commit]
├── README.md                                [có]
└── THIRD_PARTY_NOTICES.md                    [có]
```

## Vì sao chia như vậy

- `simulation/` không phụ thuộc Three.js nên TV1 phát triển và kiểm thử độc lập.
- `scene/LogSurface.js` là adapter duy nhất giữa lưới dữ liệu và vị trí thế giới; TV2/TV3 không tự suy đoán tọa độ.
- `effects/` tách theo chủ sở hữu; `particles/` dùng chung, tránh viết lại pool.
- `config/` lưu tham số thay vì rải số cố định vào shader và thuật toán. TV2/TV3 có thể tách tiếp file riêng nếu cùng sửa effectParameters thường xuyên.
- `shaders/` chỉ chứa mã GLSL. Với Vite có thể import nội dung bằng hậu tố `?raw`, ví dụ `import fragmentShader from '../shaders/fire.frag.glsl?raw'`.
- `public/` chỉ chứa tài nguyên tĩnh; không chứa logic và khóa truy cập. Ưu tiên tạo hình học/texture bằng mã khi đủ chất lượng.
- Fixture trong docs là tài nguyên phát triển; TV4 bỏ import fixture khỏi main khi nối mô hình thật.
- Không tạo hàng loạt file JS rỗng chỉ để đủ cây thư mục. Thành viên tạo file thật khi bắt đầu nhiệm vụ; luôn giữ bản chạy hiện tại hoạt động.

Các tên lớp nội bộ như BurnCell có thể thay đổi trong phạm vi người sở hữu. API công khai CombustionModel, EffectSource, StepContext và quy ước tọa độ phải theo data-contract.md.
