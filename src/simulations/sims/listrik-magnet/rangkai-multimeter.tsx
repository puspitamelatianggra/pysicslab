/* ============================================================
   SIMULASI: Merangkai Listrik dan Multimeter Analog (Bab 2-2)
   ============================================================
   Susunan file mengikuti gerak-parabola.tsx:
   1. Tetapan dan fungsi fisika murni (tanpa React), supaya mudah diperiksa.
   2. Komponen: state papan dan multimeter → hasil hitung → jarum (useRef + useSimLoop)
      → seret/ketuk di panggung → gambar → <SimShell>.

   Siswa merangkai sendiri di papan bertitik memakai simbol komponen:
   kabel, baterai, resistor, lampu, dan sakelar. Lalu mengukur dengan multimeter analog:
   - DCV (voltmeter): probe dipasang paralel di kedua ujung komponen
   - DCA (amperemeter): rangkaian diputus dulu, multimeter dipasang seri di celahnya
   - Ω (ohmmeter): rangkaian tanpa tegangan, jarum dinolkan dulu dengan pengatur 0Ω ADJ

   Hubungan yang harus bisa ditemukan siswa:
   - arus hanya mengalir pada rangkaian tertutup
   - ggl baterai naik → arus naik sebanding (hambatan tetap); hambatan naik → arus turun (V = I · R)
   - membaca jarum: nilai = angka skala ÷ skala penuh × batas ukur; skala Ω dibaca × pengali
   - batas ukur terlalu kecil membuat jarum mentok, terlalu besar membuat bacaan kurang teliti
   - probe terbalik membuat jarum DC menyimpang ke kiri

   Model rangkaian: analisis simpul (nodal). Kabel dan sakelar tertutup = hambatan 0,01 Ω,
   baterai = ggl dengan hambatan dalam 0,5 Ω, lampu = 60 Ω (6 V 0,6 W) dan putus kalau dayanya
   lebih dari 1,5 W. Multimeter ikut dihitung sebagai bagian rangkaian:
   voltmeter 20 kΩ/V, amperemeter dengan tegangan jatuh 0,25 V pada skala penuh,
   ohmmeter berbaterai 1,5 V dengan angka tengah skala 20 (× pengali).
   ============================================================ */

import { IconClipboardPlus, IconEraser, IconPlugConnectedX, IconPointer, IconReplace, IconTrash } from '@tabler/icons-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    angka, angkaTetap, bulat, Ctx, garis, gerakDikurangi, jepit, kotak, label, uraiAngka, useSimLoop, warnaSim,
} from '../../engine';
import {
    Bacaan, BarisBacaan, BarisRumus, Besaran, JenisTunjuk, mfrac, mi, mn, mo, mtext, Panggung, Percobaan,
    PeriksaBacaan, Pilihan, RumusHidup, Sakelar, SelidikiHubungan, SimShell, Slider, Tantangan, Tombol,
    UmpanBalik, useTantangan,
} from '../../ui';

/* ---------- 1. Fisika ---------- */

export const KOLOM = 6;
export const BARIS = 4;
const N_TITIK = KOLOM * BARIS;

export const R_KABEL = 0.01;   // Ω, kabel dan sakelar tertutup
export const R_DALAM = 0.5;    // Ω, hambatan dalam baterai
export const R_LAMPU = 60;     // Ω, lampu 6 V 0,6 W
export const DAYA_LAMPU = 0.6; // W, daya pengenal lampu
export const DAYA_PUTUS = 1.5; // W, lampu putus di atas daya ini
const ARUS_KORSLETING = 2;     // A

// Multimeter analog
export const KEPEKAAN_V = 20000; // Ω/V, hambatan dalam voltmeter
export const TEGANGAN_A = 0.25;  // V, tegangan jatuh amperemeter saat jarum penuh
export const BATERAI_OHM = 1.5;  // V, baterai di dalam multimeter
export const TENGAH_OHM = 20;    // angka di tengah skala Ω
const SUDUT_SKALA = (48 * Math.PI) / 180; // jarum bergerak ±48° dari tegak

/** Satu cabang rangkaian: konduktansi g antara simpul a dan b, plus sumber arus j yang masuk ke a dan keluar dari b. */
export interface Elemen { a: number; b: number; g: number; j: number }

/**
 * Tegangan tiap simpul dari analisis simpul: G · V = I.
 * Tiap simpul diberi kebocoran sangat kecil ke tanah supaya bagian yang tidak tersambung tetap terdefinisi.
 */
export function teganganSimpul(n: number, elemen: Elemen[]): Float64Array {
    const G = Array.from({ length: n }, () => new Float64Array(n));
    const I = new Float64Array(n);
    for (let i = 0; i < n; i++) G[i][i] += 1e-9;
    for (const e of elemen) {
        if (e.a === e.b) continue;
        G[e.a][e.a] += e.g;
        G[e.b][e.b] += e.g;
        G[e.a][e.b] -= e.g;
        G[e.b][e.a] -= e.g;
        I[e.a] += e.j;
        I[e.b] -= e.j;
    }
    // Eliminasi Gauss dengan pivot sebagian
    for (let k = 0; k < n; k++) {
        let p = k;
        for (let i = k + 1; i < n; i++) if (Math.abs(G[i][k]) > Math.abs(G[p][k])) p = i;
        [G[k], G[p]] = [G[p], G[k]];
        [I[k], I[p]] = [I[p], I[k]];
        for (let i = k + 1; i < n; i++) {
            const f = G[i][k] / G[k][k];
            if (f === 0) continue;
            for (let j = k; j < n; j++) G[i][j] -= f * G[k][j];
            I[i] -= f * I[k];
        }
    }
    const V = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
        let s = I[i];
        for (let j = i + 1; j < n; j++) s -= G[i][j] * V[j];
        V[i] = s / G[i][i];
    }
    return V;
}

/** Arus dari a ke b melalui elemen. */
export function arusElemen(e: Elemen, V: Float64Array): number {
    return e.g * (V[e.a] - V[e.b]) - e.j;
}

/** Simpangan jarum ohmmeter (0 = ∞ di kiri, 1 = 0 Ω di kanan) untuk hambatan R pada pengali k. */
export function simpanganOhm(R: number, k: number): number {
    const rDalam = TENGAH_OHM * k;
    return rDalam / (rDalam + R);
}

/** Kebalikannya: hambatan yang ditunjuk jarum (Ω). */
export function ohmDariSimpangan(d: number, k: number): number {
    return d <= 1e-6 ? Infinity : TENGAH_OHM * k * (1 / d - 1);
}

/* ---------- Komponen di papan ---------- */

export type Jenis = 'kabel' | 'baterai' | 'resistor' | 'lampu' | 'sakelar';

export interface Komp {
    jenis: Jenis;
    nilai: number;       // V untuk baterai, Ω untuk resistor
    plusDiA?: boolean;   // baterai: kutub + di ujung pertama (kiri atau atas)
    tertutup?: boolean;  // sakelar
    putus?: boolean;     // lampu
}

/** Sisi antara dua titik bertetangga. Kunci "h2_1" = mendatar dari (2,1) ke (3,1); "v2_1" = tegak dari (2,1) ke (2,2). */
interface Sisi { kunci: string; na: number; nb: number; c: number; r: number; tegak: boolean }

const titik = (c: number, r: number) => r * KOLOM + c;

const DAFTAR_SISI: Sisi[] = (() => {
    const s: Sisi[] = [];
    for (let r = 0; r < BARIS; r++) {
        for (let c = 0; c < KOLOM; c++) {
            if (c < KOLOM - 1) s.push({ kunci: `h${c}_${r}`, na: titik(c, r), nb: titik(c + 1, r), c, r, tegak: false });
            if (r < BARIS - 1) s.push({ kunci: `v${c}_${r}`, na: titik(c, r), nb: titik(c, r + 1), c, r, tegak: true });
        }
    }
    return s;
})();
const SISI = Object.fromEntries(DAFTAR_SISI.map((s) => [s.kunci, s])) as Record<string, Sisi>;

/** Elemen rangkaian dari isi papan (tanpa multimeter). */
function elemenPapan(papan: Record<string, Komp>): { kunci: string; e: Elemen; balik: boolean }[] {
    const hasil: { kunci: string; e: Elemen; balik: boolean }[] = [];
    for (const [kunci, k] of Object.entries(papan)) {
        const s = SISI[kunci];
        if (!s) continue;
        if (k.jenis === 'kabel' || (k.jenis === 'sakelar' && k.tertutup)) {
            hasil.push({ kunci, e: { a: s.na, b: s.nb, g: 1 / R_KABEL, j: 0 }, balik: false });
        } else if (k.jenis === 'resistor') {
            hasil.push({ kunci, e: { a: s.na, b: s.nb, g: 1 / k.nilai, j: 0 }, balik: false });
        } else if (k.jenis === 'lampu' && !k.putus) {
            hasil.push({ kunci, e: { a: s.na, b: s.nb, g: 1 / R_LAMPU, j: 0 }, balik: false });
        } else if (k.jenis === 'baterai') {
            // Elemen baterai selalu ditulis dari kutub + ke kutub −
            const plus = k.plusDiA ? s.na : s.nb;
            const minus = k.plusDiA ? s.nb : s.na;
            hasil.push({ kunci, e: { a: plus, b: minus, g: 1 / R_DALAM, j: k.nilai / R_DALAM }, balik: !k.plusDiA });
        }
    }
    return hasil;
}

