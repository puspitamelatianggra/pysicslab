/* ============================================================
   SIMULASI: Mikrometer Sekrup
   ============================================================
   Susunan file mengikuti gerak-parabola.tsx:
   1. Fungsi fisika murni (tanpa React), supaya mudah diperiksa.
   2. Komponen: state pengatur → gambar → <SimShell>.

   Dua mode:
   - Bebas: siswa memutar selubung sendiri dan berlatih membaca skalanya.
   - Ukur benda: benda dijepit poros, siswa menulis hasil bacaannya, lalu diperiksa.

   Hubungan yang harus bisa ditemukan siswa:
   - satu putaran penuh selubung memajukan poros 0,5 mm (jarak ulir)
   - jarak rahang sebanding dengan jumlah putaran: x = N_putaran × 0,5 mm
   - selubung dibagi 50 skala, jadi ketelitian = 0,5 mm / 50 = 0,01 mm
   - hasil = skala utama (termasuk garis setengah mm di bawah garis tengah)
     + n × 0,01 mm, dengan n = skala selubung yang segaris dengan garis tengah
   Satuan di simulasi ini: mm. Bukaan disimpan dalam perseratus mm (bilangan bulat).
   ============================================================ */

import {
    IconBulb, IconChevronLeft, IconChevronRight, IconChevronsLeft, IconChevronsRight, IconClipboardPlus, IconDice,
} from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { angka, angkaTetap, bulat, Ctx, garis, jepit, kotak, label, uraiAngka, warnaSim } from '../../engine';
import {
    Bacaan, BarisBacaan, BarisRumus, Besaran, JenisTunjuk, mfrac, mi, mn, mo, msub, mtext, Panggung, Percobaan,
    PeriksaBacaan, Pilihan, RumusHidup, Sakelar, SelidikiHubungan, SimShell, Tantangan, Tombol, UmpanBalik,
    useTantangan,
} from '../../ui';

/* ---------- 1. Fisika ---------- */

export const JARAK_ULIR = 0.5; // mm, poros maju sejauh ini tiap satu putaran
export const SKALA_SELUBUNG = 50; // jumlah skala di keliling selubung
export const KETELITIAN = JARAK_ULIR / SKALA_SELUBUNG; // 0,01 mm
const BUKAAN_MAKS = 25; // mm

/** Jarak rahang (mm) setelah selubung diputar sebanyak `putaran` dari rahang tertutup. */
export function jarakDariPutaran(putaran: number): number {
    return putaran * JARAK_ULIR;
}

/**
 * Bacaan mikrometer dari bukaan b (perseratus mm).
 * utama = garis terakhir yang terlihat di skala utama, termasuk garis setengah mm (mm),
 * n = skala selubung yang segaris dengan garis tengah (0–49).
 * Contoh: b = 738 → utama 7 mm, n = 38, hasil 7 + 38 × 0,01 = 7,38 mm.
 *         b = 788 → utama 7,5 mm, n = 38, hasil 7,5 + 0,38 = 7,88 mm.
 */
export function bacaMikrometer(b: number): { utama: number; n: number; hasil: number } {
    const setengahMm = Math.floor(b / 50);
    return { utama: setengahMm * 0.5, n: b - setengahMm * 50, hasil: b / 100 };
}

/* ---------- Benda yang bisa diukur ---------- */

type BendaId = 'kertas' | 'kawat' | 'koin' | 'paku' | 'bor' | 'kelereng';

