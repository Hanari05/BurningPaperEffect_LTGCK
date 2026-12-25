# Hợp đồng dữ liệu

## Tích hợp hiển thị trên feat/controller-final

- `StepContext.surface` của cảnh giấy dùng `toWorld(u, v)` trả về vị trí {x, y, z} theo mét. AshEffect đọc các điểm chuyển 255 → 0 và lịch sử ô trong snapshot. Sau khi cháy hết, gió có thể nhấc tro nhẹ lên một lần mà không chạy lại mô hình nhiệt.
- FireFront nội suy đường biên trên lưới tâm ô bằng Marching Squares. Hai ô chéo được tách riêng. Kiểm tra hai đầu và trung điểm đoạn với fineMask để loại đoạn trên lỗ. Phép nội suy không sửa snapshot hoặc điểm sinh hạt.
- Lệnh `set-quality` thay đổi ngay lúc ready. Với running hoặc finished, lưu lựa chọn cuối ở `pendingQuality` đến reset, kể cả khi paused. Chọn lại mức đang dùng sẽ hủy yêu cầu. Cảnh báo được đưa ra bằng `onQuality(current, pending)`.
- Chạy mẫu dùng hàng đợi lệnh có sẵn, reset trước các lệnh ignite. Không thêm trường bắt buộc vào dữ liệu JSON.

## Hợp đồng nền

**Phiên bản: 2.0.0. Đối tượng: một tờ giấy có lưới nhiệt UV cố định và mặt hiển thị cong.** Hợp đồng này thay thế v1.0.0 của bộ khung vật liệu trước. Lửa, khói, than hồng, vòng đời hạt và phối hợp hiệu ứng vẫn là yêu cầu Level 3.

Đây là mô hình đồ họa game xấp xỉ, không phải mô phỏng hóa học chính xác. Heat không phải độ C. Các từ **phải/không được** là quy tắc kết nối; ngưỡng và tham số ghi gợi ý có thể hiệu chỉnh trong phạm vi đã công bố.

## 1. Chủ sở hữu và hướng dữ liệu

| Phần | Chủ trì | Trách nhiệm |
|---|---|---|
| simulation/, SimulationClock, quy tắc paperRules | TV1 | Nhiệt, vật liệu, coverage, biên cháy, phase, cường độ hiệu ứng |
| FireEffect, PaperMaterial, FireLight, shader lửa/giấy | TV2 | Hình ảnh theo dữ liệu mô phỏng; không tự tính cháy lan |
| particles/, WindField, SmokeEffect, EmberEffect | TV3 | Sinh, cập nhật, thu hồi hạt và chuyển động trong gió |
| scene/, PaperMask, interaction/, UI/debug, SceneController | TV4 | Ánh xạ, chọn điểm hợp lệ, điều phối, camera, đóng gói |
| contracts, fixture, validator, hợp đồng này | TV1 điều phối, cả nhóm duyệt | Định nghĩa kết nối dùng chung |

```text
UI -> lệnh châm -> CombustionModel -> SimulationSnapshot
                                       |          |
                        PaperSurface.createSources()  PaperMaterial / PaperMask / DebugView
                                       |
                              Fire / Smoke / Ember
WindField ---------------------------> chuyển động hiệu ứng
SceneController --------------------> một vòng lặp điều phối duy nhất
```

Snapshot, yêu cầu châm và nguồn phát là dữ liệu JavaScript thuần; không chứa THREE.Vector3, mesh, DOM hay hàm. StepContext có WindField là runtime service nên không phải DTO để lưu JSON. Simulation và quy tắc mask CPU không được import Three.js.

## 2. SurfaceConfig, tọa độ và UV

```js
{
  id: 'paper-sheet',
  length: 0.297, // mét, chiều theo X; > 0
  width: 0.21,   // mét, chiều theo Z; > 0
  height: 0.035, // cao độ mặt giấy trên nền; > 0, KHÔNG phải độ dày giấy
  cols: 64,     // cột theo u, nguyên dương
  rows: 48      // hàng theo v, nguyên dương
}
```

Y hướng lên; mặt nền y=0; mặt giấy y=height. 1 đơn vị = 1 mét quy ước. Giấy giữ cố định, camera nhìn chếch xuống. Không mô phỏng giấy cong hoặc chuyển động cơ học trong bản bắt buộc.

```js
x = (u - 0.5) * length; // u=0 ở -X, u=1 ở +X
y = height;
z = (v - 0.5) * width;  // v=0 ở -Z, v=1 ở +Z
normal = { x: 0, y: 1, z: 0 };
```

