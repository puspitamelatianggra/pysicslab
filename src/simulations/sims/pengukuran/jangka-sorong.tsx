/* ============================================================
   SIMULASI: Jangka Sorong
   ============================================================
   Susunan file mengikuti gerak-parabola.tsx:
   1. Fungsi fisika murni (tanpa React), supaya mudah diperiksa.
   2. Komponen: state pengatur → gambar → <SimShell>.

   Dua mode:
   - Bebas: siswa menggeser rahang sendiri dan berlatih membaca skalanya.
   - Ukur benda: benda dijepit rahang, siswa menulis hasil bacaannya, lalu diperiksa.

   Hubungan yang harus bisa ditemukan siswa:
   - N skala nonius sama panjang dengan (N − 1) skala utama, jadi satu skala nonius
     lebih pendek 1/N mm dari satu skala utama
   - ketelitian = 1 mm / N: makin banyak skala nonius, makin teliti (berbanding terbalik)
   - hasil = skala utama (garis di kiri angka 0 nonius) + n × ketelitian,
     dengan n = nomor garis nonius yang segaris dengan garis skala utama
   Satuan di simulasi ini: mm. Bukaan disimpan dalam perseratus mm (bilangan bulat)
   supaya tidak ada galat pembulatan saat membandingkan jawaban.
   ============================================================ */

import {
    IconBulb, IconChevronLeft, IconChevronRight, IconChevronsLeft, IconChevronsRight, IconClipboardPlus, IconDice,
} from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { angka, angkaTetap, bulat, Ctx, garis, jepit, kotak, label, uraiAngka, warnaSim } from '../../engine';
import {
    Bacaan, BarisBacaan, BarisRumus, Besaran, JenisTunjuk, mfrac, mi, mn, mo, mtext, Panggung, Percobaan,
    PeriksaBacaan, Pilihan, RumusHidup, Sakelar, SelidikiHubungan, SimShell, Tantangan, Tombol, UmpanBalik,
    useTantangan,
} from '../../ui';

/* ---------- 1. Fisika ---------- */

export type JumlahNonius = 10 | 20 | 50;

const PANJANG_SKALA_UTAMA = 150; // mm
const BUKAAN_MAKS = 100; // mm, supaya skala nonius 50 bagian (49 mm) masih di atas skala utama

/** Ketelitian jangka sorong (mm). */
export function ketelitian(N: JumlahNonius): number {
    return 1 / N;
}

/** Panjang satu skala nonius (mm): N skala nonius sama panjang dengan N − 1 skala utama. */
export function panjangSkalaNonius(N: JumlahNonius): number {
    return (N - 1) / N;
}

/** Langkah terkecil bukaan dalam perseratus mm: 10, 5, atau 2. */
export function langkahSeratus(N: JumlahNonius): number {
    return 100 / N;
}

/**
 * Bacaan jangka sorong dari bukaan b (perseratus mm, kelipatan langkahSeratus).
 * utama = garis skala utama di kiri angka 0 nonius (mm),
 * n = garis nonius yang segaris dengan salah satu garis skala utama.
 * Contoh: b = 2335, N = 20 → utama 23, n = 7, hasil 23 + 7 × 0,05 = 23,35 mm.
 */
export function bacaJangkaSorong(b: number, N: JumlahNonius): { utama: number; n: number; hasil: number } {
    const utama = Math.floor(b / 100);
    const n = Math.round((b - utama * 100) / langkahSeratus(N));
    return { utama, n, hasil: b / 100 };
}

/** Posisi garis nonius ke-i pada skala utama (mm). Garis ke-n jatuh tepat di bilangan bulat. */
export function posisiGarisNonius(b: number, N: JumlahNonius, i: number): number {
    return b / 100 + i * panjangSkalaNonius(N);
}

/* ---------- Benda yang bisa diukur ---------- */

type BendaId = 'kelereng' | 'baut' | 'penghapus' | 'koin' | 'tutup';

