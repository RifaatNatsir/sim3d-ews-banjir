# EWS Banjir — Simulasi 3D Standalone

Simulasi 3D interaktif berbasis **Three.js `r170` (CDN jsDelivr, tanpa bundler)** yang memvisualisasikan prototipe perangkat keras **Early Warning System (EWS) Banjir** dalam gaya studio terang.

## Komponen 3D yang Disimulasikan
- **Diorama Sungai & Pelataran Beton**: potongan tanah melintang, tebing berumput, permukaan air dinamis, serta mistar skala jarak `cm` dan garis ambang (`20 cm BLIND`, `30 cm AWAS`, `50 cm SIAGA`).
- **Tiang 1 — Node Sensor Sungai**: tiang + lengan horizontal + kawat penahan diagonal + box beratap miring berisi **ESP32-CAM**, **2× baterai 18650**, dan **PCB driver biru JSN-SR04T**.
- **Sensor Ultrasonik JSN-SR04T**: probe hitam kedap air dengan klip pegas krom, kabel hitam menuju PCB biru, serta visualisasi gelombang ping (cyan) dan pantulan echo (ungu).
- **Float Switch Vertikal**: pelampung silinder putih dengan C-clip bawah, 2 mur heksagonal putih mengapit O-ring merah, dan kabel kuning ganda menuju box sensor.
- **Komunikasi ESP-NOW**: gelombang oranye dan pulsa paket data di celah lebar antara Tiang Sensor dan Tiang Control System.
- **Tiang 2 — Control System & Aktuator**: box berisi **ESP32 DevKit**, **Sirine Dual-Horn** (+ gelombang akustik), **Lampu Strobo** (ramah disabilitas), serta **Stopkontak & Adaptor Listrik**.
- **Sistem Anti-Vandalisme**:
  - **Sensor PIR HC-SR501** *panel-mount* pada panel bawah tetap Box Tiang 1 (PCB hijau, 2 trimpot oranye & header kuning aman **di dalam box**; hanya ring gasket karet & kubah lensa Fresnel putih berfaset yang menyembul keluar).
  - **Tamper Switch NC** (*Normally-Closed*) di bingkai dalam pintu **Box 1 & Box 2** dengan tuas logam yang tertekan saat pintu tertutup dan memantul keluar saat dibuka.
  - **Buzzer Lokal** aman di dalam ruang bawah Box 1 dengan lubang suara (*flush port*) menghadap ke bawah (gelombang kuning + suara beep terpisah dari sirine banjir), **ESP32-CAM dengan jendela kaca di sisi kiri Box 1** (otomatis/manual memotret tampilan sungai `320×240` QVGA langsung dari sudut lensa), dan pulsa darurat **ESP-NOW** (`ALERT_VANDAL` / `ALERT_TAMPER`).
  - **Mode Perawatan vs Armed**: default mulai dalam *Mode Perawatan* (box terbuka tanpa alarm tamper); saat *Armed*, membuka box langsung memicu `TAMPER_DARURAT` **tanpa menyalakan sirine banjir umum**.

## Kesesuaian Logika dengan Proyek EWS
Logika di `js/physics.js` mencerminkan aturan pada `backend/services/floodState.js`, `firmware/sensor_node/sensor_node.ino`, dan `firmware/libraries/EwsProtocol/src/EwsProtocol.h`:
- `NORMAL`: jarak `> 50 cm` dan Float Switch **KERING**.
- `SIAGA`: jarak `31–50 cm` dan Float Switch **KERING**.
- `PENGAWASAN → ANOMALI`: jarak `<= 30 cm` tetapi Float Switch **KERING** (misalnya sampah lewat); setelah 12 detik berubah menjadi `ANOMALI` **tanpa menyalakan sirine**.
- `AWAS` (terverifikasi): jarak `<= 30 cm` **dan** Float Switch **BASAH** → **Sirine & Strobo ON**.
- `BLIND ZONE`: jarak `<= 20 cm` di-clamp di `20 cm`.
- `STALE`: komunikasi ESP-NOW terputus `> 30 detik`.
- **Histeresis pemulihan**: alarm tetap ON saat turun ke `SIAGA` dan hanya kembali OFF saat `NORMAL` (`> 50 cm` & float kering).

## Menjalankan Secara Lokal

> Karena memakai ES module (`importmap`), jalankan melalui server HTTP lokal (bukan membuka `index.html` langsung via `file://`).

```bash
# Menggunakan Python 3
python3 -m http.server 8080 -d sim

# Atau Node.js
npx serve sim
```

Buka `http://localhost:8080` di browser.

## Deploy ke GitHub Pages
Seluruh folder `sim/` bersifat statis dan siap di-deploy langsung (misalnya lewat GitHub Pages dengan *root* diarahkan ke folder `sim` atau salin isi `sim/` ke branch `gh-pages`). Three.js dimuat dari CDN jsDelivr, sementara font proyek (`Plus Jakarta Sans` & `JetBrains Mono`) sudah dibundel lokal di `sim/fonts/`.

## Pengujian Otomatis
Unit test logika `sim/js/physics.js` berada di `backend/test/sim3dPhysics.test.js`:

```bash
cd backend && node --test test/sim3dPhysics.test.js
```