UV logic thuộc [0,1]. Không lấy UV mặc định của một geometry bất kỳ rồi mặc định hướng đã đúng. PaperMesh mẫu tạo UV đúng quy ước; PaperSurface chuyển điểm thế giới sang UV khi chọn.

Lưới theo hàng: `id = row*cols+col`; `col=id%cols`; `row=floor(id/cols)`; tâm ô `u=(col+0.5)/cols`, `v=(row+0.5)/rows`. Mảng cells đủ cols*rows ô, cells[id].id=id, kể cả ô đã thành lỗ. Biên u/v=1 thuộc hàng/cột cuối; ngoài miền là lỗi. Biên giấy không nối vòng.

Thay độ phân giải chỉ khi khởi tạo lại toàn hệ thống. 64×48 là điểm xuất phát; fixture dùng 12×8 cho dễ kiểm tra. Hệ số truyền nhiệt phải xét kích thước ô, không giả định cứ tăng số ô là giữ nguyên tốc độ lan.

## 3. CellSnapshot: vật liệu, khoảng trống và đường biên

| Trường | Miền | Ý nghĩa |
|---|---|---|
| id | Số nguyên >=0 | Mã vùng |
| u, v | [0,1] | Tâm vùng theo mục 2 |
| heat | [0,1] | Mức nóng quy ước |
| fuel | [0,1] | Phần giấy chưa cháy còn lại so với vật liệu ban đầu của ô |
| char | [0,1] | Phần vật liệu than hóa còn lại |
| ash | [0,1] | Phần tro còn lại trên mặt giấy |
| coverage | [0,1] | Mức phủ vật liệu xấp xỉ, điều khiển mất giấy và trọng số nguồn phát |
| frontIntensity | [0,1] | Mức hoạt động tại biên chuyển tiếp đang cháy do mô hình quyết định |
| fireIntensity | [0,1] | Cường độ sinh lửa cục bộ |
| smokeIntensity | [0,1] | Cường độ sinh khói cục bộ |
| glowIntensity | [0,1] | Mức viền/than nóng phát sáng |
| emberIntensity | [0,1] | Cường độ sinh mảnh tàn cháy nhỏ |
| phase | Enum mục 4 | Trạng thái ngữ nghĩa |

Mọi số hữu hạn, không NaN/Infinity/undefined. `fuel+char+ash <= 1+1e-6`. Phần thiếu hụt là vật liệu thoát khỏi vật thể. Coverage không bằng fuel, không bắt buộc bằng tổng ba phần vật liệu: giấy đã hết nhiên liệu vẫn có thể còn lớp than/tro che phủ. Đây là đại lượng hình học xấp xỉ riêng, không phải bảo toàn khối lượng thật.

Trong một lượt cháy, coverage không được tăng; chỉ reset khôi phục về 1. Khi vật liệu yếu/mất đi, mô hình giảm coverage theo quy tắc có tài liệu. Việc hết fuel **không tự động tạo lỗ ngay**.

Front không phải toàn bộ đường bao hình học của giấy. Chỉ phần chuyển tiếp đang hoạt động mới có frontIntensity>0; mép tờ giấy nguyên, lạnh không tự phát sáng/phát lửa. TV1 có thể kết hợp nhiệt, nhiên liệu đang chuyển hóa và lân cận để xác định front; phải ghi công thức. FireIntensity>0 yêu cầu frontIntensity>0. Intensity đã bao gồm ảnh hưởng hoạt động của front: TV2/TV3 không nhân frontIntensity thêm lần nữa vào emission.

## 4. Phase và trạng thái lỗ thủng

| Phase | Ý nghĩa |
|---|---|
| unburned | Giấy còn nguyên/chưa đủ nóng |
| heating | Đang nóng lên nhưng chưa có lửa |
| flaming | Cháy có lửa tại vùng chuyển tiếp |
| smoldering | Than hóa/âm ỉ, có thể còn tín hiệu smokeIntensity và glow; fireIntensity=0. Khói tiếp tục sinh khi smokeIntensity > 0. |
| cooling | Phản ứng không còn tự duy trì; nhiệt và hiệu ứng giảm |
| spent | Còn vật liệu trơ/tro nhưng đã nguội; front và bốn intensity bằng 0 |
| gone | Đã mất vật liệu; coverage, heat, fuel, char, ash, front và bốn intensity đều bằng 0 |

