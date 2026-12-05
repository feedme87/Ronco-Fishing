# Ronco Fishing

Aplikasi ramalan pasang surut, perkiraan aktivitas ikan, dan fase bulan untuk **satu titik tetap** di pesisir Mamuju, Sulawesi Barat.

- Titik: `-2.680302, 118.873480`
- Zona waktu tampilan: `Asia/Makassar` (WITA, UTC+8). Semua waktu dari API dikonversi ke WITA; waktu perangkat tidak dipakai.
- Nama APK: **Ronco Fishing** (`com.ronco.fishing`)

## Isi aplikasi

1. **Pasang Surut** — kondisi air saat ini, pasang/surut berikutnya, grafik 24 jam, dan jadwal 7 hari yang menampilkan **semua** ekstrem (biasanya 2 pasang + 2 surut per hari).
2. **Aktivitas Ikan** — skor jam saat ini, blok 3 jam terbaik, dan skor per jam 05.00–20.00 WITA berikut alasannya. Ini perkiraan berbasis pola air dan bulan, bukan jaminan tangkapan.
3. **Fase Bulan** — fase hari ini, persentase iluminasi, umur bulan, dan rangkuman 7 hari.

## Menjalankan di browser

```bash
npm install
npm run serve
```

Buka `http://localhost:3000`. Aplikasi juga bisa dipasang ke layar utama HP sebagai PWA (service worker menyimpan shell aplikasi, bukan respons API).

## Menjalankan tes

```bash
npm test
```

## Sumber data dan atribusi

- **Open-Meteo Marine** (`sea_level_height_msl` pada koordinat persis) — sumber utama. CC BY 4.0.
- **Open Waters / Slackwater / TICON-4** — cadangan bila Open-Meteo gagal. UI akan menampilkan nama stasiun dan jaraknya bila sumber ini dipakai. CC BY 4.0.
- Perhitungan fase/posisi bulan: implementasi lokal bergaya SunCalc (MIT).

Catatan akurasi: stasiun pasang surut terdekat dari titik berada sekitar 275 km, itulah sebabnya prediksi memakai model tepat di koordinat sebagai sumber utama. Semua angka tetap berlabel perkiraan.

## Membangun APK

Mesin tempat kode ini dibuat **tidak memiliki Android SDK / Android Studio**, sehingga APK belum pernah dibangun di sini. Pada mesin yang sudah memasang Android Studio:

```bash
npm install
npx cap sync
cd android
```

Lalu buka folder `android/` di Android Studio dan pilih **Build → Generate Signed Bundle / APK**. Proyek Android dihasilkan oleh Capacitor tanpa kode native tambahan. Setelah mengubah file di `www/`, jalankan `npx cap sync` lagi sebelum membangun ulang.
