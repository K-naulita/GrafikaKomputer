# Grafika Komputer: WebGL

Dua tugas mata kuliah Grafika Komputer E yang dibuat dengan **WebGL dan JavaScript murni**, tanpa library 3D. Departemen Teknik Informatika, Institut Teknologi Sepuluh Nopember.

| NRP | Nama |
|:---:|:---|
| 5025241021 | Kartika Nana Naulita |
| 5025241048 | Via Hana Nurma Putri |

| Folder | Isi |
|---|---|
| [`Sea-Escape/`](Sea-Escape) | Tugas 1: duplikasi gambar dunia bawah laut dalam 2D dengan objek bergerak |
| [`ITS-View/`](ITS-View) | Tugas 2: scene 3D area Bundaran ITS dan gerbang masuk |

## Tugas 1: Sea Escape

Gambar referensi bertema bawah laut digambar ulang seluruhnya lewat kode, lalu diberi animasi.

| Referensi | Hasil WebGL |
|:---:|:---:|
| <img src="Sea-Escape/referensi.jpg" width="320" alt="Gambar referensi"> | <img src="screenshots/sea-escape.png" width="320" alt="Hasil WebGL"> |

**Yang dikerjakan**
- Primitif grafis buatan sendiri: bentuk organik (*blob*), garis meruncing, pohon karang rekursif, dan bunga.
- Transformasi 2D dengan matriks affine (translasi, rotasi, skala).
- Ikan badut dari kurva Catmull-Rom yang ditriangulasi dengan *ear clipping*.
- Urutan lapisan dengan *painter's algorithm* dan pemotongan bentuk dengan *stencil buffer*.

**Animasi:** ikan berenang, sirip bergerak, mata berkedip, gelembung naik, karang dan rumput laut bergoyang, anemon berdenyut, dan bintang laut.

Video: [Video Animasi.mp4](Sea-Escape/Video%20Animasi.mp4)

## Tugas 2: ITS View

Scene 3D Bundaran ITS beserta Rektorat, kolam, menara, dan bangunan di sekitarnya.

![Tampak depan Bundaran ITS](screenshots/its-depan.png)

| Tampak atas | Rektorat dan kolam |
|:---:|:---:|
| ![Tampak atas](screenshots/its-atas.png) | ![Rektorat dan kolam](screenshots/its-rektorat.png) |

**Fitur**
- Pencahayaan Phong, *shadow map*, lampu jalan, dan siklus siang malam.
- Tekstur prosedural yang dibuat lewat kode.
- *Scene graph* berhierarki (roda mengikuti mobil, mobil mengikuti jalur) yang bisa dilihat sebagai tree di halaman.
- Animasi kendaraan, bendera berkibar, dan pohon bergoyang.
- Pembanding dengan foto dan rekaman drone objek asli.

**Kontrol**

| Aksi | Cara |
|---|---|
| Memutar kamera | Drag pada canvas |
| Menggeser | Klik kanan atau Shift sambil drag, atau tombol panah |
| Zoom | Scroll |
| Maju dan mundur | PgUp dan PgDn |
| Pindah sudut pandang | Tombol Tampak depan, Tampak atas, Tulisan di tanah, Rektorat & kolam, Menara & kampus, Cakrawala kota |
| Mode kamera lain | Tur otomatis, Ikut mobil, Bebas |
| Waktu dan efek | Slider Jam, Siklus siang dan malam, Bayangan, Animasi |

Tombol panah, PgUp, dan PgDn aktif saat kursor berada di atas canvas.

Video: [Output.mp4](ITS-View/Output.mp4)

**Pembagian tugas**

| Bagian | Penanggung jawab |
|---|---|
| Bundaran, jalan, dan gerbang masuk | Kartika |
| Jembatan penyeberangan | Kartika |
| Pohon, semak, dan langit | Via |
| Kawasan kampus (Rektorat, kolam, menara, gedung) | Via |
| Kendaraan dan animasi | Via |
| Kamera, pencahayaan, tekstur | Kartika dan Via |
| Halaman utama dan laporan | Kartika dan Via |

## Cara menjalankan

```bash
git clone https://github.com/K-naulita/GrafikaKomputer.git
cd GrafikaKomputer
```

Buka `Sea-Escape/index.html` atau `ITS-View/index.html` di browser yang mendukung WebGL. Tidak perlu instalasi apa pun.