const BENDA: Record<BendaId, { nama: string; yangDiukur: string; min: number; maks: number; bentuk: 'bulat' | 'pipih' }> = {
    kertas: { nama: 'Selembar kertas', yangDiukur: 'tebal kertas', min: 0.07, maks: 0.12, bentuk: 'pipih' },
    kawat: { nama: 'Kawat tembaga', yangDiukur: 'diameter kawat', min: 0.8, maks: 2, bentuk: 'bulat' },
    koin: { nama: 'Koin', yangDiukur: 'tebal koin', min: 1.6, maks: 2.3, bentuk: 'pipih' },
    paku: { nama: 'Paku', yangDiukur: 'diameter batang paku', min: 2.5, maks: 4.5, bentuk: 'bulat' },
    bor: { nama: 'Mata bor', yangDiukur: 'diameter mata bor', min: 5, maks: 6.5, bentuk: 'bulat' },
    kelereng: { nama: 'Kelereng kecil', yangDiukur: 'diameter kelereng', min: 10, maks: 13, bentuk: 'bulat' },
};
const DAFTAR_BENDA = Object.keys(BENDA) as BendaId[];

function acakUkuran(id: BendaId): number {
    const a = Math.round(BENDA[id].min * 100);
    const z = Math.round(BENDA[id].maks * 100);
    return a + Math.floor(Math.random() * (z - a + 1));
}

function acakSemua(): Record<BendaId, number> {
    return Object.fromEntries(DAFTAR_BENDA.map((id) => [id, acakUkuran(id)])) as Record<BendaId, number>;
}

/* ---------- 2. Komponen ---------- */

type Mode = 'bebas' | 'ukur';

const BEBAS: Besaran[] = [
    { id: 'putaran', label: 'jumlah putaran selubung', simbol: 'N', satuan: 'putaran', desimal: 2 },
];

const TERIKAT: Besaran[] = [
    { id: 'jarak', label: 'jarak rahang', simbol: 'x', satuan: 'mm', desimal: 2 },
];

const TANTANGAN = [
    { id: 'empat', teks: 'Mode bebas: tutup rahang, lalu putar selubung tepat 4 putaran penuh. Berapa jauh poros bergeser?' },
    { id: 'baca788', teks: 'Mode bebas: buat bacaan mikrometer tepat 7,88 mm. Perhatikan garis setengah milimeter di bawah garis tengah.' },
    { id: 'tiga', teks: 'Mode ukur benda: ukur tiga benda berbeda dengan benar tanpa membuka "Lihat cara membaca".' },
    { id: 'kertas', teks: 'Ukur tebal selembar kertas dengan benar. Kenapa jangka sorong tidak cocok untuk benda ini?' },
];

/** Tata letak panggung dalam piksel, dipakai saat menggambar dan saat selubung diputar. */
interface Tata {
    hAtas: number;    // batas bawah gambar utuh
    ppmA: number;     // piksel per mm di gambar utuh
    ppmZ: number;     // piksel per mm skala utama di perbesaran
    xTepi: number;    // tepi selubung di perbesaran
    pxPerSkala: number; // jarak antarskala selubung di garis tengah perbesaran
}