`spent` không đồng nghĩa `gone`. Tro còn trên giấy vẫn có thể nhìn thấy và che nền dù không còn cháy. Gone là trạng thái kết thúc không đảo ngược cho ô trong một lượt chạy; chỉ reset khôi phục giấy. Không truyền nhiệt bằng liên kết vật liệu qua ô gone, không phát hạt hoặc châm lại ô gone.

Lộ trình minh họa: unburned -> heating -> flaming -> smoldering/cooling -> spent hoặc gone. Vùng chưa đủ điều kiện có thể nguội về unburned; không bắt buộc mọi ô phải đi qua mọi phase. Không để shader/effect tự phân loại phase bằng ngưỡng riêng.

## 5. Quy tắc mask CPU/GPU — bắt buộc giống nhau

Trong bản nền, mỗi ô có coverage hằng theo ô. Lấy mẫu **nearest**, không nội suy giữa ô và không tự thêm noise làm thay đổi silhouette trên GPU.

```js
byte = Math.round(cell.coverage * 255);
present = byte > 2; // shared/paperRules.js
```

Snapshot phải chuẩn hóa trường hợp không present thành coverage=0, phase=gone và các trường bằng 0 như mục 4. Không để giá trị nhỏ còn sót khiến GPU ẩn mà CPU nhận là giấy. Shader dùng texture byte, texel tại tâm ô và ngưỡng `byte < 2.5` để discard; tương đương byte nguyên <=2. NearestFilter, flipY=false, không mipmap và không chuyển không gian màu cho texture dữ liệu.

Phép lấy ô trên cả CPU/GPU: `col=min(cols-1,floor(u*cols))`, tương tự row, sau clamp u/v vào [0,1] cho sai số biên được cho phép. Không bọc UV.

PaperMask.sample(u,v) trả `{cellId, coverage, present, ignitable, phase}`. `ignitable = present && fuel+char > 1e-6`. Chọn được hình học bằng raycast chưa đủ: fragment bị discard vẫn còn hình học nền. TV4 phải kiểm tra mask trước khi gửi lệnh châm; TV1 kiểm tra lại khi nhận lệnh.

Trong preview, lỗ còn dạng ô rõ vì dùng fixture thô. TV2 có thể cải thiện độ mịn bằng lưới cao hơn. Muốn silhouette cong/nhiễu/nội suy thì mở PR bổ sung cùng một hàm lấy mẫu CPU/GPU và test picking tương ứng; không chỉ sửa shader để tạo lỗ khác với mask CPU. Có thể thêm nhiễu màu/độ sáng ngay mà không đổi mask.

## 6. Snapshot, quyền sở hữu và seed

```js
{
  contractVersion: '2.0.0',
  seed: 2026,      // uint32
  revision: 0,     // tăng 1 mỗi step, reset về 0
  simTime: 0,      // giây mô phỏng
  surface: { /* mục 2 */ },
  cells: [ /* mục 3, đủ tất cả ô */ ]
}
```

TV1 sở hữu snapshot, bên nhận chỉ đọc. getSnapshot trả view có thể được cập nhật tại step/reset kế tiếp; nếu lưu lịch sử phải tự sao chép. Không JSON stringify toàn bộ lưới mỗi khung hình. Không đưa danh sách hạt vào snapshot.

Cùng seed, cấu hình, số bước và lệnh áp dụng ở cùng bước phải cho kết quả mô hình lặp lại trong cùng môi trường. Không cam kết GPU giống từng pixel trên mọi máy. Mỗi effect dùng luồng PRNG riêng từ seed+tên hệ; thêm khói không làm thay đổi chuỗi ngẫu nhiên của cháy.

## 7. API mô hình cháy — TV1

```js
const simulation = new CombustionModel({ surface, seed, parameters });
const result = simulation.ignite({ u, v, radius, power, duration });
simulation.step(dt);
const snapshot = simulation.getSnapshot();
simulation.reset({ seed });
simulation.dispose();
```

Khởi tạo/reset: fuel=coverage=1; heat/char/ash/front và bốn intensity=0; unburned; simTime=revision=0. Step đồng bộ, không await và không phụ thuộc Three.js, tăng thời gian/revision rồi cập nhật snapshot đầy đủ.