/* ---------- Multimeter ---------- */

export type Setelan = 'off' | 'v250' | 'v50' | 'v10' | 'v2.5' | 'a2.5' | 'a0.25' | 'a0.025' | 'r1k' | 'r100' | 'r10' | 'r1';

interface InfoSetelan {
    jenis: 'off' | 'V' | 'A' | 'R';
    batas: number;      // V, A, atau pengali Ω
    label: string;      // untuk tombol di panel
    kenop: string;      // tulisan di sekeliling kenop
    sudut: number;      // posisi di sekeliling kenop (derajat, searah jarum jam dari kanan)
    skala?: 10 | 50 | 250; // baris angka yang dibaca untuk DCV/DCA
}

export const SETELAN: Record<Setelan, InfoSetelan> = {
    'off': { jenis: 'off', batas: 0, label: 'OFF', kenop: 'OFF', sudut: -90 },
    'v250': { jenis: 'V', batas: 250, label: 'DCV 250', kenop: '250V', sudut: -60, skala: 250 },
    'v50': { jenis: 'V', batas: 50, label: 'DCV 50', kenop: '50V', sudut: -30, skala: 50 },
    'v10': { jenis: 'V', batas: 10, label: 'DCV 10', kenop: '10V', sudut: 0, skala: 10 },
    'v2.5': { jenis: 'V', batas: 2.5, label: 'DCV 2,5', kenop: '2,5V', sudut: 30, skala: 250 },
    'a2.5': { jenis: 'A', batas: 2.5, label: 'DCA 2,5 A', kenop: '2,5A', sudut: 60, skala: 250 },
    'a0.25': { jenis: 'A', batas: 0.25, label: 'DCA 250 mA', kenop: '250mA', sudut: 90, skala: 250 },
    'a0.025': { jenis: 'A', batas: 0.025, label: 'DCA 25 mA', kenop: '25mA', sudut: 120, skala: 250 },
    'r1k': { jenis: 'R', batas: 1000, label: 'Ω ×1k', kenop: '×1k', sudut: 150 },
    'r100': { jenis: 'R', batas: 100, label: 'Ω ×100', kenop: '×100', sudut: 180 },
    'r10': { jenis: 'R', batas: 10, label: 'Ω ×10', kenop: '×10', sudut: 210 },
    'r1': { jenis: 'R', batas: 1, label: 'Ω ×1', kenop: '×1', sudut: 240 },
};
const URUTAN_SETELAN = Object.keys(SETELAN) as Setelan[];
const SETELAN_OHM: Setelan[] = ['r1', 'r10', 'r100', 'r1k'];

/** Satuan yang dipakai untuk menuliskan hasil bacaan. */
function satuanTampil(s: InfoSetelan): string {
    if (s.jenis === 'V') return 'V';
    if (s.jenis === 'A') return s.batas < 1 ? 'mA' : 'A';
    return 'Ω';
}

/** Batas ukur dalam satuan tampil (mA untuk batas di bawah 1 A). */
function batasTampil(s: InfoSetelan): number {
    return s.jenis === 'A' && s.batas < 1 ? s.batas * 1000 : s.batas;
}

/** Elemen multimeter di antara probe + (a) dan probe COM (b). */
function elemenMeter(s: InfoSetelan, plus: number, com: number, sekringPutus: boolean): Elemen | null {
    if (s.jenis === 'V') return { a: plus, b: com, g: 1 / (KEPEKAAN_V * s.batas), j: 0 };
    if (s.jenis === 'A') return sekringPutus ? null : { a: plus, b: com, g: s.batas / TEGANGAN_A, j: 0 };
    if (s.jenis === 'R') {
        // Pada multimeter analog, probe COM tersambung ke kutub + baterai di dalamnya
        const rDalam = TENGAH_OHM * s.batas;
        return { a: com, b: plus, g: 1 / rDalam, j: BATERAI_OHM / rDalam };
    }
    return null;
}

export interface Hasil {
    arusSisi: Record<string, number>;   // arus dari ujung pertama ke ujung kedua tiap sisi (A)
    dayaLampu: Record<string, number>;  // W
    arusBateraiMaks: number;            // A
    d: number;                          // simpangan jarum, 0 sampai 1 = skala penuh (boleh negatif atau > 1)
    arusMeter: number;                  // A, arus yang melewati multimeter
    bertegangan: boolean;               // ada tegangan di antara probe saat mode Ω
    dIdealOhm: number;                  // simpangan Ω kalau jarum sudah dinolkan dengan tepat
}

/** Seluruh rangkaian, termasuk multimeter. `z` = faktor penolan ohm (1 = tepat). */
export function hitungRangkaian(
    papan: Record<string, Komp>, plus: number | null, com: number | null, setelan: Setelan, z: number, sekringPutus: boolean,
): Hasil {
    const s = SETELAN[setelan];
    const dasar = elemenPapan(papan);
    const meter = plus !== null && com !== null ? elemenMeter(s, plus, com, sekringPutus) : null;
    const semua = dasar.map((x) => x.e);
    if (meter) semua.push(meter);
    const V = teganganSimpul(N_TITIK, semua);

    const arusSisi: Record<string, number> = {};
    const dayaLampu: Record<string, number> = {};
    let arusBateraiMaks = 0;
    for (const x of dasar) {
        const i = arusElemen(x.e, V);
        const k = papan[x.kunci];
        if (k.jenis === 'baterai') {
            arusBateraiMaks = Math.max(arusBateraiMaks, Math.abs(i));
            // Elemen baterai ditulis dari + ke −, sedangkan arah sisi selalu dari ujung pertama ke ujung kedua
            arusSisi[x.kunci] = x.balik ? -i : i;
        } else {
            arusSisi[x.kunci] = i;
        }
        if (k.jenis === 'lampu') dayaLampu[x.kunci] = i * i * R_LAMPU;
    }

    let d = 0;
    let arusMeter = 0;
    let bertegangan = false;
    let dIdealOhm = 0;
    if (meter && plus !== null && com !== null) {
        const iM = arusElemen(meter, V);
        if (s.jenis === 'V') {
            arusMeter = iM;
            d = (V[plus] - V[com]) / s.batas;
        } else if (s.jenis === 'A') {
            arusMeter = iM;
            d = iM / s.batas;
        } else if (s.jenis === 'R') {
            const iKeluar = -iM; // arus keluar dari probe COM ke rangkaian
            arusMeter = iKeluar;
            dIdealOhm = (iKeluar * TENGAH_OHM * s.batas) / BATERAI_OHM;
            d = z * dIdealOhm;
            // Ohmmeter hanya benar kalau rangkaian tidak bertegangan
            const Vtanpa = teganganSimpul(N_TITIK, dasar.map((x) => x.e));
            const ada = dasar.some((x) => papan[x.kunci].jenis === 'baterai' && Math.abs(arusElemen(x.e, Vtanpa)) > 1e-6);
            bertegangan = ada || Math.abs(Vtanpa[plus] - Vtanpa[com]) > 0.01;
        }
    }
    return { arusSisi, dayaLampu, arusBateraiMaks, d, arusMeter, bertegangan, dIdealOhm };
}

/* ---------- Rangkaian contoh ---------- */

type Contoh = 'kosong' | 'satu' | 'seri' | 'paralel' | 'hambatan';

const K = (jenis: Jenis, lain: Partial<Komp> = {}): Komp => ({ jenis, nilai: 0, ...lain });
const bingkai: Record<string, Komp> = {
    h1_0: K('kabel'), h3_0: K('kabel'), v4_0: K('kabel'), v4_1: K('kabel'),
    h3_2: K('kabel'), h2_2: K('sakelar', { tertutup: true }), h1_2: K('kabel'),
    v1_0: K('kabel'), v1_1: K('baterai', { nilai: 6, plusDiA: true }),
};

