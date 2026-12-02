# Membuat mod .hm

.hm = arsip ZIP biasa. Folder sumber (contoh: `railguns/`):

    mf.json      manifest (id, name, version, entry, depends, ...)
    src/         kode (wajib; titik masuk bawaan src/main.js)
    assets/      aset (wajib; tersalur ke jalur aset game, daftar index.json digabung)
    class/ library/   opsional; folder lain bebas dibuat mod
    icon.png     (atau icon.webp / icon.jpg)

Kemas: `python3 tools/pack_hm.py mods-src/railguns mods/railguns.hm`
Taruh hasilnya di `minecraft_html/mods/` (atau import lewat layar Mods > Add Mod).

Impor di kode mod:
- `./x.js`                    berkas lain di mod yang sama (wajib berekstensi, tanpa impor melingkar)
- `@game/features/a.js`       modul game (src/features/a.js), instance yang sama dengan game
- `@mod/<id>/library/l.js`    berkas mod lain (isi `depends`)

Mod: `export default { onLoad(cargo), onUnload?() }`. Tambahan cargo: `cargo.assets`, `cargo.data`,
`cargo.import(path)`, `cargo.defineKind`, `cargo.provide/use`, `cargo.deathMessage`.
Mod yang punya berkas di assets/ berlaku penuh setelah game dimulai ulang.

## File Manager (jendela mengambang)
Bila perangkat tidak bisa membuka folder game asli (browser / Android tanpa akses penyimpanan), file ada di folder virtual
`minecraft_html/` dan dikelola lewat File Manager bergaya Windows: layar Mods > Mods Folder, perintah `/mods files`,
atau tombol "Open File Manager" di layar perizinan. Bisa: jelajah, folder/berkas baru, ganti nama (F2), salin/potong/tempel,
hapus (Del), edit teks (JSON dll, Ctrl+S), impor/ekspor berkas, isi .hm, dan Clear cache (`.cache/`).
Status mod (nonaktif / salinan awal) ada di `mods/mods-state.json`.

# Membuat blok (folder `src/render`)

Blok = JSON saja, tanpa kode. Mod cukup membawa `assets/blockstate/<id>.json`, `assets/models/block/<id>.json`, tekstur,
dan `assets/blockstate/index.json` (daftar digabung). Semua aturan render ada di `assets/render/index.json`, bukan di kode.

## Jenis render — `properties.render` di blockstate

| render  | bentuk | perilaku |
|---------|--------|----------|
| `solid` | kubus  | bawaan. Ambient occlusion (bayangan sudut), menutup sisi tetangga |
| `glass` | kubus  | tanpa AO, tetangga tetap terlihat, sisi di antara dua kaca yang sama tidak digambar. Piksel transparan tekstur = bolong |
| `model` (alias `sod`) | model Blockbench | bentuk 3D seperti chest: model `elements` dari Blockbench, menghadap pemain saat dipasang, tabrakan + outline mengikuti bentuk |

Jenis baru = tambah entri di `types` pada `assets/render/index.json` (`shape`, `ao`, `opaque`, `cull_same`, `keep_lod`, `facing`, `aliases`).
`properties.opaque` dan `properties.ambient_occlusion` pada blockstate menimpa jenisnya per blok.

Contoh: `glass` (kubus) dan `dirt_slab` (model) ada di `assets/blockstate/`.

## Transform tampilan — `item_display_transforms` di model blok

Format sama dengan Blockbench (Display): `thirdperson_righthand`, `thirdperson_lefthand`, `firstperson_righthand`,
`firstperson_lefthand`, `ground`, `gui`, `embedded`, `fixed`; tiap slot `rotation`, `translation` (px model), `scale`,
`rotation_pivot`, `scale_pivot`, `fit_to_frame`. Kunci `display` gaya Java juga dibaca.
Slot yang tidak ditulis memakai bawaan `display` di `assets/render/index.json`; slot yang ditulis dipakai apa adanya.

- `gui` -> ikon hotbar / inventory / tab
- `ground` -> item jatuh di tanah (relatif terhadap bawaan, jadi tanpa slot ini tampilannya tetap seperti sebelumnya)
- `firstperson_*` / `thirdperson_*` -> blok di tangan
- `embedded`, `fixed` -> dibaca dan disimpan untuk fitur berikutnya (item frame dll.)

## Ikon slot

- Ukuran ikon TIDAK dibatasi: model yang lebih besar dari slot (dari Blockbench) digambar keluar dari slot ke segala sisi.
  Pasang `"fit_to_frame": true` pada slot `gui` bila ikon harus tetap di dalam bingkai slot.
- Slot bisa 3D atau 2D. `properties.icon_mode`: `"3d"` (bawaan, lewat slot `gui`) atau `"2d"` (sprite datar tajam dari
  `properties.icon_texture`, mis. `"item/ruby"`, atau `textures.icon` pada model). Ukuran sprite bebas; skala/geser 2D lewat
  slot `gui2d` di `item_display_transforms` (skala 1 = pas satu slot, lebih besar = keluar slot).
- Bawaan mode global: `icon.mode` di `assets/render/index.json`.
- Blok mode `2d` juga tampil sebagai sprite datar (diekstrusi 1 px) di tangan dan di tanah, bukan kubus. Transform bawaannya
  `display_2d` di `assets/render/index.json`; model blok boleh menimpanya lewat `item_display_transforms`.
- `icon.lift` (px model, bawaan 1): ikon model 3D (chest, slab) dinaikkan sedikit di slot. Ubah angkanya bila perlu; 0 = mati.

## Mob (entity)

- `src/features/mobs/`: MobStore (tick 50 ms, despawn, bidikan, spawn egg), AI (idle / walk acak / stay + lihat pemain / menoleh acak), fisika, renderer dari `.geo.json`.
- Jenis baru: buat `chicken/chicken-type.js` serupa (ukuran, kecepatan, model.groups, `pose()`), lalu `MobTypes.register` dan impor di `mobs/index.js`.
- Spawn egg = blockstate `item_only` + `properties.spawn_egg: "<id mob>"`; di mob dewasa sejenis memunculkan anaknya. Command: `/summon <mob> [baby]`.
- Despawn: `type.despawn` (ayam false, sesuai wiki); aturan umum di `MobConfig.despawn`.

## Item murni dan item beranimasi

- Item (bukan blok) = blockstate dengan `properties.item_only: true` + `icon_mode: "2d"` + `icon_texture` (folder `assets/textures/item/`).
  Tidak bisa dipasang; muncul di tab Search Items. Contoh: `assets/blockstate/compass.json`.
- `properties.animation = { kind, frames, offset }`: tekstur = atlas tegak (N frame persegi bertumpuk). `kind: "compass"` = jarum
  menunjuk titik spawn (`DeathConfig.spawn`); `offset` = frame saat jarum lurus ke depan. Kind baru: `ItemAnim.register` di `src/features/items/`.
- Item yang dipakai sebagai ikon tab kreatif (`icon: { item: "compass" }`) ikut beranimasi.

## Catatan

- Kaca = cutout (piksel hampir transparan dibuang). Kaca setengah tembus (blending alfa) belum ada.
- Rotasi Z slot `gui` belum dipakai pada ikon (rotasi X dan Y sudah). Pivot dipakai pada tangan dan item jatuh, belum pada ikon.
- Tes logika: `node tools/ui-test/render.test.mjs`.
