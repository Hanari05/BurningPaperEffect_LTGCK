# Cấu trúc

`[có]` đánh dấu tệp hiện có. `[TVx]` ghi người phụ trách theo [phân công](team-assignments.md). Cây dưới đây phản ánh bản tích hợp đủ bốn thành viên trên feat/controller-final.

```text
BurningPaperEffect_LTGCK/
├── .github/
│   ├── workflows/build.yml                   [có] test/build cho PR
│   ├── workflows/deploy-pages.yml            [có] test/build/deploy khi main thay đổi
│   └── pull_request_template.md              [có]
├── public/
│   ├── textures/                             dự phòng; publicDir tắt, không dùng cho runtime
│   ├── models/                               mở rộng, bản nền tạo giấy bằng mã
│   └── audio/                                mở rộng
├── src/
│   ├── assets/                               [có thư mục] import ảnh/font/âm thanh để nhúng
│   ├── main.js                               [có, TV4] khởi tạo và ghép mô-đun
│   ├── styles.css                            [có, TV4]
│   ├── config/
│   │   ├── defaults.js                       [có] contract 2.0.0, giấy, thời gian, gió
│   │   ├── combustionParameters.js           [có, TV1]
│   │   ├── effectParameters.js               [TV2/TV3; có thể tách theo effect]
│   │   └── qualityPresets.js                 [có, TV4]
│   ├── shared/
│   │   ├── contracts.js                      [có] DTO và enum phase
│   │   ├── assertSnapshot.js                 [có] bao gồm coverage/front/gone
│   │   ├── paperRules.js                     [có] ngưỡng mask, chọn ô, điều kiện châm
│   │   └── random.js                         [TV3, TV1 duyệt] PRNG theo seed
│   ├── core/
│   │   ├── SimulationClock.js                [có, TV1]
│   │   ├── FixturePreview.js                 [có, TV4] chỉ dùng trong test
│   │   ├── createParticleEffects.js          [có, TV4] lửa, khói và tàn theo preset
│   │   └── SceneController.js                [có, TV4] vòng lặp duy nhất
│   ├── simulation/
│   │   ├── BurnGrid.js                       [có, TV1]
│   │   ├── BurnCell.js                       [TV1, tùy chọn nội bộ]
│   │   └── CombustionModel.js                [có, TV1] API công khai
│   ├── scene/
│   │   ├── PaperSurface.js                   [có, TV4] tọa độ và nguồn phát
│   │   ├── PaperMesh.js                      [có, TV4] tự dựng hình giấy, kích thước và UV
│   │   ├── PaperMask.js                      [có, TV4] chọn vùng còn giấy
│   │   └── createScene.js                    [có, TV4]
│   ├── environment/WindField.js              [có, TV3]
│   ├── particles/
│   │   ├── ParticlePool.js                   [có, TV3] dùng chung với TV2
│   │   └── ParticleEmitter.js                [có, TV3]
│   ├── effects/
│   │   ├── PaperMaterial.js                  [có nền, TV2 phát triển tiếp]
│   │   ├── AshEffect.js                      [có, TV4] tro 3D từ phần giấy mất
│   │   ├── FireEffect.js                     [có, TV2; sở hữu FireFront]
│   │   ├── FireFront.js                      [có, TV2; ribbon chân lửa]
│   │   ├── FireLight.js                      [có, TV2]
│   │   ├── SmokeEffect.js                    [có, TV3]
│   │   └── EmberEffect.js                    [có, TV3]
│   ├── shaders/
│   │   ├── paper.vert.glsl / paper.frag.glsl  [có nền, TV2]
│   │   ├── fire.vert.glsl / fire.frag.glsl    [có, TV2]
│   │   └── fire-front.vert.glsl / fire-front.frag.glsl [có, TV2]
│   ├── interaction/IgnitionController.js     [có, TV4]
│   ├── ui/Presentation.js                    [có, TV4] phím tắt, chế độ trình diễn, kịch bản A–D
│   ├── ui/Controls.js                        [có, TV4]
│   └── debug/                                [có, TV4] DebugView và FixtureFlame
├── tests/
│   ├── contracts.test.js                     [có] schema, gone, vật liệu
│   ├── surface.test.js                       [có] UV, nguồn, diện tích/coverage
│   ├── paper-mask.test.js                    [có] lỗ, tro, ngưỡng và phép chọn
│   ├── clock.test.js                         [có] kế thừa fixed-step
│   ├── singlefile.test.js                    [có] kiểm tra tham chiếu tài nguyên
│   ├── scene-controller.test.js              [có] hàng đợi, reset, picking và thời gian
│   ├── paperfire-integration.test.js         [có, TV4] model, hạt, mask, đèn và texture
│   ├── fire-effect.test.js / fire-front.test.js / fire-light.test.js [có, TV2]
│   ├── smoke-effect.test.js / ember-effect.test.js  [có, TV3]
│   ├── wind-field.test.js / particle-pool.test.js   [có, TV3]
│   └── simulation.test.js                    [có, TV1] thuật toán thật
├── docs/
│   ├── data-contract.md                      [có] v2.0.0
│   ├── project-structure.md                  [có]
│   ├── team-assignments.md                   [có]
│   ├── team-workflow.md                      [có]
│   ├── build-and-deploy.md                   [có] HTML độc lập và GitHub Pages
│   ├── report/starter-checks.md              [có] kết quả kiểm tra bộ khung
│   ├── fixtures/paper-snapshot.v2.json        [có] đủ 7 phase
│   ├── images/                               ảnh kết quả
│   │   └── fire/                             [có thư mục] ảnh/video nghiệm thu TV2
│   ├── report/README.md                      [có] phân chương
│   ├── report/03-fire-and-materials.md        [có, TV2] lửa, vật liệu và shader
│   ├── combustion-model.md                   [có, TV1]
│   ├── parameters.md                         [có, TV1 tổng hợp]
│   ├── particle-budgets.md                   [có, TV3]
│   └── test-checklist.md                     [có, TV4]
├── licenses/three-LICENSE.txt                 [có]
├── scripts/verify-singlefile.mjs              [có] kiểm tra đầu ra
├── vite.config.js                            [có] inline assets, base tương đối, CSP
├── dist/index.html                           [sinh khi build] tệp chạy, không commit
├── .gitignore                                [có]
├── index.html                                [có]
├── package.json / package-lock.json           [có]
├── README.md                                 [có]
└── THIRD_PARTY_NOTICES.md                     [có]
```

Simulation quyết định giấy mất; PaperMaterial chỉ vẽ; PaperMask dùng chung paperRules để picking khớp shader. Không để mỗi phần có một bản burn mask riêng. Texture/geometry nền được tạo bằng mã; GLSL import bằng hậu tố ?raw qua Vite.

TV4 tiếp nhận và hoàn thiện hình giấy/UV trong tuần 1; TV2 phụ trách chất liệu, màu và vân giấy. Ảnh vân giấy có sẵn đặt trong src/assets/textures và import để nhúng, do TV2 bổ sung kèm nguồn/giấy phép; hình học phẳng được tự dựng bằng mã. Chi tiết công việc, sản phẩm và nghiệm thu nằm trong team-assignments.md.

Đường chạy chính import trực tiếp CombustionModel, FireLight và bộ tạo ba hệ hạt. Shader khói và tàn được nhúng trong module tương ứng. FixturePreview và FixtureFlame không nằm trong đường chạy chính.

Không commit node_modules/dist. Báo cáo PDF và bản chạy đóng gói đính kèm GitHub Release. Giữ nguyên giấy phép tài nguyên bên ngoài.
