
/* ============================================================
   SIMULASI: Hukum Archimedes (Bab 1-12)
   ============================================================
   Susunan file mengikuti gerak-parabola.tsx:
   1. Fungsi fisika murni (tanpa React), supaya mudah diperiksa.
   2. Komponen: state pengatur → isi bejana (useRef) → gambar → <SimShell>.

   Balok digantung pada neraca pegas lalu diturunkan ke zat cair.
   - Gelas ukur: permukaan naik, ΔV = A_gelas · ΔH.
   - Bejana luapan: zat cair yang terdesak tumpah ke gelas penampung.

   Hubungan yang harus bisa ditemukan siswa:
   - volume zat cair yang naik (atau tumpah) = volume benda yang tercelup
   - gaya apung F_a = ρ_f · g · V_tercelup = berat zat cair yang dipindahkan
   - neraca pegas menunjuk berat semu w − F_a, makin dalam makin kecil sampai benda tercelup seluruhnya
   - setelah tercelup seluruhnya, menurunkan benda lebih dalam tidak mengubah F_a
   - benda yang massa jenisnya lebih kecil dari zat cair terapung: neraca menunjuk 0 dan
     volume tercelup = (ρ_benda / ρ_f) · V_benda
   Satuan di simulasi ini: panjang cm, volume cm³ (= mL), gaya N.
   ============================================================ */

import { IconChartDots, IconClipboardPlus, IconRotate } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import {
    angka, angkaTetap, bulat, Ctx, garis, jepit, kotak, label, lintasan, OpsiGrafik, panah, warnaSim,
} from '../../engine';
import {
    Bacaan, BarisBacaan, BarisRumus, Besaran, GrafikHidup, JenisTunjuk, mi, mn, mo, msub, mtext,
    Panel, Panggung, Percobaan, Pilihan, RumusHidup, SelidikiHubungan, SimShell, Slider, Tantangan,
    Tombol, useTantangan,
} from '../../ui';

/* ---------- 1. Fisika ---------- */

const G = 10; // m/s², dibulatkan seperti di buku SMA

// Bejana: alas 10 cm × 10 cm, jadi tiap 100 mL menaikkan permukaan 1 cm
const LEBAR_BEJANA = 10; // cm
const LUAS_BEJANA = 100; // cm²
const TINGGI_BEJANA = 22; // cm
const TINGGI_CERAT = 15; // cm, cerat bejana luapan

// Balok: alas 5 cm × 5 cm, tingginya bisa diatur
const LEBAR_BENDA = 5; // cm
const LUAS_BENDA = 25; // cm²

// Gelas penampung luapan: alas 5 cm × 5 cm
const LEBAR_PENAMPUNG = 5; // cm
const LUAS_PENAMPUNG = 25; // cm²
const TINGGI_PENAMPUNG = 12; // cm

const Y_MAKS = 20; // cm, posisi dasar balok paling tinggi (di atas bejana)
const Y_MIN = 1; // cm, balok tidak menyentuh dasar bejana

export type Fluida = 'minyak' | 'air' | 'gliserin';
export const FLUIDA: Record<Fluida, { nama: string; rho: number }> = {
    minyak: { nama: 'Minyak', rho: 800 },
    air: { nama: 'Air', rho: 1000 },
    gliserin: { nama: 'Gliserin', rho: 1260 },
};

export type Bahan = 'kayu' | 'es' | 'aluminium' | 'besi';
export const BAHAN: Record<Bahan, { nama: string; rho: number }> = {
    kayu: { nama: 'Kayu', rho: 600 },
    es: { nama: 'Es', rho: 920 },
    aluminium: { nama: 'Aluminium', rho: 2700 },
    besi: { nama: 'Besi', rho: 7900 },
};

/** Gaya (N) dari massa jenis (kg/m³) dan volume (cm³): ρ · g · V, dengan 1 cm³ = 10⁻⁶ m³. */
export function gayaBerat(rho: number, volumeCm3: number): number {
    return rho * G * volumeCm3 * 1e-6;
}

/** Tinggi bagian balok yang tercelup (cm). */
export function tinggiTercelup(H: number, yDasar: number, tinggiBenda: number): number {
    return jepit(H - yDasar, 0, tinggiBenda);
}

/**
 * Tinggi permukaan (cm) saat zat cair bervolume vCair berada di bejana bersama balok
 * yang dasarnya di yDasar. Volume zat cair + volume balok tercelup = A_bejana · H.
 */
export function tinggiPermukaan(vCair: number, yDasar: number, tinggiBenda: number): number {
    const bebas = vCair / LUAS_BEJANA;
    if (bebas <= yDasar) return bebas; // balok belum menyentuh zat cair
    const sebagian = (vCair - LUAS_BENDA * yDasar) / (LUAS_BEJANA - LUAS_BENDA);
    if (sebagian - yDasar <= tinggiBenda) return sebagian; // tercelup sebagian
    return (vCair + LUAS_BENDA * tinggiBenda) / LUAS_BEJANA; // tercelup seluruhnya
}