Yêu cầu châm: u/v thuộc [0,1]; radius mét >0 và <=0.1, gợi ý 0.012; power [0,1], gợi ý 1; duration giây mô phỏng >0 và <=5, gợi ý 0.75. Ngoài miền ném RangeError. Lệnh hợp lệ nhưng chọn lỗ trả `{accepted:false,reason:'hole'}`; còn vật liệu trơ trả reason 'no-fuel'; tiếp nhận trả `{accepted:true,reason:'accepted'}`. Không thay đổi mô hình nếu từ chối.

Ignite đăng ký nguồn nhiệt có thời hạn; không tự chạy step hoặc ép phase. Phạm vi theo khoảng cách mét trên giấy: sqrt(((uCell-u)*length)^2+((vCell-v)*width)^2). Nếu radius nhỏ hơn ô, ít nhất tác động ô được chọn còn cháy được. Nguồn nhiệt bên ngoài có thể nung nhiều ô hợp lệ trong bán kính; nó không làm ô gone hiện lại. Điều này khác với liên kết truyền nhiệt qua vật liệu, vốn không bắc qua ô gone. Nhiều nguồn có thể cùng tồn tại, TV1 công bố cách giới hạn tổng nhiệt.

Duration giảm bằng dt mô phỏng; pause không làm nguồn hết hạn. Cấp nhiệt yếu/ngắn có thể không duy trì cháy, nhưng tham số mặc định phải được thử để demo thành công. Reset xóa nguồn nhiệt đang hoạt động. Dispose chỉ giải phóng tài nguyên của mô-đun, gọi lặp lại không lỗi.

TV1 dùng hai bộ trạng thái hoặc cách tương đương khi truyền nhiệt để thứ tự duyệt không gây lệch hướng. Ghi rõ lân cận bốn/tám ô, điều kiện biên, xử lý gone và ảnh hưởng kích thước lưới. Bản bắt buộc chưa mô phỏng oxy, nước, độ ẩm hoặc gió ảnh hưởng phản ứng.

## 8. EffectSource — TV4 ánh xạ; TV2/TV3 sử dụng

PaperSurface.createSources(snapshot) xuất mảng theo cellId tăng dần, chỉ từ ô present và có ít nhất một trong bốn intensity >0:

```js
{
  cellId: 17,
  position: { x: -0.012375, y: 0.035, z: -0.065625 }, // tâm ô 17, lưới fixture 12×8
  normal: { x: 0, y: 1, z: 0 },
  areaM2: 0.0006496875, // diện tích ô hình học; không nhân coverage trước
  coverage: 0.6,
  frontIntensity: 0.9,
  fireIntensity: 0.8,
  smokeIntensity: 0.45,
  glowIntensity: 0.9,
  emberIntensity: 0.04
}
```

Position thực tế phải là tâm ô: dùng PaperSurface.toWorld(cell.u,cell.v), không copy vị trí minh họa. `areaM2=length*width/(cols*rows)`; coverage giữ riêng. Snapshot và PaperSurface phải cùng cấu hình, khác cấu hình là lỗi.

Intensity là cường độ trên phần vật liệu còn lại; **chưa bao gồm coverage**. Tốc độ sinh mỗi effect:

```js
rate = maxRatePerM2 * source.areaM2 * source.coverage * source.smokeIntensity;
birthBudget += rate * dt;
births = Math.floor(birthBudget);
birthBudget -= births;
```

Khói sinh theo smokeIntensity độc lập với fireIntensity. Khi nguồn khói tắt, hạt cũ bay tiếp đến hết tuổi. Thay smokeIntensity bằng fireIntensity/emberIntensity tương ứng cho hệ khác. Không nhân coverage hoặc front thêm lần nữa trong intensity; không dùng số hạt/frame. Quy tắc này giúp giữ tổng rate khi đổi độ mịn lưới trong trường intensity đồng đều. Ánh sáng tổng cũng dùng trọng số areaM2*coverage.

Ngân sách phần lẻ thuộc effect. Có thể tích lũy tổng rồi chọn nguồn theo trọng số, hoặc giữ phần lẻ theo cell kể cả khi nguồn tạm tắt. Không xả backlog sinh hạt bị bỏ vì vượt capacity. Khi sources rỗng hoặc lửa tại ô tắt, vẫn cập nhật hạt cũ. Hạt lửa hết đời không mặc định đổi thành khói.

Điểm sinh phân bố trong ô nguồn và dịch nhẹ theo normal; không nhảy sang ô gone. Nếu sau này dùng silhouette mịn trong ô, cần lấy mẫu vị trí hợp lệ theo cùng mask mới. Trong bản nearest, toàn ô present là vùng chọn/hiển thị hợp lệ; coverage là trọng số xấp xỉ, không biểu diễn hình học dưới cấp ô.