export default function MikrometerSekrup() {
    const [mode, setMode] = useState<Mode>('bebas');
    const [bukaan, setBukaan] = useState(0); // perseratus mm
    const [benda, setBenda] = useState<BendaId>('kawat');
    const [ukuran, setUkuran] = useState<Record<BendaId, number>>(acakSemua);
    const [tampilBacaan, setTampilBacaan] = useState(false);
    const [bantuan, setBantuan] = useState(false);
    const [jawaban, setJawaban] = useState('');
    const [umpan, setUmpan] = useState<UmpanBalik | null>(null);
    const [benar, setBenar] = useState<ReadonlySet<BendaId>>(new Set());

    const [percobaan, setPercobaan] = useState<Percobaan[]>([]);
    const [selesai, tandai] = useTantangan();

    const tataRef = useRef<Tata | null>(null);
    const seretRef = useRef<{ aktif: boolean; putar: boolean; xAwal: number; yAwal: number; bAwal: number; ppm: number }>({
        aktif: false, putar: false, xAwal: 0, yAwal: 0, bAwal: 0, ppm: 1,
    });
    const pernahTertutupRef = useRef(true);

    const ukuranKini = ukuran[benda];
    const bMin = mode === 'ukur' ? ukuranKini : 0;
    const menjepit = mode === 'ukur' && bukaan === ukuranKini;
    const baca = bacaMikrometer(bukaan);
    const tunjukkanCara = mode === 'bebas' ? tampilBacaan : bantuan || umpan?.jenis === 'benar';

    const ubahBukaan = (b: number) => {
        const q = jepit(Math.round(b), bMin, BUKAAN_MAKS * 100);
        if (q === 0) pernahTertutupRef.current = true;
        setBukaan(q);
    };

    const mulaiBenda = (u: number) => {
        // Buka rahang sedikit lebih lebar dari benda, dibulatkan ke putaran penuh supaya tidak memberi petunjuk
        setBukaan(Math.min(Math.ceil((u + 150) / 50) * 50, BUKAAN_MAKS * 100));
        setJawaban('');
        setUmpan(null);
        setBantuan(false);
    };

    const gantiMode = (m: Mode) => {
        setMode(m);
        if (m === 'ukur') mulaiBenda(ukuranKini);
        else setUmpan(null);
    };

    const gantiBenda = (id: BendaId) => {
        setBenda(id);
        mulaiBenda(ukuran[id]);
    };

    const acakLagi = () => {
        const u = { ...ukuran, [benda]: acakUkuran(benda) };
        setUkuran(u);
        mulaiBenda(u[benda]);
    };

    const periksa = () => {
        const x = uraiAngka(jawaban);
        if (x === null) {
            setUmpan({ jenis: 'info', teks: 'Tulis hasil bacaanmu dalam angka dulu, misalnya 2,47.' });
            return;
        }
        if (!menjepit) {
            setUmpan({ jenis: 'salah', teks: 'Poros belum menjepit benda. Putar selubung sampai poros menyentuh benda, baru dibaca.' });
            return;
        }
        if (Math.abs(x * 100 - ukuranKini) < 0.5) {
            setUmpan({
                jenis: 'benar',
                teks: bantuan
                    ? `Tepat, ${BENDA[benda].yangDiukur} ${angkaTetap(ukuranKini / 100, 2)} mm. Coba benda lain tanpa melihat cara membaca.`
                    : `Tepat! ${awalKapital(BENDA[benda].yangDiukur)} ${angkaTetap(ukuranKini / 100, 2)} mm.`,
            });
            if (!bantuan) {
                setBenar((s) => new Set(s).add(benda));
                if (benda === 'kertas') tandai('kertas');
            }
            return;
        }
        const benarBaca = bacaMikrometer(ukuranKini);
        const selisih = x * 100 - ukuranKini;
        if (Math.abs(Math.abs(selisih) - 50) < 0.5) {
            setUmpan({ jenis: 'salah', teks: 'Selisihnya tepat 0,5 mm. Periksa garis setengah milimeter di bawah garis tengah: sudah terlihat atau belum?' });
        } else if (Math.abs(x * 1000 - ukuranKini) < 0.5) {
            setUmpan({ jenis: 'salah', teks: 'Angkamu sudah cocok kalau satuannya cm. Tulis hasilnya dalam mm.' });
        } else if (Math.floor(x * 2 + 1e-9) / 2 !== benarBaca.utama) {
            setUmpan({ jenis: 'salah', teks: 'Belum tepat. Periksa skala utama dulu: garis terakhir yang terlihat sebelum tepi selubung, baik garis milimeter (atas) maupun setengah milimeter (bawah).' });
        } else {
            setUmpan({ jenis: 'salah', teks: 'Skala utamanya sudah benar. Sekarang lihat skala selubung yang segaris dengan garis tengah, lalu kalikan dengan 0,01 mm.' });
        }
    };

    const catat = () => {
        setPercobaan((p) => [...p, { nilai: { putaran: bukaan / 50, jarak: bukaan / 100 } }]);
    };

    // Periksa tantangan
    useEffect(() => {
        if (mode === 'bebas' && bukaan === 200 && pernahTertutupRef.current) tandai('empat');
        if (mode === 'bebas' && bukaan === 788) tandai('baca788');
        if (benar.size >= 3) tandai('tiga');
    });

    /* ----- Seret selubung ----- */

    const tunjuk = (jenis: JenisTunjuk, px: number, py: number) => {
        const t = tataRef.current;
        if (!t) return;
        if (jenis === 'lepas') {
            seretRef.current.aktif = false;
            return;
        }
        if (jenis === 'turun') {
            const diPerbesaran = py >= t.hAtas;
            seretRef.current = {
                aktif: true,
                // Di perbesaran, seret selubung ke atas/bawah untuk memutarnya; di bagian lain seret ke kiri/kanan
                putar: diPerbesaran && px >= t.xTepi,
                xAwal: px, yAwal: py, bAwal: bukaan,
                ppm: diPerbesaran ? t.ppmZ : t.ppmA,
            };
            return;
        }
        const s = seretRef.current;
        if (!s.aktif) return;
        if (s.putar) ubahBukaan(s.bAwal + (py - s.yAwal) / t.pxPerSkala);
        else ubahBukaan(s.bAwal + ((px - s.xAwal) / s.ppm) * 100);
    };

    /* ----- Gambar panggung ----- */

    const gambar = (ctx: Ctx, w: number, h: number) => {
        const c = warnaSim();
        const hAtas = Math.round(h * 0.4);
        const b = bukaan / 100;

        /* Gambar utuh. Koordinat dunia dalam mm: muka landasan di x = 0, sumbu di y = 0. */
        const ppmA = (w - 20) / 122;
        const sumbu = Math.round(hAtas * 0.42);
        const X = (mm: number) => 10 + (mm + 22) * ppmA;
        const Y = (mm: number) => sumbu + mm * ppmA;

        // Bingkai berbentuk U (oranye bergaris tepi gelap)
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const jalurBingkai = () => {
            ctx.beginPath();
            ctx.moveTo(X(-10), Y(-1));
            ctx.lineTo(X(-10), Y(9));
            ctx.quadraticCurveTo(X(-10), Y(18), X(0), Y(18));
            ctx.lineTo(X(26), Y(18));
            ctx.quadraticCurveTo(X(36), Y(18), X(36), Y(5));
        };
        jalurBingkai();
        ctx.strokeStyle = c.gelap;
        ctx.lineWidth = 7 * ppmA + 4;
        ctx.stroke();
        jalurBingkai();
        ctx.strokeStyle = c.oranye;
        ctx.lineWidth = 7 * ppmA;
        ctx.stroke();
        ctx.restore();

        // Landasan, poros, selubung luar (skala utama), selubung putar, dan pemutar (ratchet)
        kotak(ctx, X(-9), Y(-3), 9 * ppmA, 6 * ppmA, { isi: c.kisi, tebal: 2 });
        kotak(ctx, X(b), Y(-3), X(31) - X(b), 6 * ppmA, { isi: c.kisi, tebal: 2 });
        kotak(ctx, X(31), Y(-4.5), 27 * ppmA, 9 * ppmA, { isi: c.krem, tebal: 2 });
        garis(ctx, X(31), Y(0), X(33 + b), Y(0), { tebal: 1.5 });
        const xSelubung = X(33 + b);
        kotak(ctx, xSelubung, Y(-6.5), 28 * ppmA, 13 * ppmA, { isi: c.lime, tebal: 2 });
        for (let i = 1; i < 6; i++) garis(ctx, xSelubung, Y(-6.5 + i * 13 / 6), xSelubung + 5 * ppmA, Y(-6.5 + i * 13 / 6), { tebal: 1 });
        kotak(ctx, X(61 + b), Y(-4), 9 * ppmA, 8 * ppmA, { isi: c.kisi, tebal: 2 });
        for (let mm = 63; mm < 70; mm += 2) garis(ctx, X(mm + b), Y(-4), X(mm + b), Y(4), { tebal: 1 });

        // Benda di antara landasan dan poros
        if (mode === 'ukur') {
            const u = ukuranKini / 100;
            const isi = { kertas: c.latar, kawat: c.oranye, koin: c.lime, paku: c.kisi, bor: c.redup, kelereng: c.lime }[benda];
            if (BENDA[benda].bentuk === 'bulat') {
                bulat(ctx, X(u / 2), Y(0), Math.max(1.5, (u / 2) * ppmA), { isi, tebal: u < 1.5 ? 1.5 : 2 });
            } else {
                const tinggi = benda === 'kertas' ? 22 : 16;
                kotak(ctx, X(0), Y(-tinggi / 2), Math.max(2, u * ppmA), tinggi * ppmA, { isi, tebal: 1.5 });
            }
            const teks = menjepit ? 'poros menjepit benda' : 'putar selubung sampai poros menyentuh benda';
            label(ctx, teks, X(-12), Y(-11), { ukuran: 11, tebal: 600, latar: menjepit ? c.lime : undefined, bingkai: menjepit });
        }

        /* Perbesaran: skala utama di selubung luar dan skala putar di selubung */
        const yZ = hAtas + 6;
        const hZ = h - yZ - 8;
        const kiriZ = 10;
        const lebarZ = w - 20;
        const yTengah = yZ + 18 + (hZ - 18) / 2;
        const R = (hZ - 26) / 2; // jari-jari selubung putar di layar
        const rLuar = R * 0.55;   // setengah tinggi selubung luar
        const xTepi = kiriZ + lebarZ * 0.58;
        const ppmZ = jepit((xTepi - kiriZ - 10) / 4.2, 14, 70);
        const XZ = (mm: number) => xTepi - (b - mm) * ppmZ;
        const pxPerSkala = (R * 2 * Math.PI) / SKALA_SELUBUNG;
        tataRef.current = { hAtas, ppmA, ppmZ, xTepi, pxPerSkala };

        kotak(ctx, kiriZ, yZ, lebarZ, hZ, { isi: c.latar, tebal: 2 });
        label(ctx, 'Perbesaran skala', kiriZ + 8, yZ + 11, { ukuran: 11, tebal: 600, warna: c.redup });

        ctx.save();
        ctx.beginPath();
        ctx.rect(kiriZ + 1, yZ + 1, lebarZ - 2, hZ - 2);
        ctx.clip();

        // Selubung luar dengan garis tengah: garis mm di atas, garis setengah mm di bawah
        kotak(ctx, kiriZ - 4, yTengah - rLuar, xTepi - kiriZ + 4, rLuar * 2, { isi: c.krem, tebal: 2 });
        garis(ctx, kiriZ - 4, yTengah, xTepi, yTengah, { tebal: 2 });
        const ukAngka = jepit(R * 0.16, 11, 16);
        const awalSetengah = Math.max(0, Math.ceil((b - (xTepi - kiriZ) / ppmZ) * 2));
        for (let k = awalSetengah; k * 0.5 <= b + 1e-9; k++) {
            const x = XZ(k * 0.5);
            const sorot = tunjukkanCara && Math.abs(k * 0.5 - baca.utama) < 1e-9;
            const panjang = rLuar * 0.5;
            if (k % 2 === 0) {
                garis(ctx, x, yTengah, x, yTengah - panjang, { tebal: sorot ? 3 : 1.5 });
                if ((k / 2) % 5 === 0) label(ctx, String(k / 2), x, yTengah - panjang - 3, { rata: 'center', dasar: 'bottom', ukuran: ukAngka });
            } else {
                garis(ctx, x, yTengah, x, yTengah + panjang, { tebal: sorot ? 3 : 1.5 });
            }
        }

        // Selubung putar: garis-garis skala di keliling tabung, yang di depan saja yang terlihat
        kotak(ctx, xTepi, yTengah - R, kiriZ + lebarZ - xTepi + 4, R * 2, { isi: c.lime, tebal: 2.5 });
        for (let j = 0; j < SKALA_SELUBUNG; j++) {
            let sudut = ((j - baca.n) * 2 * Math.PI) / SKALA_SELUBUNG;
            sudut = Math.atan2(Math.sin(sudut), Math.cos(sudut));
            const kos = Math.cos(sudut);
            if (kos < 0.12) continue;
            const y = yTengah - R * Math.sin(sudut);
            const besar = j % 5 === 0;
            const sorot = tunjukkanCara && j === baca.n;
            garis(ctx, xTepi, y, xTepi + (besar ? 22 : 12), y, { tebal: sorot ? 3 : besar ? 1.8 : 1.2 });
            if (besar && kos > 0.35) {
                label(ctx, String(j), xTepi + 27, y, { ukuran: Math.max(9, ukAngka * kos), tebal: 700 });
            }
        }
        garis(ctx, xTepi, yTengah - R, xTepi, yTengah + R, { tebal: 2.5 });

        if (tunjukkanCara) {
            garis(ctx, xTepi + 30 + ukAngka * 1.6, yTengah, kiriZ + lebarZ - 4, yTengah, { tebal: 1.5, putus: [4, 3] });
            label(ctx, `skala ${baca.n}`, kiriZ + lebarZ - 8, yTengah - 14, { rata: 'right', ukuran: 12, latar: c.latar });
            label(ctx, `skala utama ${angka(baca.utama, 1)} mm`, kiriZ + 8, yTengah + rLuar + 16, { ukuran: 12, latar: c.lime });
        }
        ctx.restore();
        label(ctx, 'mm', kiriZ + 8, yTengah - rLuar - 12, { ukuran: 10, tebal: 600, warna: c.redup });
        label(ctx, '½ mm', kiriZ + 8, yTengah + rLuar - 8, { ukuran: 10, tebal: 600, warna: c.redup });
    };

    /* ----- Rumus dengan angka saat ini ----- */

    const barisRumus: BarisRumus[] = [
        {
            mathml: `${mi('Δx')}${mo('=')}${mfrac(mn('0,5') + mtext('mm'), mn(SKALA_SELUBUNG))}${mo('=')}${mn('0,01')}${mtext('mm')}`,
            baca: 'ketelitian sama dengan 0,5 milimeter dibagi 50, yaitu 0,01 milimeter',
        },
        {
            mathml: `${mi('x')}${mo('=')}${msub(mi('N'), mtext('putaran'))}${mo('×')}${mn('0,5')}${mtext('mm')}${mo('=')}${mn(angka(bukaan / 50, 2))}${mo('×')}${mn('0,5')}${mo('=')}${tunjukkanCara ? mn(angkaTetap(bukaan / 100, 2)) + mtext('mm') : mo('?')}`,
            baca: tunjukkanCara
                ? `jarak rahang sama dengan ${angka(bukaan / 50, 2)} putaran kali 0,5 milimeter, yaitu ${angka(bukaan / 100, 2)} milimeter`
                : 'jarak rahang sama dengan jumlah putaran kali 0,5 milimeter',
        },
        {
            mathml: `${mi('x')}${mo('=')}${mtext('skala utama')}${mo('+')}${mi('n')}${mo('×')}${mn('0,01')}${mtext('mm')}`,
            baca: 'hasil sama dengan skala utama ditambah n kali 0,01 milimeter',
        },
        tunjukkanCara
            ? {
                mathml: `${mo('=')}${mn(angka(baca.utama, 1))}${mo('+')}${mn(baca.n)}${mo('×')}${mn('0,01')}${mo('=')}${mn(angkaTetap(baca.hasil, 2))}${mtext('mm')}`,
                baca: `sama dengan ${angka(baca.utama, 1)} ditambah ${baca.n} kali 0,01, yaitu ${angka(baca.hasil, 2)} milimeter`,
            }
            : { mathml: `${mo('=')}${mo('?')}`, baca: 'hasilnya belum ditampilkan' },
    ];

    // Di mode ukur, jumlah putaran sama saja dengan jawabannya, jadi ikut disembunyikan
    if (mode === 'ukur' && !tunjukkanCara) barisRumus.splice(1, 1);

    const catatanRumus = tunjukkanCara
        ? 'Garis setengah milimeter di bawah garis tengah ikut dihitung. Kalau sudah terlihat, tambahkan 0,5 mm ke skala utama.'
        : mode === 'bebas'
            ? 'Nyalakan "Tampilkan cara membaca" untuk melihat garis mana yang dipakai.'
            : 'Bacaan ditampilkan setelah jawabanmu benar atau setelah kamu membuka "Lihat cara membaca".';

    /* ----- Ringkasan untuk pembaca layar ----- */

    const garisSetengah = baca.utama % 1 !== 0;
    const deskripsi = `Mikrometer sekrup. ${mode === 'ukur' ? `${BENDA[benda].nama} ${menjepit ? 'dijepit poros' : 'berada di antara landasan dan poros, poros belum menyentuhnya'}. ` : ''}Tepi selubung berada setelah garis ${Math.floor(baca.utama)} milimeter${garisSetengah ? ' dan garis setengah milimeter sesudahnya sudah terlihat' : ', garis setengah milimeter berikutnya belum terlihat'}. Skala selubung ${baca.n} segaris dengan garis tengah. Seret di panggung untuk memutar selubung, atau pakai tombol di bawah panggung.`;

    return (
        <SimShell
            panggung={<Panggung gambar={gambar} deskripsi={deskripsi} onTunjuk={tunjuk} rasio={16 / 11} tinggiMin={360} />}
            kendaliPutar={
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Putar selubung">
                        <Tombol onClick={() => ubahBukaan(bukaan - 50)} ariaLabel="Putar selubung satu putaran, poros maju 0,5 mm">
                            <IconChevronsLeft size={18} stroke={2.5} aria-hidden="true" />1 putaran
                        </Tombol>
                        <Tombol onClick={() => ubahBukaan(bukaan - 1)} ariaLabel="Putar selubung satu skala, poros maju 0,01 mm">
                            <IconChevronLeft size={18} stroke={2.5} aria-hidden="true" />1 skala
                        </Tombol>
                        <Tombol onClick={() => ubahBukaan(bukaan + 1)} ariaLabel="Putar selubung satu skala, poros mundur 0,01 mm">
                            1 skala<IconChevronRight size={18} stroke={2.5} aria-hidden="true" />
                        </Tombol>
                        <Tombol onClick={() => ubahBukaan(bukaan + 50)} ariaLabel="Putar selubung satu putaran, poros mundur 0,5 mm">
                            1 putaran<IconChevronsRight size={18} stroke={2.5} aria-hidden="true" />
                        </Tombol>
                        {mode === 'bebas' && (
                            <Tombol jenis="utama" onClick={catat}>
                                <IconClipboardPlus size={18} stroke={2.5} aria-hidden="true" />
                                Catat
                            </Tombol>
                        )}
                        <p className="text-xs text-muted basis-full">Di kotak perbesaran, seret selubung hijau ke atas atau ke bawah untuk memutarnya. Seret ke kiri atau kanan di bagian lain untuk menggeser lebih cepat.</p>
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
                    <Bacaan label="Ketelitian" nilai="0,01" satuan="mm" />
                    {tunjukkanCara ? (
                        <>
                            <Bacaan label="Skala utama" nilai={angkaTetap(baca.utama, 1)} satuan="mm" />
                            <Bacaan label="Skala selubung (n)" nilai={String(baca.n)} />
                            <Bacaan label="Hasil" nilai={angkaTetap(baca.hasil, 2)} satuan="mm" sorot="lime" />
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
                    {mode === 'bebas' ? (
                        <Sakelar label="Tampilkan cara membaca" aktif={tampilBacaan} onUbah={setTampilBacaan} catatan="Menandai garis skala utama dan skala selubung yang dipakai." />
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
                    ajakan="Di mode bebas, putar selubung beberapa putaran penuh dan tekan Catat tiap kali. Bagaimana jarak rahang berubah?"
                />
            }
            tantangan={<Tantangan daftar={TANTANGAN} selesai={selesai} />}
        />
    );
}

function awalKapital(s: string): string {
    return s.charAt(0).toUpperCase() + s.slice(1);
}