export interface Keadaan {
    H: number;        // tinggi permukaan (cm)
    yDasar: number;   // dasar balok dari dasar bejana (cm)
    celup: number;    // tinggi balok yang tercelup (cm)
    vCelup: number;   // volume tercelup (cm³)
    apung: boolean;   // benda terapung dan tali kendur
}

/**
 * Keadaan setimbang untuk zat cair vCair dan balok yang digantung sampai yGantung.
 * Benda yang lebih ringan dari zat cair berhenti di kedalaman apung (ρ_b/ρ_f)·tinggi; tali lalu kendur.
 */
export function setimbang(vCair: number, yGantung: number, tinggiBenda: number, rhoB: number, rhoF: number): Keadaan {
    let yDasar = yGantung;
    let H = tinggiPermukaan(vCair, yDasar, tinggiBenda);
    let celup = tinggiTercelup(H, yDasar, tinggiBenda);
    let apung = false;
    if (rhoB < rhoF) {
        const dApung = (rhoB / rhoF) * tinggiBenda;
        if (celup > dApung) {
            celup = dApung;
            H = (vCair + LUAS_BENDA * dApung) / LUAS_BEJANA;
            yDasar = H - dApung;
            apung = true;
        }
    }
    return { H, yDasar, celup, vCelup: LUAS_BENDA * celup, apung };
}

/**
 * Bejana luapan: kalau permukaan melewati cerat, kelebihannya tumpah.
 * Mengembalikan volume zat cair yang tersisa di bejana dan volume yang tumpah pada langkah ini.
 */
export function luapkan(vCair: number, yGantung: number, tinggiBenda: number, rhoB: number, rhoF: number): { vCair: number; tumpah: number } {
    const k = setimbang(vCair, yGantung, tinggiBenda, rhoB, rhoF);
    if (k.H <= TINGGI_CERAT + 1e-9) return { vCair, tumpah: 0 };
    // Volume tercelup saat permukaan tepat di cerat
    let celup = tinggiTercelup(TINGGI_CERAT, yGantung, tinggiBenda);
    if (rhoB < rhoF) celup = Math.min(celup, (rhoB / rhoF) * tinggiBenda);
    const sisa = LUAS_BEJANA * TINGGI_CERAT - LUAS_BENDA * celup;
    return { vCair: sisa, tumpah: vCair - sisa };
}

/* ---------- 2. Komponen ---------- */

type Mode = 'gelas' | 'luapan';
type Grafik = 'dv' | 'fa';

const BEBAS: Besaran[] = [
    { id: 'vCelup', label: 'volume tercelup', simbol: 'V tercelup', satuan: 'cm³', desimal: 0 },
    { id: 'rhoF', label: 'massa jenis zat cair', simbol: 'ρ_f', satuan: 'kg/m³', desimal: 0 },
    { id: 'rhoB', label: 'massa jenis benda', simbol: 'ρ_b', satuan: 'kg/m³', desimal: 0 },
];

const TERIKAT: Besaran[] = [
    { id: 'dv', label: 'volume zat cair naik atau tumpah', simbol: 'ΔV', satuan: 'mL', desimal: 0 },
    { id: 'fa', label: 'gaya apung', simbol: 'F_a', satuan: 'N', desimal: 2 },
    { id: 'T', label: 'bacaan neraca pegas', simbol: 'T', satuan: 'N', desimal: 2 },
];

const TANTANGAN = [
    { id: 'naik15', teks: 'Pakai gelas ukur. Turunkan balok sampai permukaan zat cair naik tepat 1,5 cm (boleh meleset 0,02 cm). Berapa volume balok yang tercelup?' },
    { id: 'tumpah100', teks: 'Pakai bejana luapan yang baru diisi. Buat zat cair yang tumpah tepat 100 mL (boleh meleset 2 mL).' },
    { id: 'samaBerat', teks: 'Pakai bejana luapan. Celupkan seluruh balok aluminium atau besi sekali turun, lalu bandingkan berat zat cair yang tumpah dengan gaya apung.' },
    { id: 'apung', teks: 'Turunkan balok kayu ke dalam air sampai neraca pegas menunjuk 0 N. Bagian balok yang tercelup berapa persen?' },
];

/** Tata letak panggung dalam piksel, dipakai saat menggambar dan saat balok diseret. */
interface Tata {
    ppc: number;   // piksel per cm
    dasar: number; // dasar bejana bagian dalam
    kiri: number;  // dinding kiri bejana bagian dalam
}