const BENDA: Record<BendaId, { nama: string; yangDiukur: string; min: number; maks: number; bentuk: 'bulat' | 'kotak' }> = {
    kelereng: { nama: 'Kelereng', yangDiukur: 'diameter kelereng', min: 14, maks: 17, bentuk: 'bulat' },
    baut: { nama: 'Baut', yangDiukur: 'diameter batang baut', min: 7.5, maks: 12, bentuk: 'kotak' },
    penghapus: { nama: 'Penghapus', yangDiukur: 'tebal penghapus', min: 10, maks: 13.5, bentuk: 'kotak' },
    koin: { nama: 'Koin', yangDiukur: 'diameter koin', min: 23, maks: 27.5, bentuk: 'bulat' },
    tutup: { nama: 'Tutup botol', yangDiukur: 'diameter tutup botol', min: 28, maks: 32, bentuk: 'bulat' },
};
const DAFTAR_BENDA = Object.keys(BENDA) as BendaId[];

/** Ukuran acak (perseratus mm) yang tepat jatuh di salah satu langkah nonius. */
function acakUkuran(id: BendaId, N: JumlahNonius): number {
    const l = langkahSeratus(N);
    const a = Math.ceil((BENDA[id].min * 100) / l);
    const z = Math.floor((BENDA[id].maks * 100) / l);
    return (a + Math.floor(Math.random() * (z - a + 1))) * l;
}

function acakSemua(N: JumlahNonius): Record<BendaId, number> {
    return Object.fromEntries(DAFTAR_BENDA.map((id) => [id, acakUkuran(id, N)])) as Record<BendaId, number>;
}

/* ---------- 2. Komponen ---------- */

type Mode = 'bebas' | 'ukur';

const BEBAS: Besaran[] = [
    { id: 'N', label: 'jumlah skala nonius', simbol: 'N', satuan: 'bagian', desimal: 0 },
];

const TERIKAT: Besaran[] = [
    { id: 'nst', label: 'ketelitian', simbol: 'Δx', satuan: 'mm', desimal: 2 },
    { id: 'panjang', label: 'panjang satu skala nonius', simbol: 'ℓ', satuan: 'mm', desimal: 2 },
];

const TANTANGAN = [
    { id: 'buka237', teks: 'Mode bebas, nonius 10 bagian: geser rahang sampai bacaannya tepat 23,7 mm.' },
    { id: 'tiga', teks: 'Mode ukur benda: ukur tiga benda berbeda dengan benar tanpa membuka "Lihat cara membaca".' },
    { id: 'nonius20', teks: 'Ganti ke nonius 20 bagian (ketelitian 0,05 mm), lalu ukur satu benda dengan benar.' },
    { id: 'ketelitian', teks: 'Mode bebas: catat bacaan dengan nonius 10, 20, dan 50 bagian. Bagaimana ketelitian berubah saat jumlah skala nonius makin banyak?' },
];

/** Tata letak panggung dalam piksel, dipakai saat menggambar dan saat rahang diseret. */
interface Tata {
    hAtas: number;  // batas bawah gambar utuh
    ppmA: number;   // piksel per mm di gambar utuh
    ppmZ: number;   // piksel per mm di perbesaran
}

