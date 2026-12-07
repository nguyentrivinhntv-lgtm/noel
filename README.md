# 🎄 Noel Music — 3D Constellation & Synced Lyrics

Ứng dụng nghe nhạc Giáng Sinh với hiệu ứng chòm sao **Three.js 3D + UnrealBloomPass** (hình **Tuần lộc 3D** và **Cây thông Noel với ngôi sao phát sáng theo nhịp bass**) ở bên trái, kết hợp **lời bài hát `.lrc` đồng bộ** ở bên phải và tuyết rơi nền.

## Tính năng chính

- **Three.js 3D Constellation (`ParticleStage.tsx`)**:
  - Lấy mẫu điểm từ đường viền SVG (`/shapes/reindeer.svg`) tạo tuần lộc 3D và sinh cây thông Noel 3D xoắn ốc kèm ngôi sao phát sáng trên đỉnh.
  - Đường nối constellation 3D động giữa các hạt gần nhau.
  - Hậu kỳ **UnrealBloomPass** cho ánh sáng lung linh, nhấp nháy theo biên độ bass/mid/treble từ Web Audio API (`AnalyserNode`).
  - Hỗ trợ xoay 3D bằng chuột/cảm ứng (`OrbitControls`) và tự động chuyển đổi mượt mà giữa Tuần lộc ↔ Cây thông.
- **Lời bài hát đồng bộ (`.lrc`)**:
  - Tự động cuộn dòng đang hát vào giữa màn hình, click vào bất kỳ dòng nào để tua nhanh.
- **Trình phát nhạc & Tải tệp cá nhân**:
  - Đi kèm sẵn 3 bản nhạc Giáng Sinh demo (`.wav` + `.lrc`) chạy ngay lập tức.
  - Có thể chọn thêm tệp `.mp3`/`.wav` + `.lrc` trực tiếp từ máy trong **Danh sách**.

## Chạy cục bộ

```bash
npm install
npm run dev
```

Build production:

```bash
npm run build
```