function hitungTata(w: number, h: number): Tata {
    const ppc = Math.max(6, Math.min((h - 30) / 44, (w * 0.62) / 24));
    return { ppc, dasar: h - 22, kiri: w * 0.42 - (LEBAR_BEJANA * ppc) / 2 };
}

export default function HukumArchimedes() {
    // Pengatur
    const [mode, setMode] = useState<Mode>('gelas');
    const [v0, setV0] = useState(1000);
    const [fluida, setFluida] = useState<Fluida>('air');
    const [bahan, setBahan] = useState<Bahan>('aluminium');
    const [tinggiBenda, setTinggiBenda] = useState(6);
    const [yGantung, setYGantung] = useState(Y_MAKS);
    const [grafik, setGrafik] = useState<Grafik>('dv');
    const rhoF = FLUIDA[fluida].rho;
    const rhoB = BAHAN[bahan].rho;

    // Isi bejana. Bergantung pada riwayat gerak (zat cair yang sudah tumpah tidak kembali), jadi disimpan di ref.
    const vCairRef = useRef(v0);
    const tumpahRef = useRef(0);
    const turunSekaliRef = useRef(true); // luapan: balok belum pernah diangkat lagi sejak bejana diisi
    const waktuTumpahRef = useRef(0);
    const tataRef = useRef<Tata | null>(null);
    const seretRef = useRef<{ aktif: boolean; geser: number }>({ aktif: false, geser: 0 });
    const [, setVersi] = useState(0);

    const [percobaan, setPercobaan] = useState<Percobaan[]>([]);
    const [selesai, tandai] = useTantangan();

    /** Pindahkan balok ke yBaru, lalu hitung luapan kalau memakai bejana luapan. */
    const gerakkan = (yBaru: number) => {
        const y = jepit(Math.round(yBaru * 10) / 10, Y_MIN, Y_MAKS);
        if (mode === 'luapan') {
            if (y > yGantung + 1e-9) turunSekaliRef.current = false;
            const hasil = luapkan(vCairRef.current, y, tinggiBenda, rhoB, rhoF);
            if (hasil.tumpah > 1e-9) {
                vCairRef.current = hasil.vCair;
                tumpahRef.current += hasil.tumpah;
                waktuTumpahRef.current = performance.now();
            }
        }
        setYGantung(y);
        setVersi((v) => v + 1);
    };

    const isiUlang = () => {
        vCairRef.current = mode === 'gelas' ? v0 : LUAS_BEJANA * TINGGI_CERAT;
        tumpahRef.current = 0;
        turunSekaliRef.current = true;
        setYGantung(Y_MAKS);
        setVersi((v) => v + 1);
    };

    // Wadah, zat cair, atau benda diganti: balok diangkat dan bejana diisi ulang
    useEffect(() => {
        isiUlang();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode, v0, fluida, bahan, tinggiBenda]);

    // Keadaan sekarang
    const vBenda = LUAS_BENDA * tinggiBenda;
    const k = setimbang(vCairRef.current, yGantung, tinggiBenda, rhoB, rhoF);
    const w = gayaBerat(rhoB, vBenda);
    const fa = gayaBerat(rhoF, k.vCelup);
    const T = Math.max(0, w - fa);
    const naik = k.H - (mode === 'gelas' ? v0 / LUAS_BEJANA : TINGGI_CERAT);
    const dv = mode === 'gelas' ? LUAS_BEJANA * naik : tumpahRef.current;
    const beratTumpah = gayaBerat(rhoF, tumpahRef.current);
    const penuh = k.celup >= tinggiBenda - 1e-9;

    // Periksa tantangan
    useEffect(() => {
        if (mode === 'gelas' && Math.abs(naik - 1.5) <= 0.02) tandai('naik15');
        if (mode === 'luapan' && turunSekaliRef.current && Math.abs(tumpahRef.current - 100) <= 2) tandai('tumpah100');
        if (mode === 'luapan' && turunSekaliRef.current && penuh && rhoB > rhoF && Math.abs(beratTumpah - fa) < 0.005) tandai('samaBerat');
        if (bahan === 'kayu' && fluida === 'air' && k.apung) tandai('apung');
    });

    const catat = () => {
        setPercobaan((p) => [...p, { nilai: { vCelup: k.vCelup, rhoF, rhoB, dv, fa, T } }]);
    };

    /* ----- Seret balok ----- */

    const tunjuk = (jenis: JenisTunjuk, _px: number, py: number) => {
        const t = tataRef.current;
        if (!t) return;
        const yDunia = (t.dasar - py) / t.ppc;
        if (jenis === 'lepas') {
            seretRef.current.aktif = false;
            return;
        }
        if (jenis === 'turun') {
            // Pegang di mana saja di atas atau di sekitar balok dan neraca
            seretRef.current = { aktif: true, geser: yDunia - yGantung };
            return;
        }
        if (seretRef.current.aktif) gerakkan(yDunia - seretRef.current.geser);
    };

    /* ----- Gambar panggung ----- */

    const warnaFluida = (ctx: Ctx) => {
        const c = warnaSim();
        if (fluida === 'minyak') {
            ctx.fillStyle = c.oranyeLembut;
        } else {
            ctx.globalAlpha = fluida === 'air' ? 0.2 : 0.38;
            ctx.fillStyle = c.biru;
        }
    };

    const isiFluida = (ctx: Ctx, x: number, y: number, lebar: number, tinggi: number) => {
        if (tinggi <= 0) return;
        ctx.save();
        warnaFluida(ctx);
        ctx.fillRect(x, y, lebar, tinggi);
        ctx.restore();
    };

    const warnaBahan = () => {
        const c = warnaSim();
        return { kayu: c.oranyeLembut, es: c.latar, aluminium: c.kisi, besi: c.redup }[bahan];
    };

    const gambar = (ctx: Ctx, wPanggung: number, hPanggung: number) => {
        const c = warnaSim();
        const t = hitungTata(wPanggung, hPanggung);
        tataRef.current = t;
        const kk = setimbang(vCairRef.current, yGantung, tinggiBenda, rhoB, rhoF);
        const px = (cm: number) => cm * t.ppc;
        const Y = (cm: number) => t.dasar - cm * t.ppc;
        const kanan = t.kiri + px(LEBAR_BEJANA);
        const atasBejana = Y(TINGGI_BEJANA);

        // Lantai
        garis(ctx, 0, t.dasar + 1.5, wPanggung, t.dasar + 1.5, { tebal: 3 });

        // Zat cair di bejana, lalu balok di atasnya
        isiFluida(ctx, t.kiri, Y(kk.H), px(LEBAR_BEJANA), px(kk.H));
        const xBenda = t.kiri + px((LEBAR_BEJANA - LEBAR_BENDA) / 2);
        const atasBenda = Y(kk.yDasar + tinggiBenda);
        kotak(ctx, xBenda, atasBenda, px(LEBAR_BENDA), px(tinggiBenda), { isi: warnaBahan(), tebal: 2.5 });
        // Bagian balok yang tercelup diarsir tipis dengan warna zat cair
        if (kk.celup > 0) {
            ctx.save();
            warnaFluida(ctx);
            ctx.globalAlpha = Math.min(ctx.globalAlpha, 0.25);
            ctx.fillRect(xBenda, Y(kk.H), px(LEBAR_BENDA), px(kk.celup));
            ctx.restore();
            garis(ctx, xBenda, Y(kk.H), xBenda + px(LEBAR_BENDA), Y(kk.H), { tebal: 1.5, putus: [4, 3] });
        }
        garis(ctx, t.kiri, Y(kk.H), xBenda, Y(kk.H), { tebal: 2.5 });
        garis(ctx, xBenda + px(LEBAR_BENDA), Y(kk.H), kanan, Y(kk.H), { tebal: 2.5 });

        // Dinding bejana
        if (mode === 'gelas') {
            lintasan(ctx, [{ x: t.kiri, y: atasBejana }, { x: t.kiri, y: t.dasar }, { x: kanan, y: t.dasar }, { x: kanan, y: atasBejana }], { tebal: 3 });
            // Skala gelas ukur di dinding kiri: garis tiap 100 mL, angka tiap 500 mL
            for (let mL = 100; mL <= LUAS_BEJANA * (TINGGI_BEJANA - 1); mL += 100) {
                const y = Y(mL / LUAS_BEJANA);
                const besar = mL % 500 === 0;
                garis(ctx, t.kiri, y, t.kiri + (besar ? 12 : 7), y, { tebal: 1.5 });
                if (besar) label(ctx, angka(mL, 0), t.kiri - 6, y, { rata: 'right', ukuran: 10, tebal: 500, warna: c.redup });
            }
            label(ctx, 'mL', t.kiri - 6, atasBejana - 10, { rata: 'right', ukuran: 10 });
            // Permukaan awal dan kenaikannya
            const yAwal = Y(v0 / LUAS_BEJANA);
            garis(ctx, t.kiri, yAwal, kanan + 34, yAwal, { tebal: 1.5, putus: [5, 4] });
            label(ctx, 'awal', kanan + 38, yAwal, { ukuran: 11, tebal: 600 });
            if (naik > 0.05) {
                const xd = kanan + 16;
                panah(ctx, xd, yAwal, xd, Y(kk.H), { tebal: 2 });
                label(ctx, `naik ${angka(LUAS_BEJANA * naik, 0)} mL`, kanan + 38, Y(kk.H), { ukuran: 12, latar: c.lime });
            }
        } else {
            // Bejana luapan dengan cerat di kanan, dan gelas penampung di lantai
            const yCerat = Y(TINGGI_CERAT);
            lintasan(ctx, [{ x: t.kiri, y: atasBejana }, { x: t.kiri, y: t.dasar }, { x: kanan, y: t.dasar }, { x: kanan, y: yCerat + 3 }], { tebal: 3 });
            garis(ctx, kanan, yCerat - 4, kanan, atasBejana, { tebal: 3 });
            const ujungCerat = kanan + px(3);
            lintasan(ctx, [{ x: kanan, y: yCerat - 4 }, { x: ujungCerat, y: yCerat + px(1) - 4 }], { tebal: 3 });
            lintasan(ctx, [{ x: kanan, y: yCerat + 3 }, { x: ujungCerat, y: yCerat + px(1) + 3 }], { tebal: 3 });

            const kiriP = ujungCerat - px(1);
            const kananP = kiriP + px(LEBAR_PENAMPUNG);
            const hTumpah = tumpahRef.current / LUAS_PENAMPUNG;
            isiFluida(ctx, kiriP, Y(hTumpah), px(LEBAR_PENAMPUNG), px(hTumpah));
            if (hTumpah > 0.01) garis(ctx, kiriP, Y(hTumpah), kananP, Y(hTumpah), { tebal: 2 });
            lintasan(ctx, [{ x: kiriP, y: Y(TINGGI_PENAMPUNG) }, { x: kiriP, y: t.dasar }, { x: kananP, y: t.dasar }, { x: kananP, y: Y(TINGGI_PENAMPUNG) }], { tebal: 2.5 });
            // Skala penampung tiap 25 mL (1 cm)
            for (let mL = 25; mL <= LUAS_PENAMPUNG * (TINGGI_PENAMPUNG - 0.5); mL += 25) {
                const y = Y(mL / LUAS_PENAMPUNG);
                const besar = mL % 50 === 0;
                garis(ctx, kananP - (besar ? 10 : 6), y, kananP, y, { tebal: 1.5 });
                if (besar) label(ctx, angka(mL, 0), kananP + 5, y, { ukuran: 10, tebal: 500, warna: c.redup });
            }
            // Aliran luapan sebentar setelah ada yang tumpah
            if (performance.now() - waktuTumpahRef.current < 450) {
                ctx.save();
                warnaFluida(ctx);
                ctx.globalAlpha = 0.6;
                ctx.fillRect(ujungCerat - 4, yCerat + px(1), 5, Y(hTumpah) - yCerat - px(1));
                ctx.restore();
            }
            label(ctx, `tumpah ${angka(tumpahRef.current, 0)} mL`, kiriP, Y(TINGGI_PENAMPUNG) - 14, { ukuran: 12, latar: c.lime });
        }

        // Gaya pada balok: berat ke bawah, gaya apung ke atas (panjang sebanding; berat paling panjang 70 px)
        const xTengah = xBenda + px(LEBAR_BENDA) / 2;
        const yTengah = atasBenda + px(tinggiBenda) / 2;
        const panjangBerat = Math.max(20, Math.min(70, hPanggung - 8 - yTengah));
        const pxPerN = panjangBerat / Math.max(w, 1e-6);
        const faKini = gayaBerat(rhoF, kk.vCelup);
        panah(ctx, xTengah - 8, yTengah, xTengah - 8, yTengah + w * pxPerN, { tebal: 3 });
        label(ctx, 'w', xTengah - 14, yTengah + w * pxPerN - 4, { rata: 'right', ukuran: 13 });
        if (faKini * pxPerN >= 6) {
            panah(ctx, xTengah + 8, yTengah, xTengah + 8, yTengah - faKini * pxPerN, { warna: c.oranye, tebal: 3 });
            label(ctx, 'Fₐ', xTengah + 14, yTengah - faKini * pxPerN + 4, { ukuran: 13 });
        }

        // Neraca pegas di atas balok. Neraca mengikuti tangan (yGantung); kalau benda terapung, tali kendur.
        const yKait = Y(yGantung + tinggiBenda) - px(3);
        const lebarNeraca = Math.max(22, px(2.6));
        const tinggiNeraca = px(8);
        const xN = xTengah - lebarNeraca / 2;
        const yN = yKait - tinggiNeraca;
        garis(ctx, xTengah, 0, xTengah, yN, { tebal: 2 });
        kotak(ctx, xN, yN, lebarNeraca, tinggiNeraca, { isi: c.krem, tebal: 2.5 });
        // Pegas: memanjang sebanding bacaan neraca
        const Tkini = Math.max(0, w - faKini);
        const panjangPegas = tinggiNeraca * (0.25 + 0.55 * Math.min(1, Tkini / 20));
        const titikPegas = [];
        const lilit = 8;
        for (let i = 0; i <= lilit; i++) {
            titikPegas.push({ x: xTengah + (i === 0 || i === lilit ? 0 : (i % 2 ? -1 : 1) * lebarNeraca * 0.28), y: yN + 4 + (panjangPegas * i) / lilit });
        }
        lintasan(ctx, titikPegas, { tebal: 1.5 });
        bulat(ctx, xTengah, yN + 4 + panjangPegas + 3, 3, { isi: c.oranye, tebal: 1.5 });
        // Tali dari kait ke balok
        if (kk.apung) {
            ctx.save();
            ctx.strokeStyle = c.gelap;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(xTengah, yKait);
            ctx.quadraticCurveTo(xTengah + px(1.5), (yKait + atasBenda) / 2, xTengah, atasBenda);
            ctx.stroke();
            ctx.restore();
        } else {
            garis(ctx, xTengah, yKait, xTengah, atasBenda, { tebal: 1.5 });
        }
        garis(ctx, xTengah - 4, yKait, xTengah + 4, yKait, { tebal: 2 });
        label(ctx, `${angkaTetap(Tkini, 2)} N`, xN - 8, yN + tinggiNeraca / 2, { rata: 'right', ukuran: 13, latar: c.lime });
        if (kk.apung) label(ctx, 'terapung, tali kendur', xN - 8, yN + tinggiNeraca / 2 + 24, { rata: 'right', ukuran: 11, tebal: 600 });

        label(ctx, `${FLUIDA[fluida].nama}, ρ = ${angka(rhoF, 0)} kg/m³`, 10, t.dasar + 12, { ukuran: 11, tebal: 600, warna: c.redup });
    };

    /* ----- Grafik ----- */

    const ambilGrafik = (): OpsiGrafik => {
        const c = warnaSim();
        const kk = setimbang(vCairRef.current, yGantung, tinggiBenda, rhoB, rhoF);
        const xMaks = 250;
        const data = percobaan.filter((p) => grafik === 'dv' || p.nilai.rhoF === rhoF);
        if (grafik === 'dv') {
            const dvKini = mode === 'gelas' ? LUAS_BEJANA * kk.H - v0 : tumpahRef.current;
            return {
                seri: [
                    { nama: 'ΔV = V tercelup', titik: [{ x: 0, y: 0 }, { x: xMaks, y: xMaks }], gaya: 'putus', warna: c.redup, tebal: 2 },
                    { nama: 'catatan', titik: data.map((p) => ({ x: p.nilai.vCelup, y: p.nilai.dv })), gaya: 'titik', warna: c.lime },
                ],
                penanda: [{ x: kk.vCelup, y: dvKini }],
                labelX: 'V tercelup (cm³)', labelY: 'ΔV (mL)',
                xMin: 0, xMaks, yMin: 0, yMaks: 300,
            };
        }
        return {
            seri: [
                { nama: 'teori', titik: [{ x: 0, y: 0 }, { x: xMaks, y: gayaBerat(rhoF, xMaks) }], gaya: 'putus', warna: c.redup, tebal: 2 },
                { nama: 'catatan', titik: data.map((p) => ({ x: p.nilai.vCelup, y: p.nilai.fa })), gaya: 'titik', warna: c.lime },
            ],
            penanda: [{ x: kk.vCelup, y: gayaBerat(rhoF, kk.vCelup) }],
            labelX: 'V tercelup (cm³)', labelY: 'Fₐ (N)',
            xMin: 0, xMaks, yMin: 0, yMaks: 3.5,
        };
    };

    /* ----- Rumus dengan angka saat ini ----- */

    const vbf = msub(mi('V'), mtext('tercelup'));
    const barisRumus: BarisRumus[] = [
        {
            mathml: `${vbf}${mo('=')}${msub(mi('A'), mi('b'))}${mo('·')}${msub(mi('h'), mtext('celup'))}${mo('=')}${mn(LUAS_BENDA)}${mo('·')}${mn(angka(k.celup, 2))}${mo('=')}${mn(angka(k.vCelup, 0))}${mtext('cm³')}`,
            baca: `volume tercelup sama dengan ${LUAS_BENDA} kali ${angka(k.celup, 2)}, yaitu ${angka(k.vCelup, 0)} sentimeter kubik`,
        },
        mode === 'gelas'
            ? {
                mathml: `${mi('ΔV')}${mo('=')}${msub(mi('A'), mtext('gelas'))}${mo('·')}${mi('ΔH')}${mo('=')}${mn(LUAS_BEJANA)}${mo('·')}${mn(angka(naik, 2))}${mo('=')}${mn(angka(dv, 0))}${mtext('mL')}`,
                baca: `volume naik sama dengan ${LUAS_BEJANA} kali ${angka(naik, 2)}, yaitu ${angka(dv, 0)} mililiter`,
            }
            : {
                mathml: `${msub(mi('V'), mtext('tumpah'))}${mo('=')}${mn(angka(dv, 0))}${mtext('mL')}`,
                baca: `volume tumpah ${angka(dv, 0)} mililiter`,
            },
        {
            mathml: `${msub(mi('F'), mi('a'))}${mo('=')}${msub(mi('ρ'), mi('f'))}${mo('·')}${mi('g')}${mo('·')}${vbf}`,
            baca: 'gaya apung sama dengan rho zat cair kali g kali volume tercelup',
        },
        {
            mathml: `${mo('=')}${mn(angka(rhoF, 0))}${mo('·')}${mn(G)}${mo('·')}${mn(angka(k.vCelup, 0))}${mo('×')}${mn('10⁻⁶')}${mo('=')}${mn(angka(fa, 2))}${mtext('N')}`,
            baca: `sama dengan ${angka(rhoF, 0)} kali ${G} kali ${angka(k.vCelup, 0)} kali sepuluh pangkat minus enam, yaitu ${angka(fa, 2)} newton`,
        },
        {
            mathml: `${mi('T')}${mo('=')}${mi('w')}${mo('−')}${msub(mi('F'), mi('a'))}${mo('=')}${mn(angka(w, 2))}${mo('−')}${mn(angka(fa, 2))}${mo('=')}${mn(angka(T, 2))}${mtext('N')}`,
            baca: `bacaan neraca sama dengan berat ${angka(w, 2)} dikurangi gaya apung ${angka(fa, 2)}, yaitu ${angka(T, 2)} newton`,
        },
    ];

    const catatanRumus = k.apung
        ? 'Benda terapung: gaya apung sama dengan berat benda, jadi neraca menunjuk 0 dan tali kendur.'
        : mode === 'luapan'
            ? `Berat zat cair yang tumpah ${angka(beratTumpah, 2)} N. Selama balok hanya diturunkan, nilainya sama dengan gaya apung.`
            : 'Volume zat cair tidak bertambah. Permukaan naik karena tempatnya diisi bagian balok yang tercelup.';

    /* ----- Ringkasan untuk pembaca layar ----- */

    const deskripsi = `${mode === 'gelas' ? 'Gelas ukur' : 'Bejana luapan'} berisi ${FLUIDA[fluida].nama.toLowerCase()}. Balok ${BAHAN[bahan].nama.toLowerCase()} ${angka(vBenda, 0)} sentimeter kubik digantung pada neraca pegas, tercelup ${angka(k.vCelup, 0)} sentimeter kubik${k.apung ? ' dan terapung' : ''}. ${mode === 'gelas' ? `Permukaan naik ${angka(dv, 0)} mililiter.` : `Zat cair tumpah ${angka(dv, 0)} mililiter.`} Gaya apung ${angka(fa, 2)} newton, neraca menunjuk ${angka(T, 2)} newton. Seret di panggung ke atas atau ke bawah untuk menggerakkan balok.`;

    const deskripsiGrafik = grafik === 'dv'
        ? `Grafik volume zat cair yang ${mode === 'gelas' ? 'naik' : 'tumpah'} terhadap volume tercelup. Garis putus ΔV sama dengan V tercelup. Sekarang ${angka(k.vCelup, 0)} sentimeter kubik tercelup, ΔV ${angka(dv, 0)} mililiter.`
        : `Grafik gaya apung terhadap volume tercelup untuk ${FLUIDA[fluida].nama.toLowerCase()}. Garis lurus dari nol dengan kemiringan ρ·g. Sekarang ${angka(fa, 2)} newton.`;

    return (
        <SimShell
            panggung={<Panggung gambar={gambar} deskripsi={deskripsi} onTunjuk={tunjuk} rasio={16 / 11} tinggiMin={340} />}
            kendaliPutar={
                <div className="flex flex-wrap items-center gap-2">
                    <Tombol jenis="utama" onClick={catat}>
                        <IconClipboardPlus size={18} stroke={2.5} aria-hidden="true" />
                        Catat pengukuran
                    </Tombol>
                    <Tombol onClick={isiUlang}>
                        <IconRotate size={18} stroke={2.5} aria-hidden="true" />
                        Angkat balok dan isi ulang
                    </Tombol>
                    <p className="text-xs text-muted basis-full">Seret di panggung ke atas atau ke bawah untuk menurunkan balok, atau pakai slider posisi balok.</p>
                </div>
            }
            bacaan={
                <BarisBacaan>
                    <Bacaan label="Volume balok" nilai={angkaTetap(vBenda, 0)} satuan="cm³" />
                    <Bacaan label="Volume tercelup" nilai={angkaTetap(k.vCelup, 0)} satuan="cm³" sorot="lime" />
                    <Bacaan label={mode === 'gelas' ? 'Zat cair naik (ΔV)' : 'Zat cair tumpah'} nilai={angkaTetap(dv, 0)} satuan="mL" sorot="lime" />
                    <Bacaan label="Berat balok (w)" nilai={angkaTetap(w, 2)} satuan="N" />
                    <Bacaan label="Gaya apung (Fₐ)" nilai={angkaTetap(fa, 2)} satuan="N" />
                    <Bacaan label="Neraca pegas (T)" nilai={angkaTetap(T, 2)} satuan="N" />
                </BarisBacaan>
            }
            pengatur={
                <>
                    <Pilihan
                        label="Wadah"
                        nilai={mode}
                        pilihan={[{ nilai: 'gelas', label: 'Gelas ukur' }, { nilai: 'luapan', label: 'Bejana luapan' }]}
                        onUbah={setMode}
                    />
                    <Slider
                        label="Posisi dasar balok dari dasar wadah" simbol="y" nilai={yGantung} min={Y_MIN} maks={Y_MAKS} langkah={0.1} satuan="cm"
                        onUbah={gerakkan}
                        catatan="Kecilkan untuk menurunkan balok ke zat cair."
                    />
                    {mode === 'gelas' && (
                        <Slider label="Volume zat cair awal" simbol="V₀" nilai={v0} min={500} maks={1500} langkah={50} satuan="mL" onUbah={setV0} catatan="Alas gelas 100 cm², jadi tiap 100 mL setinggi 1 cm." />
                    )}
                    <Pilihan
                        label="Zat cair"
                        nilai={fluida}
                        pilihan={(Object.keys(FLUIDA) as Fluida[]).map((x) => ({ nilai: x, label: `${FLUIDA[x].nama} (${angka(FLUIDA[x].rho, 0)})` }))}
                        onUbah={setFluida}
                    />
                    <Pilihan
                        label="Bahan balok"
                        nilai={bahan}
                        pilihan={(Object.keys(BAHAN) as Bahan[]).map((x) => ({ nilai: x, label: `${BAHAN[x].nama} (${angka(BAHAN[x].rho, 0)})` }))}
                        onUbah={setBahan}
                    />
                    <Slider label="Tinggi balok" simbol="h_b" nilai={tinggiBenda} min={2} maks={10} satuan="cm" onUbah={setTinggiBenda} catatan="Alas balok 5 cm × 5 cm, jadi volumenya 25 × tinggi." />
                </>
            }
            rumus={<RumusHidup baris={barisRumus} catatan={catatanRumus} />}
            grafik={
                <Panel judul="Grafik" ikon={<IconChartDots size={18} stroke={2.5} aria-hidden="true" />}>
                    <div className="mb-3">
                        <Pilihan
                            label="Grafik yang ditampilkan"
                            labelTersembunyi
                            nilai={grafik}
                            pilihan={[{ nilai: 'dv', label: 'ΔV terhadap V tercelup' }, { nilai: 'fa', label: 'Fₐ terhadap V tercelup' }]}
                            onUbah={setGrafik}
                        />
                    </div>
                    <GrafikHidup
                        ambil={ambilGrafik}
                        rasio={1.4}
                        deskripsi={deskripsiGrafik}
                        keterangan={[
                            { nama: grafik === 'dv' ? 'ΔV = V tercelup' : 'Fₐ = ρ·g·V tercelup', warna: warnaSim().redup, putus: true },
                        ]}
                    />
                    <p className="text-xs text-muted mt-2">
                        {grafik === 'dv'
                            ? 'Titik oranye adalah keadaan sekarang, titik lime adalah catatanmu. Semuanya jatuh di garis ΔV = V tercelup.'
                            : 'Hanya catatan dengan zat cair yang sedang dipilih yang ditampilkan. Zat cair yang lebih rapat membuat garisnya lebih curam.'}
                        {mode === 'luapan' && ' Di bejana luapan, zat cair yang sudah tumpah tidak kembali walau balok diangkat. Isi ulang sebelum mengukur lagi.'}
                    </p>
                </Panel>
            }
            selidiki={
                <SelidikiHubungan
                    bebas={BEBAS}
                    terikat={TERIKAT}
                    percobaan={percobaan}
                    onHapus={() => setPercobaan([])}
                    ajakan="Turunkan balok sedikit demi sedikit dan tekan Catat pengukuran tiap kali. Lalu ganti zat cair atau bahan balok dan ulangi."
                />
            }
            tantangan={<Tantangan daftar={TANTANGAN} selesai={selesai} />}
        />
    );
}