export default function JangkaSorong() {
    const [mode, setMode] = useState<Mode>('bebas');
    const [N, setN] = useState<JumlahNonius>(10);
    const [bukaan, setBukaan] = useState(1240); // perseratus mm
    const [benda, setBenda] = useState<BendaId>('kelereng');
    const [ukuran, setUkuran] = useState<Record<BendaId, number>>(() => acakSemua(10));
    const [tampilBacaan, setTampilBacaan] = useState(false);
    const [bantuan, setBantuan] = useState(false); // mode ukur: "Lihat cara membaca" sudah dibuka untuk benda ini
    const [jawaban, setJawaban] = useState('');
    const [umpan, setUmpan] = useState<UmpanBalik | null>(null);
    const [benar, setBenar] = useState<ReadonlySet<BendaId>>(new Set());

    const [percobaan, setPercobaan] = useState<Percobaan[]>([]);
    const [selesai, tandai] = useTantangan();

    const tataRef = useRef<Tata | null>(null);
    const seretRef = useRef<{ aktif: boolean; xAwal: number; bAwal: number; ppm: number }>({ aktif: false, xAwal: 0, bAwal: 0, ppm: 1 });

    const l = langkahSeratus(N);
    const ukuranKini = ukuran[benda];
    const bMin = mode === 'ukur' ? ukuranKini : 0;
    const menjepit = mode === 'ukur' && bukaan === ukuranKini;
    const baca = bacaJangkaSorong(bukaan, N);
    const tunjukkanCara = mode === 'bebas' ? tampilBacaan : bantuan || umpan?.jenis === 'benar';

    const ubahBukaan = (b: number) => {
        const q = Math.round(b / l) * l;
        setBukaan(jepit(q, bMin, BUKAAN_MAKS * 100));
    };

    const mulaiBenda = (u: number) => {
        setBukaan(Math.min(u + 600, BUKAAN_MAKS * 100));
        setJawaban('');
        setUmpan(null);
        setBantuan(false);
    };

    const gantiMode = (m: Mode) => {
        setMode(m);
        if (m === 'ukur') mulaiBenda(ukuranKini);
        else setUmpan(null);
    };

    const gantiN = (nBaru: JumlahNonius) => {
        setN(nBaru);
        const u = acakSemua(nBaru);
        setUkuran(u);
        if (mode === 'ukur') mulaiBenda(u[benda]);
        else {
            const lb = langkahSeratus(nBaru);
            setBukaan((b) => Math.round(b / lb) * lb);
        }
    };

    const gantiBenda = (id: BendaId) => {
        setBenda(id);
        mulaiBenda(ukuran[id]);
    };

    const acakLagi = () => {
        const u = { ...ukuran, [benda]: acakUkuran(benda, N) };
        setUkuran(u);
        mulaiBenda(u[benda]);
    };

    const periksa = () => {
        const x = uraiAngka(jawaban);
        if (x === null) {
            setUmpan({ jenis: 'info', teks: 'Tulis hasil bacaanmu dalam angka dulu, misalnya 15,4.' });
            return;
        }
        if (!menjepit) {
            setUmpan({ jenis: 'salah', teks: 'Rahang belum menjepit benda. Geser rahang ke kiri sampai menyentuh benda, baru dibaca.' });
            return;
        }
        const tepat = Math.abs(x * 100 - ukuranKini) < l / 2;
        if (tepat) {
            setUmpan({
                jenis: 'benar',
                teks: bantuan
                    ? `Tepat, ${BENDA[benda].yangDiukur} ${angka(ukuranKini / 100, 2)} mm. Coba benda lain tanpa melihat cara membaca.`
                    : `Tepat! ${awalKapital(BENDA[benda].yangDiukur)} ${angka(ukuranKini / 100, 2)} mm.`,
            });
            if (!bantuan) setBenar((s) => new Set(s).add(benda));
            if (!bantuan && N === 20) tandai('nonius20');
            return;
        }
        if (Math.abs(x * 1000 - ukuranKini) < l / 2) {
            setUmpan({ jenis: 'salah', teks: 'Angkamu sudah cocok kalau satuannya cm. Tulis hasilnya dalam mm.' });
        } else if (Math.floor(x + 1e-9) !== Math.floor(ukuranKini / 100)) {
            setUmpan({ jenis: 'salah', teks: 'Belum tepat. Periksa skala utama dulu: ambil garis skala utama yang tepat di kiri angka 0 nonius.' });
        } else {
            setUmpan({ jenis: 'salah', teks: `Skala utamanya sudah benar. Sekarang cari garis nonius yang paling segaris dengan garis skala utama, lalu kalikan nomornya dengan ${angka(1 / N, 2)} mm.` });
        }
    };

    const catat = () => {
        setPercobaan((p) => [...p, { nilai: { N, nst: ketelitian(N), panjang: panjangSkalaNonius(N) } }]);
    };

    // Periksa tantangan
    useEffect(() => {
        if (mode === 'bebas' && N === 10 && bukaan === 2370) tandai('buka237');
        if (benar.size >= 3) tandai('tiga');
        if (new Set(percobaan.map((p) => p.nilai.N)).size >= 3) tandai('ketelitian');
    });

    /* ----- Seret rahang ----- */

    const tunjuk = (jenis: JenisTunjuk, px: number, py: number) => {
        const t = tataRef.current;
        if (!t) return;
        if (jenis === 'lepas') {
            seretRef.current.aktif = false;
            return;
        }
        if (jenis === 'turun') {
            // Di gambar utuh rahang bergerak kasar; di perbesaran bergerak halus
            seretRef.current = { aktif: true, xAwal: px, bAwal: bukaan, ppm: py < t.hAtas ? t.ppmA : t.ppmZ };
            return;
        }
        const s = seretRef.current;
        if (s.aktif) ubahBukaan(s.bAwal + ((px - s.xAwal) / s.ppm) * 100);
    };

    /* ----- Gambar panggung ----- */

    const gambarBenda = (ctx: Ctx, xKiri: number, yTengah: number, ppm: number, tinggiMaks: number) => {
        const c = warnaSim();
        const d = (ukuranKini / 100) * ppm;
        const isi = { kelereng: c.lime, baut: c.kisi, penghapus: c.oranyeLembut, koin: c.lime, tutup: c.oranye }[benda];
        if (BENDA[benda].bentuk === 'bulat') {
            bulat(ctx, xKiri + d / 2, yTengah, d / 2, { isi, tebal: 2 });
            if (benda === 'koin') bulat(ctx, xKiri + d / 2, yTengah, d * 0.36, { isi: 'none', tebal: 1.5 });
        } else {
            const tinggi = Math.min(tinggiMaks, benda === 'baut' ? d * 3 : d * 2.2);
            kotak(ctx, xKiri, yTengah - tinggi / 2, d, tinggi, { isi, tebal: 2 });
            if (benda === 'baut') {
                for (let y = yTengah - tinggi / 2 + 5; y < yTengah + tinggi / 2; y += 5) garis(ctx, xKiri, y, xKiri + d, y - 2, { tebal: 1 });
            }
        }
    };

    const gambar = (ctx: Ctx, w: number, h: number) => {
        const c = warnaSim();
        const b = bukaan / 100;

        /* Gambar utuh, digambar dengan ukuran jangka sorong 150 mm yang sebenarnya.
           Koordinat dunia dalam mm: x = 0 di angka 0 skala utama (muka dalam rahang tetap),
           y = 0 di sisi atas batang, y bertambah ke bawah. Skala mendatar = skala tegak. */
        const DUNIA_KIRI = -22;
        const DUNIA_LEBAR = 197; // dari ujung kiri kepala sampai sedikit lewat ujung batang
        const DUNIA_ATAS = -19;  // ujung rahang dalam
        const DUNIA_TINGGI = 81; // sampai ujung rahang luar
        const ppmA = Math.min((w - 16) / DUNIA_LEBAR, (h - 190) / DUNIA_TINGGI);
        const hAtas = Math.round(DUNIA_TINGGI * ppmA + 14);
        const X = (mm: number) => 8 + (mm - DUNIA_KIRI) * ppmA;
        const Y = (mm: number) => 8 + (mm - DUNIA_ATAS) * ppmA;
        const P = (x: number, y: number): [number, number] => [X(x), Y(y)];

        const TEBAL_BATANG = 16;
        const UJUNG_BATANG = 160;
        const Y_SKALA = 10;       // garis batas skala utama dan skala nonius
        const UJUNG_RAHANG = 58;  // ujung rahang luar
        const PANJANG_BADAN = Math.max(48, N + 9); // badan nonius cukup panjang untuk N skala

        // Batang utama
        kotak(ctx, X(-20), Y(0), (UJUNG_BATANG + 20) * ppmA, TEBAL_BATANG * ppmA, { isi: c.kisi, tebal: 2 });
        // Batang pengukur kedalaman keluar dari ujung batang sejauh bukaan
        if (b > 0.3) kotak(ctx, X(UJUNG_BATANG), Y(7), b * ppmA, 2 * ppmA, { isi: c.kisi, tebal: 1.5 });

        // Skala utama: garis tiap 1 mm turun dari tepi atas ke garis batas, angka tiap 1 cm
        const tiapMm = ppmA >= 2.2;
        const ukAngkaA = jepit(3.4 * ppmA, 8, 13);
        const angkaTiap = 10 * ppmA >= 16 ? 10 : 20;
        for (let mm = 0; mm <= PANJANG_SKALA_UTAMA; mm += tiapMm ? 1 : 5) {
            const panjang = mm % 10 === 0 ? 4 : mm % 5 === 0 ? 3 : 2;
            garis(ctx, X(mm), Y(Y_SKALA), X(mm), Y(Y_SKALA - panjang), { tebal: mm % 10 === 0 ? 1.4 : 1 });
            if (mm % angkaTiap === 0) label(ctx, String(mm / 10), X(mm), Y(Y_SKALA - 4.4), { rata: 'center', dasar: 'bottom', ukuran: ukAngkaA, tebal: 600 });
        }
        garis(ctx, X(-20), Y(Y_SKALA), X(UJUNG_BATANG), Y(Y_SKALA), { tebal: 1 });
        label(ctx, 'cm', X(-17), Y(Y_SKALA - 4.4), { dasar: 'bottom', ukuran: Math.max(8, ukAngkaA - 2), tebal: 600, warna: c.redup });

        // Rahang tetap: rahang luar ke bawah (muka ukurnya lurus di x = 0), rahang dalam ke atas
        poligon(ctx, [P(-20, TEBAL_BATANG), P(0, TEBAL_BATANG), P(0, UJUNG_RAHANG - 2), P(-1.5, UJUNG_RAHANG + 1), P(-6, UJUNG_RAHANG), P(-20, 30)], c.kisi);
        poligon(ctx, [P(-9, 0), P(-1, -17), P(0, -17), P(0, 0)], c.kisi);

        // Benda di antara rahang luar
        if (mode === 'ukur') gambarBenda(ctx, X(0), Y(TEBAL_BATANG + 21), ppmA, 34 * ppmA);

        // Rahang geser (bentuknya cermin rahang tetap)
        const ORANYE = c.oranyeLembut;
        poligon(ctx, [P(b, TEBAL_BATANG), P(b + 20, TEBAL_BATANG), P(b + 20, 30), P(b + 6, UJUNG_RAHANG), P(b + 1.5, UJUNG_RAHANG + 1), P(b, UJUNG_RAHANG - 2)], ORANYE);
        poligon(ctx, [P(b, 0), P(b, -17), P(b + 1, -17), P(b + 9, 0)], ORANYE);

        // Badan nonius membungkus batang: bibir atas, pelat depan berskala nonius, dan dua sisi.
        // Bagian batang di antara bibir atas dan pelat tetap terlihat seperti jendela.
        kotak(ctx, X(b), Y(-2.5), PANJANG_BADAN * ppmA, 2.5 * ppmA, { isi: ORANYE, tebal: 2 });
        kotak(ctx, X(b + PANJANG_BADAN - 4), Y(-2.5), 4 * ppmA, (TEBAL_BATANG + 8.5) * ppmA, { isi: ORANYE, tebal: 2 });
        kotak(ctx, X(b), Y(Y_SKALA), PANJANG_BADAN * ppmA, (TEBAL_BATANG + 6 - Y_SKALA) * ppmA, { isi: ORANYE, tebal: 2 });
        for (let i = 0; i <= N; i += N === 50 ? 5 : N === 20 ? 2 : 1) {
            const x = X(posisiGarisNonius(bukaan, N, i));
            const berangka = i % (N === 10 ? 5 : N / 2) === 0;
            garis(ctx, x, Y(Y_SKALA), x, Y(Y_SKALA + (berangka ? 3.5 : 2.2)), { tebal: 1 });
        }
        if (ppmA >= 2.5) {
            label(ctx, `${angka(1 / N, 2)} mm`, X(b + PANJANG_BADAN - 6), Y(TEBAL_BATANG + 2.6), { rata: 'right', ukuran: Math.max(8, ukAngkaA - 2), tebal: 600 });
        }
        // Sekrup pengunci di atas dan penahan ibu jari di bawah
        kotak(ctx, X(b + PANJANG_BADAN * 0.55), Y(-7.5), 8 * ppmA, 5 * ppmA, { isi: c.kisi, tebal: 2 });
        for (let k = 1; k < 4; k++) garis(ctx, X(b + PANJANG_BADAN * 0.55 + k * 2), Y(-7.5), X(b + PANJANG_BADAN * 0.55 + k * 2), Y(-2.5), { tebal: 1 });
        ctx.save();
        ctx.beginPath();
        ctx.arc(X(b + PANJANG_BADAN - 16), Y(TEBAL_BATANG + 6), 6 * ppmA, 0, Math.PI);
        ctx.closePath();
        ctx.fillStyle = c.kisi;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = c.gelap;
        ctx.stroke();
        ctx.restore();

        if (mode === 'ukur') {
            // Teks pendek supaya selalu muat di kanan rahang geser, juga di layar HP
            const teks = menjepit ? 'menjepit benda' : 'belum menjepit';
            label(ctx, teks, X(b + 23), Y(UJUNG_RAHANG - 8), { ukuran: 11, tebal: 600, latar: menjepit ? c.lime : undefined, bingkai: menjepit });
        }

        /* Perbesaran skala di sekitar nonius */
        const yZ = hAtas + 6;
        const hZ = h - yZ - 8;
        const kiriZ = 10;
        const lebarZ = w - 20;
        const mKiri = b - 4;
        const rentang = N - 1 + 7;
        const ppmZ = lebarZ / rentang;
        const XZ = (mm: number) => kiriZ + (mm - mKiri) * ppmZ;
        tataRef.current = { hAtas, ppmA, ppmZ };

        kotak(ctx, kiriZ, yZ, lebarZ, hZ, { isi: c.latar, tebal: 2 });
        label(ctx, 'Perbesaran skala', kiriZ + lebarZ - 8, yZ + 11, { rata: 'right', ukuran: 11, tebal: 600, warna: c.redup });

        const atasUtama = yZ + 22;
        const yBatas = atasUtama + (hZ - 22) * 0.42;
        const bawahNonius = yBatas + (hZ - 22) * 0.34;

        ctx.save();
        ctx.beginPath();
        ctx.rect(kiriZ + 1, yZ + 1, lebarZ - 2, hZ - 2);
        ctx.clip();

        // Skala utama: garis tiap 1 mm, angka tiap 1 cm
        ctx.fillStyle = c.kisi;
        ctx.fillRect(kiriZ, atasUtama, lebarZ, yBatas - atasUtama);
        garis(ctx, kiriZ, atasUtama, kiriZ + lebarZ, atasUtama, { tebal: 2 });
        const ukAngka = Math.max(11, Math.min(16, ppmZ * 0.9));
        for (let mm = Math.max(0, Math.ceil(mKiri)); mm <= Math.min(PANJANG_SKALA_UTAMA, mKiri + rentang); mm++) {
            const x = XZ(mm);
            const panjang = mm % 10 === 0 ? (yBatas - atasUtama) * 0.62 : mm % 5 === 0 ? (yBatas - atasUtama) * 0.42 : (yBatas - atasUtama) * 0.28;
            const sorot = tunjukkanCara && (mm === baca.utama || mm === baca.utama + baca.n);
            garis(ctx, x, yBatas, x, yBatas - panjang, { tebal: sorot ? 3 : 1.5 });
            if (mm % 10 === 0) label(ctx, angka(mm / 10, 0), x, yBatas - panjang - 4, { rata: 'center', dasar: 'bottom', ukuran: ukAngka });
        }

        // Skala nonius (ikut bergerak bersama rahang geser)
        const xN0 = XZ(b);
        const xN1 = XZ(posisiGarisNonius(bukaan, N, N));
        ctx.fillStyle = c.oranyeLembut;
        ctx.fillRect(xN0 - 10, yBatas, xN1 - xN0 + 20, bawahNonius - yBatas);
        ctx.strokeStyle = c.gelap;
        ctx.lineWidth = 2;
        ctx.strokeRect(xN0 - 10, yBatas, xN1 - xN0 + 20, bawahNonius - yBatas);
        const tiapAngka = N / 10;
        for (let i = 0; i <= N; i++) {
            const x = XZ(posisiGarisNonius(bukaan, N, i));
            const berangka = i % tiapAngka === 0;
            const panjang = (bawahNonius - yBatas) * (berangka ? 0.5 : 0.3);
            const sorot = tunjukkanCara && i === baca.n;
            garis(ctx, x, yBatas, x, yBatas + panjang, { tebal: sorot ? 3 : 1.5 });
            if (berangka) label(ctx, angka(i / tiapAngka, 0), x, yBatas + panjang + 3, { rata: 'center', dasar: 'top', ukuran: Math.max(10, ukAngka - 2), tebal: 600 });
        }
        garis(ctx, kiriZ, yBatas, kiriZ + lebarZ, yBatas, { tebal: 2 });

        // Cara membaca: garis skala utama di kiri angka 0 nonius dan garis nonius yang segaris
        if (tunjukkanCara) {
            const xGarisN = XZ(posisiGarisNonius(bukaan, N, baca.n));
            garis(ctx, xGarisN, atasUtama, xGarisN, bawahNonius + 4, { tebal: 1.5, putus: [4, 3] });
            label(ctx, `garis ke-${baca.n} segaris`, xGarisN, bawahNonius + 14, { rata: xGarisN > w - 90 ? 'right' : 'center', ukuran: 12, latar: c.lime });
            label(ctx, `skala utama ${baca.utama} mm`, Math.max(kiriZ + 8, XZ(baca.utama)), yZ + 11, { rata: 'left', ukuran: 12, latar: c.lime });
        }
        ctx.restore();
    };

    /* ----- Rumus dengan angka saat ini ----- */

    const barisRumus: BarisRumus[] = [
        {
            mathml: `${mi('Δx')}${mo('=')}${mfrac(mn('1') + mtext('mm'), mi('N'))}${mo('=')}${mfrac(mn('1'), mn(N))}${mo('=')}${mn(angka(1 / N, 2))}${mtext('mm')}`,
            baca: `ketelitian sama dengan 1 milimeter dibagi ${N}, yaitu ${angka(1 / N, 2)} milimeter`,
        },
        {
            mathml: `${mi('x')}${mo('=')}${mtext('skala utama')}${mo('+')}${mi('n')}${mo('×')}${mi('Δx')}`,
            baca: 'hasil sama dengan skala utama ditambah n kali ketelitian',
        },
        tunjukkanCara
            ? {
                mathml: `${mo('=')}${mn(baca.utama)}${mo('+')}${mn(baca.n)}${mo('×')}${mn(angka(1 / N, 2))}${mo('=')}${mn(angkaTetap(baca.hasil, N === 10 ? 1 : 2))}${mtext('mm')}`,
                baca: `sama dengan ${baca.utama} ditambah ${baca.n} kali ${angka(1 / N, 2)}, yaitu ${angka(baca.hasil, 2)} milimeter`,
            }
            : {
                mathml: `${mo('=')}${mo('?')}`,
                baca: 'hasilnya belum ditampilkan',
            },
    ];

    const catatanRumus = tunjukkanCara
        ? `Satu skala nonius panjangnya ${angka(panjangSkalaNonius(N), 2)} mm, lebih pendek ${angka(1 / N, 2)} mm dari satu skala utama. Karena itu garis nonius ke-n bergeser n × ${angka(1 / N, 2)} mm dan hanya satu garis yang segaris.`
        : mode === 'bebas'
            ? 'Nyalakan "Tampilkan cara membaca" untuk melihat garis mana yang dipakai.'
            : 'Bacaan ditampilkan setelah jawabanmu benar atau setelah kamu membuka "Lihat cara membaca".';

    /* ----- Ringkasan untuk pembaca layar ----- */

    const deskripsi = `Jangka sorong dengan skala nonius ${N} bagian. ${mode === 'ukur' ? `${BENDA[benda].nama} ${menjepit ? 'dijepit rahang' : 'berada di antara rahang, rahang belum menyentuhnya'}. ` : ''}Angka 0 nonius berada di antara garis ${baca.utama} dan ${baca.utama + 1} milimeter skala utama, garis nonius ke-${baca.n} segaris dengan garis skala utama. Seret di panggung ke kiri atau kanan untuk menggeser rahang, atau pakai tombol di bawah panggung.`;

    const nst = angka(1 / N, 2);

    return (
        <SimShell
            panggung={<Panggung gambar={gambar} deskripsi={deskripsi} onTunjuk={tunjuk} rasio={16 / 11} tinggiMin={360} />}
            kendaliPutar={
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Geser rahang">
                        <Tombol onClick={() => ubahBukaan(bukaan - 100)} ariaLabel="Geser rahang ke kiri 1 mm">
                            <IconChevronsLeft size={18} stroke={2.5} aria-hidden="true" />1 mm
                        </Tombol>
                        <Tombol onClick={() => ubahBukaan(bukaan - l)} ariaLabel={`Geser rahang ke kiri ${nst} mm`}>
                            <IconChevronLeft size={18} stroke={2.5} aria-hidden="true" />{nst}
                        </Tombol>
                        <Tombol onClick={() => ubahBukaan(bukaan + l)} ariaLabel={`Geser rahang ke kanan ${nst} mm`}>
                            {nst}<IconChevronRight size={18} stroke={2.5} aria-hidden="true" />
                        </Tombol>
                        <Tombol onClick={() => ubahBukaan(bukaan + 100)} ariaLabel="Geser rahang ke kanan 1 mm">
                            1 mm<IconChevronsRight size={18} stroke={2.5} aria-hidden="true" />
                        </Tombol>
                        {mode === 'bebas' && (
                            <Tombol jenis="utama" onClick={catat}>
                                <IconClipboardPlus size={18} stroke={2.5} aria-hidden="true" />
                                Catat
                            </Tombol>
                        )}
                        <p className="text-xs text-muted basis-full">Seret di panggung untuk menggeser rahang. Seret di kotak perbesaran supaya geserannya lebih halus.</p>
                    </div>
                    {mode === 'ukur' && (
                        <PeriksaBacaan
                            label={`Berapa ${BENDA[benda].yangDiukur}?`}
                            satuan="mm"
                            nilai={jawaban}
                            onUbah={setJawaban}
                            onPeriksa={periksa}
                            umpan={umpan}
                            aksiLain={
                                <Tombol onClick={() => setBantuan(true)} nonaktif={bantuan}>
                                    <IconBulb size={18} stroke={2.5} aria-hidden="true" />
                                    Lihat cara membaca
                                </Tombol>
                            }
                        />
                    )}
                </div>
            }
            bacaan={
                <BarisBacaan>
                    <Bacaan label="Ketelitian" nilai={nst} satuan="mm" />
                    {tunjukkanCara ? (
                        <>
                            <Bacaan label="Skala utama" nilai={String(baca.utama)} satuan="mm" />
                            <Bacaan label="Garis nonius segaris (n)" nilai={String(baca.n)} />
                            <Bacaan label="Hasil" nilai={angkaTetap(baca.hasil, N === 10 ? 1 : 2)} satuan="mm" sorot="lime" />
                        </>
                    ) : (
                        <Bacaan label="Hasil" nilai="?" satuan="mm" />
                    )}
                    {mode === 'ukur' && <Bacaan label="Benda diukur" nilai={String(benar.size)} satuan="benar" />}
                </BarisBacaan>
            }
            pengatur={
                <>
                    <Pilihan
                        label="Mode"
                        nilai={mode}
                        pilihan={[{ nilai: 'bebas', label: 'Bebas' }, { nilai: 'ukur', label: 'Ukur benda' }]}
                        onUbah={gantiMode}
                    />
                    <Pilihan
                        label="Skala nonius"
                        nilai={N}
                        pilihan={([10, 20, 50] as JumlahNonius[]).map((x) => ({ nilai: x, label: `${x} bagian (${angka(1 / x, 2)} mm)` }))}
                        onUbah={gantiN}
                    />
                    {mode === 'bebas' ? (
                        <Sakelar label="Tampilkan cara membaca" aktif={tampilBacaan} onUbah={setTampilBacaan} catatan="Menandai garis skala utama dan garis nonius yang dipakai." />
                    ) : (
                        <>
                            <Pilihan
                                label="Benda"
                                nilai={benda}
                                pilihan={DAFTAR_BENDA.map((id) => ({ nilai: id, label: BENDA[id].nama }))}
                                onUbah={gantiBenda}
                            />
                            <Tombol onClick={acakLagi}>
                                <IconDice size={18} stroke={2.5} aria-hidden="true" />
                                Ukuran benda baru
                            </Tombol>
                        </>
                    )}
                </>
            }
            rumus={<RumusHidup baris={barisRumus} catatan={catatanRumus} />}
            selidiki={
                <SelidikiHubungan
                    bebas={BEBAS}
                    terikat={TERIKAT}
                    percobaan={percobaan}
                    onHapus={() => setPercobaan([])}
                    ajakan="Di mode bebas, tekan Catat dengan nonius 10 bagian. Lalu ganti ke 20 dan 50 bagian dan catat lagi."
                />
            }
            tantangan={<Tantangan daftar={TANTANGAN} selesai={selesai} />}
        />
    );
}

/** Bidang tertutup berisi warna datar dengan garis tepi gelap. */
function poligon(ctx: Ctx, titik: [number, number][], isi: string) {
    ctx.save();
    ctx.beginPath();
    titik.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = isi;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = warnaSim().gelap;
    ctx.stroke();
    ctx.restore();
}

function awalKapital(s: string): string {
    return s.charAt(0).toUpperCase() + s.slice(1);
}