## 9. Gió và API hiệu ứng

```js
const wind = new WindField({ speed: 0.05, angleDeg: 0, gustStrength: 0, seed });
wind.setSettings({ speed, angleDeg, gustStrength });
wind.sample(position, simTime); // Vec3 vận tốc gió, m/s
wind.reset({ seed });
```

Speed [0,0.5] m/s quy ước, angleDeg [0,360), gustStrength [0,1]. Hướng là nơi gió **thổi tới**: 0°=+X, 90°=+Z, 180°=-X, 270°=-Z. Gió nền = speed*{cos(angle),0,sin(angle)}. Speed=0 không có gió nhưng hạt vẫn có lực nâng quy ước do nhiệt.

Sample không thay đổi PRNG/bộ đếm theo thứ tự gọi; cùng seed/vị trí/thời gian cho cùng kết quả. Tất cả effect đọc cùng WindField, có hệ số bám gió riêng. Gió bản này chỉ tác động chuyển động hiệu ứng, chưa thổi cong giấy hay thay tốc độ cháy. Reset giữ settings nhưng khởi tạo lại seed.

```js
const effect = new SmokeEffect({ scene, capacity, seed, parameters });
effect.step(dt, { simTime, snapshot, sources, wind });
effect.sync(alpha);
effect.getStats(); // { alive, capacity, droppedBirths }
effect.reset({ seed });
effect.dispose();
```

Step sinh/cập nhật/thu hồi hạt bằng giây mô phỏng. SimTime là cuối bước và khớp snapshot.simTime. Sync chỉ chuyển dữ liệu lên GPU, có thể nội suy với alpha [0,1), không tăng tuổi hoặc sinh hạt. Không tự tạo requestAnimationFrame trong effect. Shader chuyển động dùng simTime/tuổi hạt, không đọc Date.now làm hoạt ảnh chạy khi pause.

Capacity cố định; đầy thì bỏ phần sinh vượt chỗ trống và tăng droppedBirths, không giữ backlog. Hạt hết tuổi hoặc mờ hết phải trả về pool. Reset xóa hạt, phần lẻ, thống kê và seed riêng. Dispose gỡ object/hủy tài nguyên mà mô-đun sở hữu; tránh hủy tài nguyên dùng chung của phần khác.

## 10. Pool dùng chung — TV3 triển khai, TV2 sử dụng

```js
const pool = new ParticlePool(capacity);
const id = pool.acquire(); // số slot hoặc -1 nếu đầy; dữ liệu slot được đưa về 0
const a = pool.arrays;
pool.forEachAlive(id => { /* cập nhật; được release chính id đang duyệt */ });
pool.release(id); // true nếu thu hồi, false nếu không sống
pool.reset();
pool.aliveCount;
pool.capacity;
```

Arrays: Float32Array(capacity) cho x,y,z,vx,vy,vz,age,lifetime,size,alpha. Position mét, velocity m/s, age/lifetime giây, size kích thước cơ sở toàn phần mét, alpha [0,1]. Effect phải gán lifetime>0 sau acquire, trước update/render. ID có thể tái sử dụng, không giữ như mã hạt vĩnh viễn.

Không acquire trong forEachAlive. Được release slot đang duyệt; pool không được bỏ sót/duyệt hai lần các slot còn lại. Trình tự effect là sinh trước, cập nhật sau. Mảng giữ nguyên tham chiếu; trường phụ theo slot thuộc effect và phải khởi tạo lại khi acquire.

ParticleSystem là lớp hỗ trợ nội bộ, FireEffect không bắt buộc kế thừa. TV2 có thể dùng mock đúng API khi TV3 chưa xong; chỉ ghép một pool dùng chung về thiết kế vào main.

## 11. PaperMaterial, texture và phép chọn

```js
const paperMaterial = new PaperMaterial(snapshot);
paperMaterial.sync(snapshot);
paperMaterial.setDebugMode('coverage');
const paper = createPaperMesh(snapshot.surface, paperMaterial.material);
const mask = new PaperMask(snapshot);
mask.sync(snapshot);
mask.sample(u,v);
```

Hai texture byte RGBA, đúng kích thước cols×rows, thứ tự texel theo id:

| Texture | R | G | B | A |
|---|---|---|---|---|
| stateMap | heat | char | ash | fuel |
| maskMap | coverage | frontIntensity | glowIntensity | phaseIndex |