const CONTOH: Record<Contoh, { nama: string; isi: Record<string, Komp> }> = {
    kosong: { nama: 'Papan kosong', isi: {} },
    satu: { nama: 'Satu lampu', isi: { ...bingkai, h2_0: K('lampu') } },
    seri: { nama: 'Dua lampu seri', isi: { ...bingkai, h2_0: K('lampu'), h3_0: K('lampu') } },
    paralel: {
        nama: 'Dua lampu paralel',
        isi: { ...bingkai, h2_0: K('lampu'), h1_1: K('kabel'), h2_1: K('lampu'), h3_1: K('kabel') },
    },
    hambatan: {
        nama: 'Resistor tanpa baterai',
        isi: { h1_1: K('resistor', { nilai: 220 }), h3_1: K('resistor', { nilai: 47 }), h2_3: K('resistor', { nilai: 1000 }) },
    },
};

const salinPapan = (isi: Record<string, Komp>) => Object.fromEntries(Object.entries(isi).map(([k, v]) => [k, { ...v }]));

/* ---------- 2. Komponen ---------- */

type Alat = Jenis | 'ubah' | 'hapus';
type Probe = 'plus' | 'com';

const NILAI_BATERAI = [1.5, 3, 4.5, 6, 9];
const NILAI_RESISTOR = [10, 47, 100, 220, 470, 1000];
const NAMA_JENIS: Record<Jenis, string> = { kabel: 'Kabel', baterai: 'Baterai', resistor: 'Resistor', lampu: 'Lampu', sakelar: 'Sakelar' };

const BEBAS: Besaran[] = [
    { id: 'eps', label: 'jumlah ggl baterai', simbol: 'ε', satuan: 'V', desimal: 1 },
    { id: 'R', label: 'jumlah hambatan resistor dan lampu', simbol: 'R', satuan: 'Ω', desimal: 0 },
];

const TERIKAT: Besaran[] = [
    { id: 'bacaan', label: 'hasil bacaan multimeter', simbol: 'bacaan', satuan: 'V atau mA', desimal: 2 },
];

const TANTANGAN = [
    { id: 'nyala', teks: 'Rangkai sendiri baterai, kabel, dan lampu sampai lampu menyala terang.' },
    { id: 'tegangan', teks: 'Ukur tegangan di kedua ujung sebuah lampu dengan mode DCV, lalu periksa bacaanmu.' },
    { id: 'arus', teks: 'Ukur arus yang mengalir ke lampu: lepas satu kabel, pasang multimeter mode DCA di celahnya, lalu periksa bacaanmu.' },
    { id: 'hambatan', teks: 'Ukur hambatan sebuah resistor dengan mode Ω. Jangan lupa menolkan jarum dulu.' },
];

interface Titik { x: number; y: number }
interface Kotak { x: number; y: number; w: number; h: number }

/** Tata letak panggung, dipakai saat menggambar dan saat diketuk atau diseret. */
interface Tata {
    s: number; ox: number; oy: number; // jarak antartitik dan titik (0,0) papan
    papan: Kotak; meter: Kotak; muka: Kotak;
    poros: Titik; ra: number;          // poros jarum dan jari-jari skala Ω
    kenop: Titik; rk: number; rlx: number; rly: number;
    nol: Titik; rNol: number;
    jack: Record<Probe, Titik>;
    istirahat: Record<Probe, Titik>;
}

function hitungTata(w: number, h: number): Tata {
    const samping = w >= 620;
    const papan: Kotak = samping ? { x: 8, y: 8, w: w * 0.58 - 16, h: h - 16 } : { x: 8, y: 8, w: w - 16, h: h * 0.4 };
    const meter: Kotak = samping ? { x: w * 0.6 + 12, y: 8, w: w * 0.4 - 20, h: h - 16 } : { x: 8, y: h * 0.46, w: w - 16, h: h * 0.54 - 8 };
    const s = Math.min((papan.w - 40) / (KOLOM - 1), (papan.h - 44) / (BARIS - 1));
    const ox = papan.x + (papan.w - s * (KOLOM - 1)) / 2;
    const oy = papan.y + (papan.h - s * (BARIS - 1)) / 2;

    // Di layar sempit muka meter diberi porsi lebih besar supaya angka skalanya tetap terbaca
    const muka: Kotak = { x: meter.x + 10, y: meter.y + 10, w: meter.w - 20, h: meter.h * (samping ? 0.52 : 0.58) };
    const poros = { x: muka.x + muka.w / 2, y: muka.y + muka.h - 10 };
    const ra = Math.min(muka.h - 34, (muka.w / 2 - 26) / Math.sin(SUDUT_SKALA));

    const atasBawah = muka.y + muka.h + 6;
    const tinggiBawah = meter.y + meter.h - 6 - atasBawah;
    const kenop = { x: meter.x + meter.w / 2, y: atasBawah + tinggiBawah / 2 };
    const rk = jepit(tinggiBawah * 0.2, 14, 30);
    const rlx = rk + 34;
    const rly = rk + 16;
    const nol = { x: meter.x + meter.w * 0.13, y: kenop.y - tinggiBawah * 0.12 };
    const rNol = Math.max(7, rk * 0.45);
    const xJack = meter.x + meter.w * 0.87;
    const jack = { plus: { x: xJack, y: kenop.y - 16 }, com: { x: xJack, y: kenop.y + 18 } };
    const istirahat = samping
        ? { plus: { x: meter.x - 12, y: kenop.y - 10 }, com: { x: meter.x - 12, y: kenop.y + 26 } }
        : { plus: { x: meter.x + 26, y: meter.y - 16 }, com: { x: meter.x + 62, y: meter.y - 16 } };
    return { s, ox, oy, papan, meter, muka, poros, ra, kenop, rk, rlx, rly, nol, rNol, jack, istirahat };
}

const posTitik = (t: Tata, n: number): Titik => ({ x: t.ox + (n % KOLOM) * t.s, y: t.oy + Math.floor(n / KOLOM) * t.s });

/** Titik di jarum pada simpangan d dan jari-jari r. */
const titikSkala = (t: Tata, d: number, r: number): Titik => {
    const phi = -SUDUT_SKALA + 2 * SUDUT_SKALA * d;
    return { x: t.poros.x + r * Math.sin(phi), y: t.poros.y - r * Math.cos(phi) };
};

