# Chương 01 — Tổng quan, thiết kế hệ thống và tạo hình tờ giấy

## 1.1 Đề bài và phạm vi

PaperFire dựng một tờ giấy phẳng trong cảnh 3D và trình bày diễn biến nhiệt, lửa, than/tro, khói, tàn và lỗ thủng do mất vật liệu. Hân (TV4) phụ trách mặt giấy, ánh xạ, cảnh, tương tác, tích hợp và đóng gói. Bản bàn giao này dùng dữ liệu mẫu để kiểm thử giao diện giữa các hệ. Trường `phase`, `coverage` và các intensity trong cảnh mẫu giữ nguyên cho đến khi người dùng đặt lại hoặc nạp mẫu.

## 1.2 Kiến trúc và công nghệ

JavaScript quản lý hàng đợi lệnh và bước mô phỏng. Three.js dựng mesh, camera, raycast và renderer WebGL2. GLSL lấy mẫu hai texture dữ liệu để tô giấy, hiển thị các trường debug và bỏ fragment tại ô đã mất. Vite nhúng mã, shader, CSS và fixture vào một HTML.

```mermaid
flowchart LR
    Input[UI và raycast] --> Mask[PaperMask và hàng đợi lệnh]
    Mask --> Scene[SceneController]
    Scene --> Clock[SimulationClock 60 Hz]
    Clock --> Model[CombustionModel hoặc FixturePreview]
    Model --> Snapshot[Snapshot v2.0.0]
    Snapshot --> Paper[PaperMaterial và PaperMask]
    Snapshot --> Sources[PaperSurface.createSources]
    Sources --> Effects[Lửa, khói và tàn]
    Wind[WindField] --> Effects
    Paper --> Render[WebGL render một lần mỗi khung]
    Effects --> Render
    Render --> Debug[Thống kê]
```

## 1.3 Tạo hình và dựng cảnh

`PaperMesh` dựng mặt phẳng bằng bốn đỉnh, sáu chỉ số cho hai tam giác và pháp tuyến hướng `+Y`. Kích thước chung là `0,297 × 0,210 m`. Tọa độ `y = 0,035 m` là cao độ toàn mặt phẳng so với nền. `PaperMaterial` cấu hình `DoubleSide` để vật liệu hiển thị ở hai phía; mesh tiếp nhận vật liệu từ bên gọi. Camera mặc định nhìn chéo, có góc từ trên để đối chiếu các ô. Nền có lưới để nhận ra fragment đã bị loại bỏ qua lỗ.

![Tờ giấy nguyên sau khi đặt lại](../images/paper/01-intact-paper.png)

Lưới dữ liệu `64 × 48` độc lập với số tam giác. Khi cần cảnh thử, `FixturePreview` lấy ô tương ứng trong fixture `12 × 8` bằng UV tại tâm ô mới. Phương pháp nearest giữ bảy phase và lỗ rời rạc; mép có thể dịch trong phạm vi nửa ô của lưới đích.

## 1.4 UV và ánh xạ tọa độ

| Góc UV | X (m) | Y (m) | Z (m) |
|---|---:|---:|---:|
| `(0, 0)` | −0,1485 | 0,035 | −0,105 |
| `(1, 0)` | +0,1485 | 0,035 | −0,105 |
| `(0, 1)` | −0,1485 | 0,035 | +0,105 |
| `(1, 1)` | +0,1485 | 0,035 | +0,105 |

`x = (u − 0,5) × length` và `z = (v − 0,5) × width`. Tâm ô cột `c`, hàng `r` có `u = (c + 0,5) / cols` và `v = (r + 0,5) / rows`. `PaperSurface` ánh xạ tâm ô thành vị trí nguồn phát, truyền riêng pháp tuyến `+Y`, `areaM2 = length × width / (cols × rows)`, coverage và từng intensity. Khi `u` hoặc `v` đúng bằng 1, phép chọn dừng ở cột hoặc hàng cuối.

## 1.5 Chọn điểm và điều khiển

Click hoặc chạm ngắn sử dụng UV nội suy từ giao điểm raycast. Kéo điều khiển camera. `PaperMask` lượng tử hóa coverage cùng shader và xem ô có vật liệu khi `round(coverage × 255) > 2`. Ô còn vật liệu chỉ được đưa vào hàng đợi châm khi `fuel + char > 10⁻⁶`. Model thật kiểm tra lần nữa ở thời điểm nhận lệnh vì ô có thể đổi sau thao tác người dùng.

`SimulationClock` tích lũy giây mô phỏng ở `1/60 s` mỗi bước, nhận tối đa `0,1 s` thời gian khung và `8` bước mỗi khung. Hàng đợi xử lý trước substep. Pause giữ thời gian và hạt, camera vẫn dùng được. Đổi tab xóa thời gian chờ. Reset đưa snapshot, mask, texture, nguồn, hạt và thống kê về trạng thái đầu lượt, giữ thiết lập gió, camera, chất lượng, tốc độ và pause.

![Đối chiếu lỗ thủng trong chế độ coverage](../images/paper/03-mask-picking.png)

## 1.6 Bàn giao giữa các thành viên

| Thành viên | Dữ liệu và giao diện bàn giao |
|---|---|
| Lan (TV1) | `CombustionModel` nhận lệnh châm và xuất snapshot đúng phiên bản. Đồng hồ bước cố định đã có. |
| Uy (TV2) | `PaperMaterial` nhận snapshot và UV chung. `FireEffect` đọc các nguồn với `fireIntensity > 0`. |
| Diệp (TV3) | `WindField`, `SmokeEffect` và `EmberEffect` của nhánh hạt được ghép qua API công khai. |
| Hân (TV4) | `SceneController`, tạo cảnh, picking, lệnh UI, đo hiệu năng, tài liệu và bản chạy HTML. |

Tham chiếu kỹ thuật trong kho gồm [hợp đồng dữ liệu](../data-contract.md), [bàn giao TV3](../tv3-handoff.md) và [thông báo giấy phép](../../THIRD_PARTY_NOTICES.md).