Các trường [0,1] mã hóa round(value*255). PhaseIndex là byte nguyên 0..6 theo enum unburned,heating,flaming,smoldering,cooling,spent,gone (không nhân 255 trước khi ghi); shader đọc bằng channel*255. Cả hai texture nearest, không flipY/mipmap, không color space cho dữ liệu. LookupUV lấy đúng tâm ô. Mode: off,heat,fuel,char,coverage,front,phase. Lỗ vẫn ẩn ở mọi mode, không tự tô lỗ thành giấy để debug.

Shader bỏ vẽ cả màu lẫn chiều sâu của lỗ bằng discard, không dùng một tấm hình chữ nhật màu đen che lên. DoubleSide cho giấy mỏng; mọi depth/shadow pass bổ sung sau cũng phải dùng cùng mask. PaperMaterial mẫu chưa có shadow pass tùy chỉnh; không bật bóng nguyên tấm rồi coi là đã đúng lỗ.

TV2 bổ sung chi tiết viền, sém, glow và lửa. Không đổi UV/mask khi TV4 chưa cập nhật picking. TV4 kiểm tra mask khi người dùng chọn; TV1 vẫn xác thực trạng thái tại thời điểm áp dụng lệnh để xử lý trường hợp giấy đã mất giữa lúc click và step.

## 12. Đồng hồ và thứ tự cập nhật

FixedDt=1/60 giây, timeScale [0.25,4] chỉ nhân tại SimulationClock. WallDt lấy chênh timestamp requestAnimationFrame chia 1000; nhận tối đa 0.1 giây/frame và 8 substep. Nếu quá tải, bỏ backlog nguyên bước, giữ phần lẻ, báo droppedSimulationSeconds; có thể chậm hơn thời gian thực thay vì nhảy mô phỏng.

```js
drainCommands();
const frame = clock.advance(wallDt, runtimeSettings, (dt, nextTime) => {
  simulation.step(dt);
  const snapshot = simulation.getSnapshot();
  const sources = surface.createSources(snapshot);
  const context = { simTime: nextTime, snapshot, sources, wind };
  fire.step(dt, context);
  smoke.step(dt, context);
  embers.step(dt, context);
});
const snapshot = simulation.getSnapshot();
const sources = surface.createSources(snapshot);
paperMaterial.sync(snapshot);
mask.sync(snapshot);
fireLight.sync(snapshot, sources);
fire.sync(frame.alpha); smoke.sync(frame.alpha); embers.sync(frame.alpha);
debugView.sync(snapshot, { fire: fire.getStats(), smoke: smoke.getStats(), embers: embers.getStats() });
renderer.render(scene, camera);
```

Đây là pseudocode tích hợp khi các mô-đun hoàn thành; preview hiện tại chưa chạy vòng cháy. Snapshot.simTime phải khớp nextTime, sai số kiểm tra <=1e-6 trong phiên thử. Mỗi frame dựng hình một lần; đừng nhân dt/timeScale lần nữa trong effect. Có thể tái sử dụng texture/source buffers khi tối ưu mà không đổi contract.

## 13. Lệnh, pause, reset, đổi tab

```js
{ type:'ignite', payload:{u:0.25,v:0.5,radius:0.012,power:1,duration:0.75} }
{ type:'set-wind', payload:{speed:0.05,angleDeg:90,gustStrength:0} }
{ type:'set-paused', payload:{paused:true} }
{ type:'set-time-scale', payload:{timeScale:2} }
{ type:'set-debug-mode', payload:{mode:'coverage'} }
{ type:'reset', payload:{seed:2026} }
```

TV4 sở hữu hàng đợi; xử lý theo thứ tự trước substep, không sửa giữa step. UI/picking không sửa trực tiếp cell. Ignite lúc pause có thể đăng ký nguồn nhưng chỉ tiêu thụ duration khi tiếp tục step; chưa có lửa xuất hiện ngay khi đang dừng.

Pause dừng nhiệt, mất giấy, nguồn nhiệt, tuổi hạt, sinh hạt và hoạt ảnh shader; camera/UI vẫn dùng được. Clock xóa phần lẻ khi pause, không tích lũy thời gian chờ.

Reset nguyên khối: simulation, clock, các effect, wind seed, PaperMask, texture dữ liệu, source/emission buffers, debug counters; giấy trở lại nguyên vẹn, coverage=1 ở mọi ô. Giữ camera, gió, chất lượng, timeScale và trạng thái pause. Xóa lệnh ignite chưa áp dụng trước reset; lệnh tới sau reset thuộc lượt mới.