export default function RangkaiMultimeter() {
    const [papan, setPapan] = useState<Record<string, Komp>>(() => salinPapan(CONTOH.satu.isi));
    const [contoh, setContoh] = useState<Contoh>('satu');
    const [alat, setAlat] = useState<Alat>('kabel');
    const [terpilih, setTerpilih] = useState<string | null>(null);
    const [probe, setProbe] = useState<Record<Probe, number | null>>({ plus: null, com: null });
    const [setelan, setSetelan] = useState<Setelan>('off');
    const [atur0, setAtur0] = useState(0); // putaran pengatur 0Ω ADJ (%)
    // Tiap batas ukur Ω punya kesalahan nol sendiri, jadi harus dinolkan lagi setiap kali pindah
    const [galatNol] = useState<Record<string, number>>(() => Object.fromEntries(
        SETELAN_OHM.map((x) => [x, (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 7)]),
    ));
    const [sekringPutus, setSekringPutus] = useState(false);
    const [tampilCara, setTampilCara] = useState(false);
    const [tampilArus, setTampilArus] = useState(true);
    const [jawaban, setJawaban] = useState('');
    const [umpan, setUmpan] = useState<UmpanBalik | null>(null);
    const [percobaan, setPercobaan] = useState<Percobaan[]>([]);
    const [selesai, tandai] = useTantangan();

    const tataRef = useRef<Tata | null>(null);
    const seretRef = useRef<{ probe: Probe; x: number; y: number } | null>(null);

    const info = SETELAN[setelan];
    const z = info.jenis === 'R' ? 1 + (galatNol[setelan] + atur0) / 100 : 1;
    const hasil = useMemo(
        () => hitungRangkaian(papan, probe.plus, probe.com, setelan, z, sekringPutus),
        [papan, probe.plus, probe.com, setelan, z, sekringPutus],
    );
    const korsleting = hasil.arusBateraiMaks > ARUS_KORSLETING;
    const probeTerpasang = probe.plus !== null && probe.com !== null;

    /* ----- Lampu putus dan sekring putus ----- */

    useEffect(() => {
        const putusBaru = Object.entries(hasil.dayaLampu).filter(([k, p]) => p > DAYA_PUTUS && !papan[k]?.putus).map(([k]) => k);
        if (putusBaru.length > 0) {
            setPapan((lama) => {
                const baru = { ...lama };
                for (const k of putusBaru) baru[k] = { ...baru[k], putus: true };
                return baru;
            });
        }
        if (info.jenis === 'A' && Math.abs(hasil.arusMeter) > Math.max(4 * info.batas, 3)) setSekringPutus(true);
    }, [hasil, papan, info]);

    /* ----- Jarum dan titik arus (bergerak tiap langkah) ----- */

    const dTarget = info.jenis === 'off' ? 0 : jepit(hasil.d, -0.06, 1.06);
    const jarumRef = useRef({ d: 0, v: 0 });
    const targetRef = useRef(dTarget);
    targetRef.current = dTarget;
    const geserArusRef = useRef<Record<string, number>>({});
    const arusRef = useRef(hasil.arusSisi);
    arusRef.current = hasil.arusSisi;
    const diamRef = useRef(gerakDikurangi());

    const loop = useSimLoop((dt) => {
        const j = jarumRef.current;
        if (diamRef.current) {
            j.d = targetRef.current;
            j.v = 0;
            return;
        }
        const a = -70 * (j.d - targetRef.current) - 9 * j.v;
        j.v += a * dt;
        j.d += j.v * dt;
        if (j.d < -0.08 || j.d > 1.08) {
            j.d = jepit(j.d, -0.08, 1.08);
            j.v = 0;
        }
        // Titik arus bergerak searah arus konvensional; makin besar arus, makin cepat (skala logaritma)
        for (const [k, i] of Object.entries(arusRef.current)) {
            if (Math.abs(i) < 1e-4) continue;
            const laju = jepit(18 * Math.log10(1 + Math.abs(i) * 1000), 6, 80);
            geserArusRef.current[k] = ((geserArusRef.current[k] ?? 0) + Math.sign(i) * laju * dt + 1400) % 14;
        }
    });

    useEffect(() => {
        loop.mainkan();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /* ----- Aksi papan ----- */

    const pasang = (kunci: string) => {
        const ada = papan[kunci];
        if (alat === 'hapus') {
            if (!ada) return;
            setPapan(({ [kunci]: _, ...sisa }) => sisa);
            if (terpilih === kunci) setTerpilih(null);
            return;
        }
        if (alat === 'ubah') {
            if (!ada) return;
            setTerpilih(kunci);
            if (ada.jenis === 'sakelar') setPapan((p) => ({ ...p, [kunci]: { ...ada, tertutup: !ada.tertutup } }));
            return;
        }
        if (ada && ada.jenis === alat) {
            setTerpilih(kunci);
            return;
        }
        const baru: Komp = alat === 'baterai' ? K('baterai', { nilai: 3, plusDiA: true })
            : alat === 'resistor' ? K('resistor', { nilai: 100 })
                : alat === 'sakelar' ? K('sakelar', { tertutup: false })
                    : K(alat);
        setPapan((p) => ({ ...p, [kunci]: baru }));
        setTerpilih(kunci);
    };

    const ubahTerpilih = (ubah: Partial<Komp>) => {
        if (!terpilih) return;
        setPapan((p) => (p[terpilih] ? { ...p, [terpilih]: { ...p[terpilih], ...ubah } } : p));
    };

    const pilihContoh = (c: Contoh) => {
        setContoh(c);
        setPapan(salinPapan(CONTOH[c].isi));
        setTerpilih(null);
    };

    const gantiSetelan = (s: Setelan) => {
        setSetelan(s);
        setUmpan(null);
    };

    /* ----- Periksa bacaan ----- */

    const periksa = () => {
        if (info.jenis === 'off') {
            setUmpan({ jenis: 'info', teks: 'Putar sakelar pemilih ke salah satu batas ukur dulu.' });
            return;
        }
        if (!probeTerpasang) {
            setUmpan({ jenis: 'info', teks: 'Pasang kedua probe ke titik rangkaian dulu. Seret ujung probe ke titik di papan.' });
            return;
        }
        if (info.jenis === 'A' && sekringPutus) {
            setUmpan({ jenis: 'salah', teks: 'Sekring multimeter putus, jarum tidak bisa bergerak. Ganti sekring, lalu pasang amperemeter seri, bukan paralel.' });
            return;
        }
        const x = uraiAngka(jawaban);
        if (x === null) {
            setUmpan({ jenis: 'info', teks: 'Tulis hasil bacaanmu dalam angka dulu.' });
            return;
        }
        const d = hasil.d;

        if (info.jenis === 'R') {
            if (hasil.bertegangan) {
                setUmpan({ jenis: 'salah', teks: 'Rangkaian masih bertegangan. Ohmmeter hanya boleh dipakai saat baterai dilepas atau sakelar dibuka.' });
                return;
            }
            const k = info.batas;
            const dIdeal = hasil.dIdealOhm;
            if (dIdeal < 0.02) {
                setUmpan({ jenis: 'salah', teks: 'Jarum hampir tidak bergerak: hambatannya sangat besar atau probe tidak tersambung lewat komponen. Coba pengali yang lebih besar.' });
                return;
            }
            const cocok = (r: number) => Math.abs(simpanganOhm(r, k) - dIdeal) <= 0.015;
            if (cocok(x)) {
                const kurangTeliti = dIdeal < 0.1 || dIdeal > 0.9;
                setUmpan({
                    jenis: 'benar',
                    teks: `Tepat, hambatannya sekitar ${angka(ohmDariSimpangan(dIdeal, k), 0)} Ω.${kurangTeliti ? ' Jarum dekat ujung skala; pengali lain membuat jarum lebih dekat ke tengah dan bacaan lebih teliti.' : ''}`,
                });
                const s = sisiAntaraProbe();
                if (Math.abs(z - 1) <= 0.02 && s && papan[s]?.jenis === 'resistor') tandai('hambatan');
                return;
            }
            if (Math.abs(z - 1) > 0.02 && Math.abs(simpanganOhm(x, k) - d) <= 0.015) {
                setUmpan({ jenis: 'salah', teks: 'Bacaanmu cocok dengan jarum, tetapi jarum belum dinolkan. Tempelkan kedua probe di titik yang sama, lalu putar pengatur 0Ω ADJ sampai jarum tepat di 0 Ω.' });
            } else if (k > 1 && cocok(x * k)) {
                setUmpan({ jenis: 'salah', teks: `Angka skalanya sudah benar. Kalikan dengan pengali ×${k === 1000 ? '1k (1.000)' : k}.` });
            } else {
                setUmpan({ jenis: 'salah', teks: 'Belum tepat. Skala Ω ada di baris paling atas dan dibaca dari kanan (0) ke kiri (∞). Jarak antarangkanya tidak sama.' });
            }
            return;
        }

        // DCV dan DCA
        if (d < -0.01) {
            setUmpan({ jenis: 'salah', teks: 'Jarum menyimpang ke kiri: probe terbalik. Probe + harus di sisi yang potensialnya lebih tinggi (ke arah kutub + baterai).' });
            return;
        }
        if (d > 1.02) {
            setUmpan({ jenis: 'salah', teks: 'Jarum mentok di kanan: nilainya melebihi batas ukur. Pindah ke batas ukur yang lebih besar.' });
            return;
        }
        const penuh = batasTampil(info);
        const nilai = d * penuh;
        const tol = 0.012 * penuh;
        if (Math.abs(x - nilai) <= tol) {
            setUmpan({
                jenis: 'benar',
                teks: `Tepat, ${angka(nilai, nilai < 10 ? 2 : 1)} ${satuanTampil(info)}.${d < 0.1 ? ' Tetapi jarum hanya bergerak sedikit; batas ukur yang lebih kecil memberi bacaan lebih teliti.' : ''}`,
            });
            const s = sisiAntaraProbe();
            if (info.jenis === 'V' && s && papan[s]?.jenis === 'lampu') tandai('tegangan');
            if (info.jenis === 'A' && Math.abs(hasil.arusMeter) > 1e-4) tandai('arus');
            return;
        }
        const baris = info.skala ?? 10;
        if (baris !== penuh && Math.abs(x - d * baris) <= 0.012 * baris) {
            setUmpan({ jenis: 'salah', teks: `Itu angka di skala 0–${baris}. Batas ukurnya ${angka(penuh, 3)} ${satuanTampil(info)}, jadi kalikan dengan ${angka(penuh, 3)}/${baris}.` });
        } else {
            setUmpan({ jenis: 'salah', teks: `Belum tepat. Baca angka di skala 0–${baris}, lalu ubah ke batas ukur ${angka(penuh, 3)} ${satuanTampil(info)}.` });
        }
    };

    /** Sisi papan yang tepat berada di antara kedua probe (kalau ada). */
    const sisiAntaraProbe = (): string | null => {
        if (!probeTerpasang) return null;
        const s = DAFTAR_SISI.find((x) => (x.na === probe.plus && x.nb === probe.com) || (x.na === probe.com && x.nb === probe.plus));
        return s ? s.kunci : null;
    };

    /* ----- Catat untuk Selidiki hubungan ----- */

    const jumlahGgl = Object.values(papan).filter((k) => k.jenis === 'baterai').reduce((a, k) => a + k.nilai, 0);
    const jumlahR = Object.values(papan).reduce((a, k) => a + (k.jenis === 'resistor' ? k.nilai : k.jenis === 'lampu' && !k.putus ? R_LAMPU : 0), 0);
    const bisaCatat = (info.jenis === 'V' || info.jenis === 'A') && probeTerpasang && !(info.jenis === 'A' && sekringPutus);
    const catat = () => {
        if (!bisaCatat) return;
        const bacaan = info.jenis === 'V' ? hasil.d * info.batas : hasil.d * info.batas * 1000;
        setPercobaan((p) => [...p, { nilai: { eps: jumlahGgl, R: jumlahR, bacaan, mode: info.jenis === 'V' ? 0 : 1 } }]);
    };

    /* ----- Periksa tantangan ----- */

    useEffect(() => {
        if (Object.values(hasil.dayaLampu).some((p) => p >= DAYA_LAMPU * 0.5)) tandai('nyala');
    });

    /* ----- Ketuk dan seret di panggung ----- */

    const posProbe = (t: Tata, p: Probe): Titik => {
        const s = seretRef.current;
        if (s && s.probe === p) return { x: s.x, y: s.y };
        const n = probe[p];
        if (n === null) return t.istirahat[p];
        const q = posTitik(t, n);
        return { x: q.x + (p === 'plus' ? -9 : 9), y: q.y - 12 };
    };

    const tunjuk = (jenis: JenisTunjuk, px: number, py: number) => {
        const t = tataRef.current;
        if (!t) return;
        const s = seretRef.current;
        if (jenis === 'gerak') {
            if (s) {
                s.x = px;
                s.y = py;
            }
            return;
        }
        if (jenis === 'lepas') {
            if (!s) return;
            // Tempelkan ke titik terdekat, atau kembalikan ke samping multimeter
            let terdekat: number | null = null;
            let jarak = Math.max(20, t.s * 0.32);
            for (let n = 0; n < N_TITIK; n++) {
                const q = posTitik(t, n);
                const dj = Math.hypot(q.x - px, q.y - py);
                if (dj < jarak) {
                    jarak = dj;
                    terdekat = n;
                }
            }
            setProbe((p) => ({ ...p, [s.probe]: terdekat }));
            seretRef.current = null;
            return;
        }

        // Turun: ujung probe dulu, lalu kenop multimeter, lalu sisi papan
        for (const p of ['plus', 'com'] as Probe[]) {
            const q = posProbe(t, p);
            if (Math.hypot(q.x - px, q.y - py) < 18) {
                seretRef.current = { probe: p, x: px, y: py };
                return;
            }
        }
        const dx = (px - t.kenop.x) / t.rlx;
        const dy = (py - t.kenop.y) / t.rly;
        if (Math.hypot(dx, dy) < 1.35) {
            const sudut = (Math.atan2(dy, dx) * 180) / Math.PI;
            let terbaik: Setelan = 'off';
            let selisihTerbaik = Infinity;
            for (const x of URUTAN_SETELAN) {
                const sel = Math.abs(((sudut - SETELAN[x].sudut + 540) % 360) - 180);
                if (sel < selisihTerbaik) {
                    selisihTerbaik = sel;
                    terbaik = x;
                }
            }
            gantiSetelan(terbaik);
            return;
        }
        for (const sisi of DAFTAR_SISI) {
            const a = posTitik(t, sisi.na);
            const b = posTitik(t, sisi.nb);
            const ux = (b.x - a.x) / t.s;
            const uy = (b.y - a.y) / t.s;
            const sepanjang = ((px - a.x) * ux + (py - a.y) * uy) / t.s;
            const tegak = Math.abs(-(px - a.x) * uy + (py - a.y) * ux);
            if (sepanjang > 0.18 && sepanjang < 0.82 && tegak < t.s * 0.24) {
                pasang(sisi.kunci);
                return;
            }
        }
    };

    /* ----- Gambar komponen di papan ----- */

    const gambarKomponen = (ctx: Ctx, t: Tata, sisi: Sisi, k: Komp) => {
        const c = warnaSim();
        const A = posTitik(t, sisi.na);
        const B = posTitik(t, sisi.nb);
        const ux = (B.x - A.x) / t.s;
        const uy = (B.y - A.y) / t.s;
        const nx = -uy;
        const ny = ux;
        // Titik pada jarak u sepanjang sisi dan v ke samping (piksel)
        const P = (u: number, v = 0): Titik => ({ x: A.x + ux * u + nx * v, y: A.y + uy * u + ny * v });
        const L = (u1: number, v1: number, u2: number, v2: number, tebal = 2.5) => {
            const p = P(u1, v1);
            const q = P(u2, v2);
            garis(ctx, p.x, p.y, q.x, q.y, { tebal });
        };
        const m = t.s / 2;
        const q = Math.min(t.s * 0.17, 16);
        // Keterangan nilai: di bawah sisi mendatar, di kanan sisi tegak
        const tulis = (teks: string) => {
            const p = P(m, -(q * 2.1));
            label(ctx, teks, p.x + (sisi.tegak ? 4 : 0), p.y, { rata: sisi.tegak ? 'left' : 'center', ukuran: 10, tebal: 600 });
        };

        if (terpilih === sisi.kunci) {
            const p = P(m);
            ctx.save();
            ctx.fillStyle = c.lime;
            const lebar = sisi.tegak ? q * 3.4 : t.s * 0.62;
            const tinggi = sisi.tegak ? t.s * 0.62 : q * 3.4;
            ctx.fillRect(p.x - lebar / 2, p.y - tinggi / 2, lebar, tinggi);
            ctx.restore();
        }

        if (k.jenis === 'kabel') {
            L(0, 0, t.s, 0, 3);
        } else if (k.jenis === 'baterai') {
            // Pelat panjang tipis = kutub +, pelat pendek tebal = kutub −
            const uPlus = k.plusDiA ? m - q * 0.35 : m + q * 0.35;
            const uMinus = k.plusDiA ? m + q * 0.35 : m - q * 0.35;
            L(0, 0, Math.min(uPlus, uMinus), 0);
            L(Math.max(uPlus, uMinus), 0, t.s, 0);
            L(uPlus, -q * 1.15, uPlus, q * 1.15, 2.5);
            L(uMinus, -q * 0.6, uMinus, q * 0.6, 5);
            const tanda = P(uPlus + (k.plusDiA ? -q * 0.7 : q * 0.7), q * 1.25);
            label(ctx, '+', tanda.x, tanda.y, { rata: 'center', ukuran: 12 });
            tulis(`${angka(k.nilai, 1)} V`);
            if (korsleting && Math.abs(hasil.arusSisi[sisi.kunci] ?? 0) > ARUS_KORSLETING) {
                const p = P(m, q * 2.4);
                label(ctx, 'korsleting!', p.x, p.y, { rata: 'center', ukuran: 11, latar: c.oranye });
            }
        } else if (k.jenis === 'resistor') {
            const awal = m - q * 1.6;
            const akhir = m + q * 1.6;
            L(0, 0, awal, 0);
            L(akhir, 0, t.s, 0);
            const titikZig: Titik[] = [P(awal)];
            for (let i = 0; i < 6; i++) titikZig.push(P(awal + ((i + 0.5) * (akhir - awal)) / 6, (i % 2 ? 1 : -1) * q * 0.6));
            titikZig.push(P(akhir));
            ctx.save();
            ctx.beginPath();
            titikZig.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
            ctx.lineWidth = 2.5;
            ctx.lineJoin = 'miter';
            ctx.strokeStyle = c.gelap;
            ctx.stroke();
            ctx.restore();
            tulis(`${angka(k.nilai, 0)} Ω`);
        } else if (k.jenis === 'lampu') {
            const r = q * 1.05;
            L(0, 0, m - r, 0);
            L(m + r, 0, t.s, 0);
            const p = P(m);
            const daya = hasil.dayaLampu[sisi.kunci] ?? 0;
            const terang = k.putus ? 0 : daya / DAYA_LAMPU;
            if (terang >= 0.5) {
                // Garis sinar pendek: makin terang, makin panjang
                const panjang = r * (0.35 + Math.min(0.5, terang * 0.3));
                for (let i = 0; i < 8; i++) {
                    const a = (i * Math.PI) / 4 + Math.PI / 8;
                    garis(ctx, p.x + Math.cos(a) * (r + 3), p.y + Math.sin(a) * (r + 3), p.x + Math.cos(a) * (r + 3 + panjang), p.y + Math.sin(a) * (r + 3 + panjang), { tebal: 2 });
                }
            }
            bulat(ctx, p.x, p.y, r, { isi: terang >= 0.5 ? c.lime : terang >= 0.05 ? c.oranyeLembut : c.latar, tebal: 2.5 });
            const dd = r * 0.7;
            if (k.putus) {
                garis(ctx, p.x - dd, p.y - dd, p.x - 2, p.y - 2, { tebal: 2 });
                garis(ctx, p.x + dd, p.y + dd, p.x + 3, p.y + 1, { tebal: 2 });
                garis(ctx, p.x + dd, p.y - dd, p.x - dd, p.y + dd, { tebal: 2 });
                tulis('putus');
            } else {
                garis(ctx, p.x - dd, p.y - dd, p.x + dd, p.y + dd, { tebal: 2 });
                garis(ctx, p.x + dd, p.y - dd, p.x - dd, p.y + dd, { tebal: 2 });
            }
        } else if (k.jenis === 'sakelar') {
            const u1 = m - q * 1.3;
            const u2 = m + q * 1.3;
            L(0, 0, u1, 0);
            L(u2, 0, t.s, 0);
            L(u1, 0, k.tertutup ? u2 : u2 - q * 0.3, k.tertutup ? 0 : -q * 1.3, 2.5);
            const p1 = P(u1);
            const p2 = P(u2);
            bulat(ctx, p1.x, p1.y, 3, { isi: c.latar, tebal: 2 });
            bulat(ctx, p2.x, p2.y, 3, { isi: c.latar, tebal: 2 });
            tulis(k.tertutup ? 'tertutup' : 'terbuka');
        }
    };

    /* ----- Gambar multimeter ----- */

    const gambarMultimeter = (ctx: Ctx, t: Tata) => {
        const c = warnaSim();
        const M = t.meter;
        const F = t.muka;
        kotak(ctx, M.x, M.y, M.w, M.h, { isi: c.kisi, tebal: 2.5 });
        kotak(ctx, F.x, F.y, F.w, F.h, { isi: c.latar, tebal: 2 });

        const busur = (r: number, tebal: number, warna = c.gelap) => {
            ctx.save();
            ctx.beginPath();
            ctx.arc(t.poros.x, t.poros.y, r, -Math.PI / 2 - SUDUT_SKALA, -Math.PI / 2 + SUDUT_SKALA);
            ctx.lineWidth = tebal;
            ctx.strokeStyle = warna;
            ctx.stroke();
            ctx.restore();
        };
        const garisSkala = (d: number, r1: number, r2: number, tebal = 1.2) => {
            const p = titikSkala(t, d, r1);
            const q = titikSkala(t, d, r2);
            garis(ctx, p.x, p.y, q.x, q.y, { tebal });
        };
        const uk = jepit(t.ra * 0.075, 8, 12);
        const caraR = tampilCara && info.jenis === 'R';
        const caraDC = tampilCara && (info.jenis === 'V' || info.jenis === 'A');

        // Skala Ω (baris atas): 0 di kanan, ∞ di kiri, jarak antarangka tidak sama
        busur(t.ra, 1.5);
        const nilaiOhm = [0, 1, 2, 3, 4, 5, 10, 15, 20, 30, 50, 100, 200, 500, 1000];
        const berlabel = new Set(t.ra < 140 ? [0, 2, 5, 10, 20, 50, 100, 200] : [0, 1, 2, 5, 10, 20, 50, 100, 200]);
        for (const r of nilaiOhm) {
            const d = simpanganOhm(r, 1);
            garisSkala(d, t.ra, t.ra + (berlabel.has(r) ? 7 : 4));
            if (berlabel.has(r)) {
                const p = titikSkala(t, d, t.ra + 9);
                label(ctx, String(r), p.x, p.y, { rata: 'center', dasar: 'bottom', ukuran: uk, latar: caraR ? c.lime : undefined, bingkai: false });
            }
        }
        const ujungKiri = titikSkala(t, 0, t.ra + 9);
        label(ctx, '∞', ujungKiri.x, ujungKiri.y, { rata: 'center', dasar: 'bottom', ukuran: uk + 2 });
        const pOhm = titikSkala(t, -0.06, t.ra);
        label(ctx, 'Ω', pOhm.x - 4, pOhm.y, { rata: 'right', ukuran: uk + 1 });

        // Cermin anti-paralaks
        busur(t.ra - 9, 5, c.kisi);

        // Skala DC (V dan A): garis tiap 1/50, angka di tiga baris: 0–10, 0–50, 0–250
        const rDC = t.ra - 16;
        busur(rDC, 1.5);
        for (let i = 0; i <= 50; i++) garisSkala(i / 50, rDC, rDC - (i % 5 === 0 ? 8 : 4), i % 5 === 0 ? 1.4 : 1);
        const baris: { penuh: 10 | 50 | 250; r: number }[] = [
            { penuh: 10, r: rDC - 12 }, { penuh: 50, r: rDC - 12 - uk * 1.5 }, { penuh: 250, r: rDC - 12 - uk * 3 },
        ];
        for (const b of baris) {
            const disorot = caraDC && info.skala === b.penuh;
            for (let i = 0; i <= 5; i++) {
                const p = titikSkala(t, i / 5, b.r);
                label(ctx, angka((b.penuh * i) / 5, 0), p.x, p.y, { rata: 'center', dasar: 'top', ukuran: uk - 1, tebal: 600, latar: disorot ? c.lime : undefined, bingkai: false });
            }
        }
        const pDC = titikSkala(t, -0.06, rDC);
        label(ctx, 'DC', pDC.x - 4, pDC.y, { rata: 'right', ukuran: uk });

        // Jarum
        const dJ = jarumRef.current.d;
        const ujung = titikSkala(t, dJ, t.ra + 5);
        garis(ctx, t.poros.x, t.poros.y, ujung.x, ujung.y, { tebal: 2 });
        bulat(ctx, t.poros.x, t.poros.y, 7, { isi: c.gelap, tebal: 1 });

        // Cara membaca
        if (tampilCara && info.jenis !== 'off' && probeTerpasang) {
            let teks = '';
            if (info.jenis === 'R') {
                const r = ohmDariSimpangan(hasil.d, 1);
                teks = Number.isFinite(r) ? `skala Ω: ${angka(r, 1)} × ${info.batas} = ${angka(r * info.batas, 0)} Ω` : 'jarum di ∞';
            } else if (!(info.jenis === 'A' && sekringPutus)) {
                const sk = info.skala ?? 10;
                teks = `skala 0–${sk}: ${angka(hasil.d * sk, 2)} → ${angka(hasil.d * batasTampil(info), 2)} ${satuanTampil(info)}`;
            }
            if (teks) label(ctx, teks, F.x + 6, F.y + 12, { ukuran: 11, latar: c.lime });
        }

        // Kenop sakelar pemilih dan tulisan di sekelilingnya
        const ukK = jepit(t.rk * 0.4, 8, 11);
        for (const x of URUTAN_SETELAN) {
            const a = (SETELAN[x].sudut * Math.PI) / 180;
            const p = { x: t.kenop.x + Math.cos(a) * t.rlx, y: t.kenop.y + Math.sin(a) * t.rly };
            label(ctx, SETELAN[x].kenop, p.x, p.y, { rata: 'center', ukuran: ukK, tebal: x === setelan ? 700 : 600, latar: x === setelan ? c.lime : undefined });
        }
        bulat(ctx, t.kenop.x, t.kenop.y, t.rk, { isi: c.krem, tebal: 2.5 });
        const aK = (info.sudut * Math.PI) / 180;
        garis(ctx, t.kenop.x - Math.cos(aK) * t.rk * 0.5, t.kenop.y - Math.sin(aK) * t.rk * 0.5, t.kenop.x + Math.cos(aK) * t.rk, t.kenop.y + Math.sin(aK) * t.rk, { tebal: 5 });
        label(ctx, 'DCV', t.kenop.x + t.rlx + 4, t.kenop.y - t.rly - 10, { ukuran: ukK, tebal: 700, warna: c.redup });
        label(ctx, 'DCA', t.kenop.x + t.rlx * 0.4, t.kenop.y + t.rly + 14, { ukuran: ukK, tebal: 700, warna: c.redup });

        // Pengatur nol ohm
        bulat(ctx, t.nol.x, t.nol.y, t.rNol, { isi: c.krem, tebal: 2 });
        const aN = -Math.PI / 2 + (atur0 / 20) * 2.2;
        garis(ctx, t.nol.x, t.nol.y, t.nol.x + Math.cos(aN) * t.rNol, t.nol.y + Math.sin(aN) * t.rNol, { tebal: 2 });
        label(ctx, '0Ω ADJ', t.nol.x, t.nol.y + t.rNol + 8, { rata: 'center', ukuran: 9, tebal: 700 });

        // Lubang probe dan kabel yang turun ke tepi bawah badan multimeter
        garis(ctx, t.jack.plus.x, t.jack.plus.y, t.jack.plus.x + 12, M.y + M.h, { tebal: 3, warna: c.oranye });
        garis(ctx, t.jack.com.x, t.jack.com.y, t.jack.com.x, M.y + M.h, { tebal: 3 });
        bulat(ctx, t.jack.plus.x, t.jack.plus.y, 7, { isi: c.oranye, tebal: 2 });
        bulat(ctx, t.jack.com.x, t.jack.com.y, 7, { isi: c.gelap, tebal: 2 });
        label(ctx, '+', t.jack.plus.x - 11, t.jack.plus.y, { rata: 'right', ukuran: 11 });
        label(ctx, 'COM', t.jack.com.x - 11, t.jack.com.y, { rata: 'right', ukuran: 9 });
        if (info.jenis === 'A' && sekringPutus) {
            label(ctx, 'sekring putus', M.x + M.w - 8, M.y + M.h - 12, { rata: 'right', ukuran: 10, latar: c.oranye });
        }
    };

    /* ----- Gambar panggung ----- */

    const gambar = (ctx: Ctx, w: number, h: number) => {
        const c = warnaSim();
        const t = hitungTata(w, h);
        tataRef.current = t;

        // Komponen, lalu titik arus di atasnya
        for (const [kunci, k] of Object.entries(papan)) {
            const s = SISI[kunci];
            if (s) gambarKomponen(ctx, t, s, k);
        }
        if (tampilArus) {
            for (const [kunci, i] of Object.entries(hasil.arusSisi)) {
                if (Math.abs(i) < 1e-4) continue;
                const s = SISI[kunci];
                const A = posTitik(t, s.na);
                const B = posTitik(t, s.nb);
                const geser = geserArusRef.current[kunci] ?? 0;
                for (let u = geser; u < t.s; u += 14) {
                    const f = u / t.s;
                    bulat(ctx, A.x + (B.x - A.x) * f, A.y + (B.y - A.y) * f, 2.5, { isi: c.oranye, tebal: 1 });
                }
            }
        }

        // Titik-titik papan
        const terpakai = new Set<number>();
        for (const kunci of Object.keys(papan)) {
            terpakai.add(SISI[kunci].na);
            terpakai.add(SISI[kunci].nb);
        }
        for (let n = 0; n < N_TITIK; n++) {
            const p = posTitik(t, n);
            bulat(ctx, p.x, p.y, terpakai.has(n) ? 4 : 3, { isi: terpakai.has(n) ? c.gelap : c.kisi, tebal: 1 });
        }

        // Kabel probe keluar dari bawah badan multimeter, jadi digambar sebelum multimeternya
        const bawahMeter = t.meter.y + t.meter.h;
        for (const p of ['com', 'plus'] as Probe[]) {
            const ke = posProbe(t, p);
            const dari = { x: t.jack[p].x + (p === 'plus' ? 12 : 0), y: bawahMeter - 4 };
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(dari.x, dari.y);
            ctx.bezierCurveTo(dari.x, dari.y + 60, ke.x, Math.max(ke.y, bawahMeter) + 40, ke.x, ke.y);
            ctx.lineWidth = 3;
            ctx.strokeStyle = p === 'plus' ? c.oranye : c.gelap;
            ctx.stroke();
            ctx.restore();
        }

        gambarMultimeter(ctx, t);

        // Ujung probe
        for (const p of ['com', 'plus'] as Probe[]) {
            const ke = posProbe(t, p);
            const n = probe[p];
            if (n !== null && !(seretRef.current?.probe === p)) {
                const q = posTitik(t, n);
                garis(ctx, ke.x, ke.y, q.x, q.y, { tebal: 2 });
            }
            bulat(ctx, ke.x, ke.y, 8, { isi: p === 'plus' ? c.oranye : c.gelap, tebal: 2 });
            label(ctx, p === 'plus' ? '+' : '−', ke.x, ke.y, { rata: 'center', ukuran: 11, warna: p === 'plus' ? c.gelap : c.latar });
        }
    };

    /* ----- Rumus dengan angka saat ini ----- */

    const baris: BarisRumus[] = [];
    if (info.jenis === 'V' || info.jenis === 'A') {
        const sk = info.skala ?? 10;
        const penuh = batasTampil(info);
        const tampil = tampilCara && probeTerpasang;
        baris.push({
            mathml: `${mtext('nilai')}${mo('=')}${mfrac(mtext('angka skala'), mtext('skala penuh'))}${mo('×')}${mtext('batas ukur')}`,
            baca: 'nilai sama dengan angka skala dibagi skala penuh, dikali batas ukur',
        });
        baris.push(tampil
            ? {
                mathml: `${mo('=')}${mfrac(mn(angka(hasil.d * sk, 2)), mn(sk))}${mo('×')}${mn(angka(penuh, 3))}${mo('=')}${mn(angka(hasil.d * penuh, 2))}${mtext(satuanTampil(info))}`,
                baca: `sama dengan ${angka(hasil.d * sk, 2)} per ${sk} kali ${angka(penuh, 3)}, yaitu ${angka(hasil.d * penuh, 2)} ${satuanTampil(info)}`,
            }
            : { mathml: `${mo('=')}${mfrac(mo('?'), mn(sk))}${mo('×')}${mn(angka(penuh, 3))}`, baca: `sama dengan angka skala per ${sk} kali ${angka(penuh, 3)}` });
    } else if (info.jenis === 'R') {
        const r = ohmDariSimpangan(hasil.d, 1);
        baris.push({
            mathml: `${mi('R')}${mo('=')}${mtext('angka skala Ω')}${mo('×')}${mtext('pengali')}`,
            baca: 'hambatan sama dengan angka skala ohm kali pengali',
        });
        baris.push(tampilCara && probeTerpasang && Number.isFinite(r)
            ? { mathml: `${mo('=')}${mn(angka(r, 1))}${mo('×')}${mn(info.batas)}${mo('=')}${mn(angka(r * info.batas, 0))}${mtext('Ω')}`, baca: `sama dengan ${angka(r, 1)} kali ${info.batas}, yaitu ${angka(r * info.batas, 0)} ohm` }
            : { mathml: `${mo('=')}${mo('?')}${mo('×')}${mn(info.batas)}`, baca: `sama dengan angka skala kali ${info.batas}` });
    }
    baris.push({
        mathml: `${mi('V')}${mo('=')}${mi('I')}${mo('·')}${mi('R')}`,
        baca: 'tegangan sama dengan arus kali hambatan',
    });

    const catatanRumus = info.jenis === 'V'
        ? 'Voltmeter dipasang paralel: kedua probe di kedua ujung komponen. Probe + ke arah kutub + baterai.'
        : info.jenis === 'A'
            ? 'Amperemeter dipasang seri: lepas satu kabel, lalu tempelkan kedua probe di kedua ujung celahnya. Jangan dipasang paralel, sekringnya bisa putus.'
            : info.jenis === 'R'
                ? 'Ohmmeter: lepas baterai atau buka sakelar dulu. Tempelkan kedua probe di titik yang sama, putar 0Ω ADJ sampai jarum di 0, baru ukur.'
                : 'Putar sakelar pemilih untuk memilih besaran dan batas ukur. Simpan di OFF kalau tidak dipakai.';

    /* ----- Ringkasan untuk pembaca layar ----- */

    const namaTitik = (n: number | null) => (n === null ? 'belum dipasang' : `titik baris ${Math.floor(n / KOLOM) + 1} kolom ${(n % KOLOM) + 1}`);
    const jumlahLampuNyala = Object.values(hasil.dayaLampu).filter((p) => p >= DAYA_LAMPU * 0.05).length;
    const statusRangkaian = korsleting ? 'korsleting!' : jumlahLampuNyala > 0 ? `${jumlahLampuNyala} lampu menyala` : hasil.arusBateraiMaks > 1e-4 ? 'arus mengalir' : 'tidak ada arus';
    const deskripsi = `Papan rangkaian berisi ${Object.values(papan).map((k) => NAMA_JENIS[k.jenis].toLowerCase()).join(', ') || 'tidak ada komponen'}. Status: ${statusRangkaian}. Multimeter analog pada ${info.label}. Probe positif di ${namaTitik(probe.plus)}, probe COM di ${namaTitik(probe.com)}. Jarum menunjuk ${angka(jepit(dTarget, 0, 1) * 100, 0)} persen dari skala penuh${dTarget < -0.01 ? ', menyimpang ke kiri' : dTarget > 1.01 ? ', mentok di kanan' : ''}. Ketuk di antara dua titik untuk memasang komponen, seret ujung probe ke titik rangkaian.`;

    const k = terpilih ? papan[terpilih] : undefined;
    const ik = { size: 18, stroke: 2.5, 'aria-hidden': true } as const;

    return (
        <SimShell
            panggung={<Panggung gambar={gambar} deskripsi={deskripsi} onTunjuk={tunjuk} rasio={16 / 11} tinggiMin={600} />}
            kendaliPutar={
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <Tombol jenis="utama" onClick={catat} nonaktif={!bisaCatat}>
                            <IconClipboardPlus {...ik} />
                            Catat bacaan
                        </Tombol>
                        <Tombol onClick={() => setProbe({ plus: null, com: null })}>
                            <IconPlugConnectedX {...ik} />
                            Lepas probe
                        </Tombol>
                        <p className="text-xs text-muted basis-full">
                            Pilih komponen di panel, lalu ketuk di antara dua titik papan untuk memasangnya. Seret ujung probe (+ oranye, − hitam) ke titik rangkaian. Ketuk tulisan di sekeliling kenop untuk memutar sakelar pemilih.
                        </p>
                    </div>
                    <PeriksaBacaan
                        label={info.jenis === 'off' ? 'Hasil bacaan multimeter' : `Berapa ${info.jenis === 'V' ? 'tegangan' : info.jenis === 'A' ? 'arus' : 'hambatan'} yang ditunjuk jarum?`}
                        satuan={info.jenis === 'off' ? '' : satuanTampil(info)}
                        nilai={jawaban}
                        onUbah={setJawaban}
                        onPeriksa={periksa}
                        umpan={umpan}
                    />
                </div>
            }
            bacaan={
                <BarisBacaan>
                    <Bacaan label="Rangkaian" nilai={statusRangkaian} sorot={korsleting ? 'oranye' : undefined} />
                    <Bacaan label="Multimeter" nilai={info.label} />
                    {tampilCara && info.jenis !== 'off' && probeTerpasang && (
                        <Bacaan
                            label="Nilai terbaca"
                            nilai={info.jenis === 'R'
                                ? (Number.isFinite(ohmDariSimpangan(hasil.d, info.batas)) ? angka(ohmDariSimpangan(hasil.d, info.batas), 0) : '∞')
                                : angkaTetap(hasil.d * batasTampil(info), 2)}
                            satuan={satuanTampil(info)}
                            sorot="lime"
                        />
                    )}
                    {info.jenis === 'R' && <Bacaan label="Jarum dinolkan" nilai={Math.abs(z - 1) <= 0.02 ? 'sudah' : 'belum'} />}
                </BarisBacaan>
            }
            pengatur={
                <>
                    <Pilihan
                        label="Pasang di papan"
                        nilai={alat}
                        pilihan={[
                            { nilai: 'kabel' as Alat, label: 'Kabel', ikon: <SimbolKabel /> },
                            { nilai: 'baterai' as Alat, label: 'Baterai', ikon: <SimbolBaterai /> },
                            { nilai: 'resistor' as Alat, label: 'Resistor', ikon: <SimbolResistor /> },
                            { nilai: 'lampu' as Alat, label: 'Lampu', ikon: <SimbolLampu /> },
                            { nilai: 'sakelar' as Alat, label: 'Sakelar', ikon: <SimbolSakelar /> },
                            { nilai: 'ubah' as Alat, label: 'Pilih / ubah', ikon: <IconPointer {...ik} /> },
                            { nilai: 'hapus' as Alat, label: 'Hapus', ikon: <IconEraser {...ik} /> },
                        ]}
                        onUbah={setAlat}
                    />
                    {k && terpilih && (
                        <div className="border-2 border-border rounded-base bg-background p-3 space-y-3">
                            <p className="text-sm font-bold text-foreground">{NAMA_JENIS[k.jenis]} terpilih</p>
                            {k.jenis === 'baterai' && (
                                <>
                                    <Pilihan
                                        label="Ggl baterai"
                                        nilai={k.nilai}
                                        pilihan={NILAI_BATERAI.map((v) => ({ nilai: v, label: `${angka(v, 1)} V` }))}
                                        onUbah={(v) => ubahTerpilih({ nilai: v })}
                                    />
                                    <Tombol onClick={() => ubahTerpilih({ plusDiA: !k.plusDiA })}>
                                        <IconReplace {...ik} />
                                        Balik kutub
                                    </Tombol>
                                </>
                            )}
                            {k.jenis === 'resistor' && (
                                <Pilihan
                                    label="Hambatan"
                                    nilai={k.nilai}
                                    pilihan={NILAI_RESISTOR.map((v) => ({ nilai: v, label: `${angka(v, 0)} Ω` }))}
                                    onUbah={(v) => ubahTerpilih({ nilai: v })}
                                />
                            )}
                            {k.jenis === 'sakelar' && (
                                <Sakelar label="Sakelar tertutup" aktif={!!k.tertutup} onUbah={(v) => ubahTerpilih({ tertutup: v })} teksAktif="Tutup" teksMati="Buka" />
                            )}
                            {k.jenis === 'lampu' && (
                                <>
                                    <p className="text-xs text-muted">Lampu 6 V 0,6 W (hambatan {R_LAMPU} Ω). Putus kalau tegangannya jauh di atas 6 V.</p>
                                    {k.putus && (
                                        <Tombol onClick={() => ubahTerpilih({ putus: false })}>
                                            <IconReplace {...ik} />
                                            Ganti lampu
                                        </Tombol>
                                    )}
                                </>
                            )}
                            <Tombol
                                onClick={() => {
                                    setPapan(({ [terpilih]: _, ...sisa }) => sisa);
                                    setTerpilih(null);
                                }}
                            >
                                <IconTrash {...ik} />
                                Hapus komponen
                            </Tombol>
                        </div>
                    )}
                    <Pilihan
                        label="Rangkaian contoh"
                        nilai={contoh}
                        pilihan={(Object.keys(CONTOH) as Contoh[]).map((x) => ({ nilai: x, label: CONTOH[x].nama }))}
                        onUbah={pilihContoh}
                    />
                    <Pilihan label="Sakelar pemilih multimeter" nilai={setelan} pilihan={URUTAN_SETELAN.map((x) => ({ nilai: x, label: SETELAN[x].label }))} onUbah={gantiSetelan} />
                    <Slider
                        label="Pengatur nol ohm (0Ω ADJ)"
                        nilai={atur0}
                        min={-20}
                        maks={20}
                        langkah={0.5}
                        desimal={1}
                        onUbah={setAtur0}
                        nonaktif={info.jenis !== 'R'}
                        catatan="Dipakai di mode Ω: tempelkan kedua probe di titik yang sama, lalu geser sampai jarum tepat di 0 Ω."
                    />
                    {sekringPutus && (
                        <Tombol onClick={() => setSekringPutus(false)}>
                            <IconReplace {...ik} />
                            Ganti sekring multimeter
                        </Tombol>
                    )}
                    <Sakelar label="Tampilkan cara membaca" aktif={tampilCara} onUbah={setTampilCara} catatan="Menandai baris skala yang dipakai dan menuliskan hasil bacaannya." />
                    <Sakelar label="Tampilkan arah arus" aktif={tampilArus} onUbah={setTampilArus} catatan="Titik oranye bergerak searah arus konvensional, dari kutub + ke kutub −." />
                </>
            }
            rumus={<RumusHidup baris={baris} catatan={catatanRumus} />}
            selidiki={
                <SelidikiHubungan
                    bebas={BEBAS}
                    terikat={TERIKAT}
                    tetap={['mode']}
                    percobaan={percobaan}
                    onHapus={() => setPercobaan([])}
                    ajakan="Rangkai baterai, resistor, dan multimeter mode DCA secara seri. Tekan Catat bacaan, lalu ganti ggl baterai saja dan catat lagi. Ulangi dengan mengganti hambatan resistor."
                />
            }
            tantangan={<Tantangan daftar={TANTANGAN} selesai={selesai} />}
        />
    );
}

/* ---------- Simbol komponen untuk tombol pilihan ---------- */

const svgSimbol = { width: 30, height: 16, viewBox: '0 0 30 16', fill: 'none', stroke: 'currentColor', strokeWidth: 2, 'aria-hidden': true } as const;

function SimbolKabel() {
    return <svg {...svgSimbol}><path d="M1 8H29" /></svg>;
}

function SimbolBaterai() {
    return (
        <svg {...svgSimbol}>
            <path d="M1 8H12M18 8H29" />
            <path d="M12 2V14" />
            <path d="M18 5V11" strokeWidth={4} />
        </svg>
    );
}

function SimbolResistor() {
    return <svg {...svgSimbol}><path d="M1 8H7L9 3L12 13L15 3L18 13L21 3L23 8H29" strokeLinejoin="miter" /></svg>;
}

function SimbolLampu() {
    return (
        <svg {...svgSimbol}>
            <path d="M1 8H9M21 8H29" />
            <circle cx="15" cy="8" r="6" />
            <path d="M10.8 3.8L19.2 12.2M19.2 3.8L10.8 12.2" />
        </svg>
    );
}

function SimbolSakelar() {
    return (
        <svg {...svgSimbol}>
            <path d="M1 8H8M22 8H29" />
            <circle cx="9.5" cy="8" r="1.6" />
            <circle cx="20.5" cy="8" r="1.6" />
            <path d="M10.5 7L19 2" />
        </svg>
    );
}