Tab ẩn: không cập nhật thời gian; khi trở lại đồng bộ timestamp và clearBacklog, không bù thời gian đã ẩn hoặc đổi lựa chọn pause của người dùng.

## 14. Fixture và checklist nghiệm thu

Fixture chung: docs/fixtures/paper-snapshot.v2.json, 12×8, đủ bảy phase, gồm lỗ bên trong, ô chỉ có khói và phần tro nguội. Đừng xem revision=simTime=0 của fixture như trạng thái khởi tạo thật: đây là ảnh chụp tổng hợp để phát triển song song, không do thuật toán cháy tạo ra.

- [ ] Cả nhóm dùng v2.0.0 và cùng SurfaceConfig.
- [ ] Bốn góc UV và biên u/v=1 chọn đúng ô, không lật trục.
- [ ] Lỗ thủng nhìn xuyên xuống nền; không chỉ đổi thành màu đen.
- [ ] Click lỗ bị chặn ở UI và model; tro spent không có nhiên liệu cũng bị từ chối.
- [ ] Gone không phát hiệu ứng, truyền nhiệt qua vật liệu hoặc xuất hiện lại trước reset.
- [ ] Fuel=0 chưa bắt buộc coverage=0; còn than có thể âm ỉ, còn tro có thể che nền.
- [ ] Viền lạnh không phát sáng/lửa; lửa xuất hiện từ vùng front đang hoạt động.
- [ ] Ô còn giấy có smokeIntensity > 0 vẫn phát khói dù không còn lửa.
- [ ] Gió đúng bốn hướng; pause/timeScale/reset/tab đúng mục 13.
- [ ] Tăng độ mịn lưới không tự nhân tổng rate; coverage chỉ tính một lần.
- [ ] 30/60/120 FPS cho thời gian và lượng phát tương đương khi chưa quá tải.
- [ ] Nhiều lần reset không tăng số object, listener, texture, hạt hoặc nguồn sáng.
- [ ] npm test và npm run build thành công trước PR.

Test nền tảng không chứng minh cháy lan tự nhiên hay shader đạt chất lượng hình ảnh. TV1 bổ sung test chuyển trạng thái, coverage giảm và không bắc cầu lỗ; cả nhóm kiểm tra hình ảnh/hiệu năng trên máy trình diễn.

## 15. Phân công kết nối và migration

TV1 xuất snapshot thật đúng API; TV2/TV3 bắt đầu từ fixture và createSources; TV4 thay fixture bằng model khi sẵn sàng. Chi tiết mốc và file bàn giao: team-assignments.md. Không tự thay schema trong nhánh hiệu ứng.

Thay đổi so với bộ khung trước: LogSurface -> PaperSurface; LogMaterial -> PaperMaterial; LogMesh -> PaperMesh; log shader -> paper shader; surface.id -> paper-sheet; topY -> height; thêm coverage/frontIntensity/gone; thêm PaperMask/paperRules; rate phát hạt tính coverage đúng một lần; fixture v1 không còn hợp lệ. SimulationClock và API pool/effect cơ bản giữ nguyên.

Mọi thay đổi schema phải sửa cùng contract, JSDoc, fixture, validator và bên sử dụng, được TV1 và ít nhất một người nhận dữ liệu duyệt. So khớp phiên bản chính xác; không bỏ qua lỗi version. Thêm trường công khai nâng minor; đổi tên/đơn vị/ý nghĩa nâng major. Sửa văn phong không đổi schema không cần nâng version.

CurvedPaper biến dạng theo nhiệt và mức tiêu hao vật liệu. Chưa mô phỏng cơ học rách, tách mảnh, chất lưu hay độ ẩm. Tro rơi, smoke ribbon và glow hậu kỳ là mở rộng sau khi các chức năng chính hoàn thiện.

## 16. Quy tắc mở rộng (bản tích hợp C 3D)

Các bổ sung dưới đây giữ nguyên `contractVersion: '2.0.0'` và 7 `phase` với vai trò **phần mở rộng tùy chọn** để tương thích ngược với fixture/shader hiện tại và tránh lệch phiên bản giữa 4 nhánh hoàn thiện cuối. Đề xuất nâng lên `2.1.0` nếu cả nhóm chốt bắt buộc `fineMask` và `StepContext.surface` trong mọi snapshot/fixture (khi đó cập nhật đồng bộ `defaults.js`, `contracts.js`, `assertSnapshot.js`, `paper-snapshot.v2.json` và test so khớp phiên bản).

### 16.1 Mặt nạ nhị phân mịn (`src/shared/fineMask.js`) & Xác thực
- `SimulationSnapshot` có thể đính kèm view chỉ đọc tùy chọn `fineMask: { cols, rows, subdivision, data }`:
  - `subdivision`: số nguyên trong `[1, 8]` (constructor model mặc định `4`, cảnh chính dùng `8` → `512 × 384` cho lưới nhiệt `64 × 48`).
  - `cols = surface.cols * subdivision`, `rows = surface.rows * subdivision`.
  - `data` là `Uint8Array(cols * rows)` chỉ mang hai giá trị nhị phân `0` (thủng) hoặc `255` (còn giấy).
- **Xác thực (`src/shared/assertSnapshot.js`):**
  - Snapshot thiếu `fineMask` (`undefined`, ví dụ `paper-snapshot.v2.json`) vẫn hợp lệ.
  - Khi `fineMask` có mặt, `assertSnapshot` kiểm tra đầy đủ `subdivision` nguyên `1..8`, `cols/rows`, kiểu `Uint8Array` đúng độ dài và toàn bộ phần tử chỉ chứa `0`/`255`. Chỉ gọi xác thực toàn phần ở bước khởi tạo/reset hoặc trong test, không quét toàn bộ mặt nạ mỗi khung hình.
  - Khi lưu/đọc snapshot qua JSON, gọi `hydrateSnapshotFineMask(snapshot)` để chuyển mảng dữ liệu JSON về lại `Uint8Array` trước khi sử dụng hoặc xác thực.
- **Quy tắc thống nhất CPU/GPU:**
  - Ô nguyên (`coverage >= 1 - 1e-6`) luôn giữ kín (`255`); ô `gone` luôn rỗng (`0`).
  - Ô đang rã (`0 < coverage < 1`) nội suy song tuyến `coverage` tại tâm điểm mịn và so với ngưỡng tĩnh theo tọa độ UV và `seed`; việc chuẩn hóa ô vừa rỗng toàn bộ điểm mịn (`onCellDepleted`) được thực hiện **sau lượt nội suy** để kết quả không phụ thuộc hướng duyệt lưới.
  - Đơn điệu chỉ xóa thêm điểm (`255 -> 0`); chỉ `reset()` mới phục hồi.
  - `CombustionModel.ignite()` và `PaperMask.sample()` cùng gọi `isFineMaskPresentAtUV(fineMask, u, v)`: nếu UV rơi vào phần thủng bên trong một ô vẫn còn giấy thì trả `present = false` / `reason = 'hole'` ngay.

### 16.2 Tín hiệu kết thúc mô phỏng (`CombustionModel.hasPendingActivity()`)
- Trả `true` khi mô hình còn nguồn châm ngoài đang hoạt động, còn ô đang phản ứng (`flaming`/`smoldering`), còn nhiệt/khói/ánh than dư (`heating`/`cooling` có `heat >= heatingThreshold` hoặc bất kỳ intensity `> 0`); trả `false` khi toàn bộ tờ giấy chỉ còn `unburned`/`spent`/`gone` đã nguội và hết nguồn châm.

### 16.3 Mặt giấy cong & điểm sinh hợp lệ (phương án C)
- Cảnh chính dùng CurvedPaper và mask 512 × 384 (subdivision 8). Lưới nhiệt vẫn là 64 × 48.
  - `surface.sampleAtUV(u, v)` trả `{ position, normal, present }`.
  - `surface.sampleEmission(cellId, random)` trả điểm sinh hợp lệ trên phần còn giấy của ô (tôn trọng `fineMask`) hoặc `null`.
  - `StepContext` truyền kèm `surface` để `FireEffect`, `SmokeEffect`, `EmberEffect` gọi chung khi sinh hạt.
- Trình tự mỗi bước cố định: `model.step(dt)` → đồng bộ `fineMask` & bề mặt → `createSources(snapshot)` → cập nhật các hệ hạt; trước khi vẽ mới đồng bộ vật liệu, hạt và đèn. Tốc độ sinh vẫn giữ nguyên `maxRatePerM2 * areaM2 * coverage * intensity` (không nhân thêm `front` hay tỉ lệ `fineMask`). Pause đóng băng cả nhiễu theo thời gian.
