/* ============================================================
   SIMULASI: Neraca Tiga Lengan
   ============================================================
   Susunan file mengikuti gerak-parabola.tsx:
   1. Fungsi fisika murni (tanpa React), supaya mudah diperiksa.
   2. Komponen: state pengatur → ayunan jarum (useRef + useSimLoop) → gambar → <SimShell>.

   Siswa menyeret benda dari meja ke piring, lalu menggeser anting di ketiga lengan
   sampai jarum menunjuk nol. Massa benda = jumlah bacaan ketiga lengan.
   - lengan tengah: 0–500 g, anting masuk ke takik tiap 100 g
   - lengan belakang: 0–100 g, anting masuk ke takik tiap 10 g
   - lengan depan: 0–10 g, anting digeser bebas, skala terkecil 0,1 g

   Hubungan yang harus bisa ditemukan siswa:
   - jarum menunjuk nol hanya kalau massa anting = massa benda
   - simpangan jarum sebanding dengan selisih massa benda dan massa anting,
     sampai lengan membentur penahan (±5 skala)
   - makin besar massa anting (benda tetap), makin kecil simpangan jarum
   Satuan di simulasi ini: g. Massa disimpan dalam persepuluh gram (bilangan bulat).
   ============================================================ */

import { IconClipboardPlus, IconDice } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import {
    angka, angkaTetap, bulat, Ctx, garis, gerakDikurangi, jepit, kotak, label, uraiAngka, useSimLoop, warnaSim,
} from '../../engine';
import {
    Bacaan, BarisBacaan, BarisRumus, Besaran, JenisTunjuk, mi, mn, mo, msub, mtext, Panggung, Percobaan,
    PeriksaBacaan, Pilihan, RumusHidup, SelidikiHubungan, SimShell, Slider, Tantangan, Tombol, UmpanBalik,
    useTantangan,
} from '../../ui';

/* ---------- 1. Fisika ---------- */

export type Lengan = 'belakang' | 'tengah' | 'depan';

/** Rentang dan langkah tiap lengan (g). Urutan = urutan dari atas ke bawah di panggung. */
export const LENGAN: Record<Lengan, { nama: string; maks: number; langkah: number }> = {
    belakang: { nama: 'Lengan belakang', maks: 100, langkah: 10 },
    tengah: { nama: 'Lengan tengah', maks: 500, langkah: 100 },
    depan: { nama: 'Lengan depan', maks: 10, langkah: 0.1 },
};
const URUTAN_LENGAN: Lengan[] = ['belakang', 'tengah', 'depan'];

export const GRAM_PER_SKALA = 0.5; // kepekaan: selisih 0,5 g menggeser jarum 1 skala
export const SKALA_MAKS = 5; // lengan membentur penahan

/** Massa total anting (g) dari posisi ketiga anting. */
export function jumlahAnting(belakang: number, tengah: number, depan: number): number {
    return belakang + tengah + depan;
}

/**
 * Simpangan jarum saat lengan sudah diam (skala). Positif = jarum di atas nol (benda lebih berat).
 * Sebanding dengan selisih massa, lalu tertahan di ±SKALA_MAKS.
 */
export function simpanganSetimbang(mBenda: number, mAnting: number): number {
    return jepit((mBenda - mAnting) / GRAM_PER_SKALA, -SKALA_MAKS, SKALA_MAKS);
}

// Ayunan teredam jarum menuju simpangan setimbangnya
const KEKAKUAN = 30; // 1/s²
const REDAMAN = 4.5; // 1/s

/* ---------- Benda ---------- */

type BendaId = 'kunci' | 'gembok' | 'apel' | 'batu' | 'buku' | 'botol';
type IsiPiring = BendaId | 'kosong';

const BENDA: Record<BendaId, { nama: string; min: number; maks: number; lebar: number; tinggi: number }> = {
    kunci: { nama: 'Kunci', min: 10, maks: 45, lebar: 3.6, tinggi: 1.6 },
    gembok: { nama: 'Gembok', min: 80, maks: 180, lebar: 3.2, tinggi: 4.2 },
    apel: { nama: 'Apel', min: 140, maks: 220, lebar: 3.8, tinggi: 4.2 },
    batu: { nama: 'Batu', min: 120, maks: 260, lebar: 5, tinggi: 3 },
    buku: { nama: 'Buku', min: 300, maks: 480, lebar: 6.2, tinggi: 1.8 },
    botol: { nama: 'Botol air', min: 520, maks: 605, lebar: 2.4, tinggi: 6.4 },
};
const DAFTAR_BENDA = Object.keys(BENDA) as BendaId[];

/** Massa acak dalam persepuluh gram. */
function acakMassa(id: BendaId): number {
    const a = BENDA[id].min * 10;
    const z = BENDA[id].maks * 10;
    return a + Math.floor(Math.random() * (z - a + 1));
}

function acakSemua(): Record<BendaId, number> {
    return Object.fromEntries(DAFTAR_BENDA.map((id) => [id, acakMassa(id)])) as Record<BendaId, number>;
}

/* ---------- 2. Komponen ---------- */

const BEBAS: Besaran[] = [
    { id: 'mAnting', label: 'massa pada anting', simbol: 'm anting', satuan: 'g', desimal: 1 },
];

const TERIKAT: Besaran[] = [
    { id: 's', label: 'simpangan jarum', simbol: 's', satuan: 'skala', desimal: 1 },
];

const TANTANGAN = [
    { id: 'seimbang', teks: 'Taruh satu benda di piring, lalu geser anting sampai jarum tepat menunjuk nol.' },
    { id: 'tiga', teks: 'Timbang tiga benda berbeda dan tulis massanya dengan benar.' },
    { id: 'berat', teks: 'Timbang benda yang massanya lebih dari 500 g. Anting mana yang kamu geser lebih dulu?' },
    { id: 'selidiki', teks: 'Untuk satu benda, catat simpangan jarum pada paling sedikit tiga posisi anting depan yang berbeda.' },
];

type Seret =
    | { jenis: 'tidak' }
    | { jenis: 'anting'; lengan: Lengan }
    | { jenis: 'benda'; id: BendaId; x: number; y: number; dx: number; dy: number };

/** Tata letak panggung dalam piksel, dipakai saat menggambar dan saat menyeret. */
interface Tata {
    u: number;           // satuan ukuran benda (px)
    pX: number; pY: number;   // titik tumpu lengan
    xs0: number; xs1: number; // ujung skala lengan
    baris: Record<Lengan, number>;
    lp: number;          // jarak titik tumpu ke ujung jarum
    spasi: number;       // px per skala jarum
    xPiring: number; lebarPiring: number; tiangPiring: number;
    yDasar: number;
    slot: { id: BendaId; cx: number; yAlas: number; sk: number }[];
}

export default function NeracaTigaLengan() {
    const [anting, setAnting] = useState({ belakang: 0, tengah: 0, depan10: 0 }); // depan dalam persepuluh gram
    const [diPiring, setDiPiring] = useState<IsiPiring>('kosong');
    const [massa, setMassa] = useState<Record<BendaId, number>>(acakSemua);
    const [jawaban, setJawaban] = useState('');
    const [umpan, setUmpan] = useState<UmpanBalik | null>(null);
    const [benar, setBenar] = useState<ReadonlySet<BendaId>>(new Set());
    const [percobaan, setPercobaan] = useState<Percobaan[]>([]);
    const [selesai, tandai] = useTantangan();

    const tataRef = useRef<Tata | null>(null);
    const seretRef = useRef<Seret>({ jenis: 'tidak' });

    // Keadaan sekarang (dalam persepuluh gram supaya perbandingannya pasti)
    const anting10 = anting.belakang * 10 + anting.tengah * 10 + anting.depan10;
    const benda10 = diPiring === 'kosong' ? 0 : massa[diPiring];
    const target = simpanganSetimbang(benda10 / 10, anting10 / 10);
    const seimbang = benda10 === anting10;

    /* ----- Ayunan jarum ----- */

    const jarumRef = useRef({ s: target, v: 0 });
    const targetRef = useRef(target);
    targetRef.current = target;

    const loop = useSimLoop((dt) => {
        const j = jarumRef.current;
        const sT = targetRef.current;
        const a = -KEKAKUAN * (j.s - sT) - REDAMAN * j.v;
        j.v += a * dt;
        j.s += j.v * dt;
        // Penahan lengan
        if (Math.abs(j.s) > SKALA_MAKS + 0.3) {
            j.s = Math.sign(j.s) * (SKALA_MAKS + 0.3);
            j.v = 0;
        }
        if (Math.abs(j.s - sT) < 0.002 && Math.abs(j.v) < 0.01) {
            j.s = sT;
            j.v = 0;
            loop.jeda();
        }
    });

    useEffect(() => {
        if (gerakDikurangi()) {
            jarumRef.current = { s: target, v: 0 };
            loop.segarkan();
        } else {
            loop.mainkan();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [target]);

    /* ----- Aksi ----- */

    const ubahAnting = (lengan: Lengan, nilai: number) => {
        const { maks, langkah } = LENGAN[lengan];
        const q = jepit(Math.round(nilai / langkah) * langkah, 0, maks);
        setAnting((a) => (lengan === 'depan' ? { ...a, depan10: Math.round(q * 10) } : { ...a, [lengan]: Math.round(q) }));
    };

    const taruh = (isi: IsiPiring) => {
        setDiPiring(isi);
        setJawaban('');
        setUmpan(null);
    };

    const acakLagi = () => {
        setMassa(acakSemua());
        setBenar(new Set());
        setJawaban('');
        setUmpan(null);
    };

    const periksa = () => {
        if (diPiring === 'kosong') {
            setUmpan({ jenis: 'info', teks: 'Taruh satu benda di piring dulu. Seret benda dari meja ke piring neraca.' });
            return;
        }
        const x = uraiAngka(jawaban);
        if (x === null) {
            setUmpan({ jenis: 'info', teks: 'Tulis massanya dalam angka dulu, misalnya 245,6.' });
            return;
        }
        if (Math.abs(x * 10 - benda10) < 0.5) {
            setUmpan({ jenis: 'benar', teks: `Tepat! Massa ${BENDA[diPiring].nama.toLowerCase()} ${angkaTetap(benda10 / 10, 1)} g.` });
            setBenar((s) => new Set(s).add(diPiring));
            if (benda10 > 5000) tandai('berat');
            return;
        }
        if (!seimbang) {
            const arah = target > 0
                ? 'Jarum di atas nol: benda lebih berat dari anting, jadi geser anting ke kanan.'
                : 'Jarum di bawah nol: anting lebih berat dari benda, jadi geser anting ke kiri.';
            setUmpan({ jenis: 'salah', teks: `Neraca belum seimbang. ${arah}` });
        } else if (Math.abs(x * 10 - anting10) >= 0.5) {
            setUmpan({ jenis: 'salah', teks: 'Neraca sudah seimbang, tetapi jumlahnya belum tepat. Jumlahkan bacaan lengan tengah, lengan belakang, dan lengan depan.' });
        }
    };

    const catat = () => {
        if (diPiring === 'kosong') return;
        setPercobaan((p) => [...p, { nilai: { mAnting: anting10 / 10, s: target, mBenda: benda10 / 10 } }]);
    };

    // Periksa tantangan
    useEffect(() => {
        if (diPiring !== 'kosong' && seimbang) tandai('seimbang');
        if (benar.size >= 3) tandai('tiga');
        const terakhir = percobaan[percobaan.length - 1];
        if (terakhir) {
            const sama = percobaan.filter((p) => p.nilai.mBenda === terakhir.nilai.mBenda);
            if (new Set(sama.map((p) => p.nilai.mAnting)).size >= 3) tandai('selidiki');
        }
    });

    /* ----- Seret benda dan anting ----- */

    const sudutKini = (t: Tata) => Math.asin(jepit((jarumRef.current.s * t.spasi) / t.lp, -0.5, 0.5));

    const kotakBenda = (id: BendaId, cx: number, yAlas: number, sk: number, u: number) => {
        const lebar = BENDA[id].lebar * u * sk;
        const tinggi = BENDA[id].tinggi * u * sk;
        return { kiri: cx - lebar / 2, kanan: cx + lebar / 2, atas: yAlas - tinggi, bawah: yAlas };
    };

    const posisiPiring = (t: Tata) => {
        const th = sudutKini(t);
        const dx = t.xPiring - t.pX;
        // Titik gantung piring ikut berputar bersama lengan; piringnya sendiri tetap mendatar
        const x = t.pX + dx * Math.cos(th);
        const y = t.pY - dx * Math.sin(th);
        return { x, yPiring: y - t.tiangPiring, yGantung: y };
    };

    const tunjuk = (jenis: JenisTunjuk, px: number, py: number) => {
        const t = tataRef.current;
        if (!t) return;
        const s = seretRef.current;

        if (jenis === 'lepas') {
            if (s.jenis === 'benda') {
                const p = posisiPiring(t);
                const diAtasPiring = Math.abs(px - p.x) < t.lebarPiring / 2 + 20 && py < t.yDasar && py > p.yPiring - 9 * t.u;
                if (diAtasPiring) taruh(s.id);
                else if (diPiring === s.id) taruh('kosong');
            }
            seretRef.current = { jenis: 'tidak' };
            return;
        }

        if (jenis === 'gerak') {
            if (s.jenis === 'benda') {
                s.x = px;
                s.y = py;
            } else if (s.jenis === 'anting') {
                const th = sudutKini(t);
                const xLokal = t.pX + (px - t.pX) * Math.cos(th) - (py - t.pY) * Math.sin(th);
                ubahAnting(s.lengan, ((xLokal - t.xs0) / (t.xs1 - t.xs0)) * LENGAN[s.lengan].maks);
            }
            return;
        }

        // Turun: benda di piring, benda di meja, lalu anting
        if (diPiring !== 'kosong') {
            const p = posisiPiring(t);
            const k = kotakBenda(diPiring, p.x, p.yPiring, 1, t.u);
            if (px > k.kiri - 6 && px < k.kanan + 6 && py > k.atas - 6 && py < k.bawah + 4) {
                seretRef.current = { jenis: 'benda', id: diPiring, x: px, y: py, dx: px - p.x, dy: py - p.yPiring };
                return;
            }
        }
        for (const sl of t.slot) {
            if (sl.id === diPiring) continue;
            const k = kotakBenda(sl.id, sl.cx, sl.yAlas, sl.sk, t.u);
            if (px > k.kiri - 8 && px < k.kanan + 8 && py > k.atas - 8 && py < k.bawah + 14) {
                // Benda yang diseret digambar seukuran aslinya, dengan alas di bawah jari
                seretRef.current = { jenis: 'benda', id: sl.id, x: px, y: py, dx: 0, dy: 0 };
                return;
            }
        }
        const th = sudutKini(t);
        const xLokal = t.pX + (px - t.pX) * Math.cos(th) - (py - t.pY) * Math.sin(th);
        const yLokal = t.pY + (px - t.pX) * Math.sin(th) + (py - t.pY) * Math.cos(th);
        for (const lengan of URUTAN_LENGAN) {
            if (Math.abs(yLokal - t.baris[lengan]) < 12 && xLokal > t.xs0 - 24 && xLokal < t.xs1 + 24) {
                seretRef.current = { jenis: 'anting', lengan };
                ubahAnting(lengan, ((xLokal - t.xs0) / (t.xs1 - t.xs0)) * LENGAN[lengan].maks);
                return;
            }
        }
    };

    /* ----- Gambar panggung ----- */

    const gambarBenda = (ctx: Ctx, id: BendaId, cx: number, yAlas: number, sk: number, u: number) => {
        const c = warnaSim();
        const k = kotakBenda(id, cx, yAlas, sk, u);
        const lebar = k.kanan - k.kiri;
        const tinggi = k.bawah - k.atas;
        ctx.save();
        ctx.lineWidth = 2;
        ctx.strokeStyle = c.gelap;
        ctx.lineJoin = 'round';
        if (id === 'kunci') {
            bulat(ctx, k.kiri + tinggi / 2, yAlas - tinggi / 2, tinggi / 2, { isi: c.lime });
            bulat(ctx, k.kiri + tinggi / 2, yAlas - tinggi / 2, tinggi / 5, { isi: c.latar, tebal: 1.5 });
            kotak(ctx, k.kiri + tinggi, yAlas - tinggi * 0.62, lebar - tinggi, tinggi * 0.26, { isi: c.lime });
            kotak(ctx, k.kanan - lebar * 0.22, yAlas - tinggi * 0.36, lebar * 0.1, tinggi * 0.22, { isi: c.lime, tebal: 1.5 });
        } else if (id === 'gembok') {
            ctx.beginPath();
            ctx.arc(cx, k.atas + tinggi * 0.36, lebar * 0.3, Math.PI, 0);
            ctx.lineWidth = Math.max(3, lebar * 0.12);
            ctx.stroke();
            ctx.lineWidth = 2;
            kotak(ctx, k.kiri, k.atas + tinggi * 0.36, lebar, tinggi * 0.64, { isi: c.kisi });
            bulat(ctx, cx, k.atas + tinggi * 0.64, lebar * 0.08, { isi: c.gelap, tebal: 1 });
        } else if (id === 'apel') {
            garis(ctx, cx, k.atas + tinggi * 0.12, cx + lebar * 0.06, k.atas, { tebal: 2.5 });
            bulat(ctx, cx, yAlas - tinggi * 0.45, lebar / 2, { isi: c.oranye });
            ctx.beginPath();
            ctx.ellipse(cx + lebar * 0.2, k.atas + tinggi * 0.06, lebar * 0.16, lebar * 0.07, -0.4, 0, Math.PI * 2);
            ctx.fillStyle = c.lime;
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.stroke();
        } else if (id === 'batu') {
            ctx.beginPath();
            ctx.moveTo(k.kiri, yAlas);
            ctx.lineTo(k.kiri + lebar * 0.08, k.atas + tinggi * 0.45);
            ctx.lineTo(k.kiri + lebar * 0.35, k.atas);
            ctx.lineTo(k.kiri + lebar * 0.72, k.atas + tinggi * 0.12);
            ctx.lineTo(k.kanan, k.atas + tinggi * 0.6);
            ctx.lineTo(k.kanan - lebar * 0.06, yAlas);
            ctx.closePath();
            ctx.fillStyle = c.kisi;
            ctx.fill();
            ctx.stroke();
        } else if (id === 'buku') {
            kotak(ctx, k.kiri, k.atas, lebar, tinggi, { isi: c.oranyeLembut });
            garis(ctx, k.kiri + lebar * 0.1, k.atas, k.kiri + lebar * 0.1, yAlas, { tebal: 1.5 });
            garis(ctx, k.kiri + lebar * 0.1, k.atas + tinggi / 2, k.kanan, k.atas + tinggi / 2, { tebal: 1, putus: [3, 3] });
        } else {
            ctx.save();
            ctx.globalAlpha = 0.25;
            ctx.fillStyle = c.biru;
            ctx.fillRect(k.kiri, k.atas + tinggi * 0.3, lebar, tinggi * 0.7);
            ctx.restore();
            ctx.beginPath();
            ctx.moveTo(k.kiri, yAlas);
            ctx.lineTo(k.kiri, k.atas + tinggi * 0.28);
            ctx.lineTo(cx - lebar * 0.22, k.atas + tinggi * 0.14);
            ctx.lineTo(cx + lebar * 0.22, k.atas + tinggi * 0.14);
            ctx.lineTo(k.kanan, k.atas + tinggi * 0.28);
            ctx.lineTo(k.kanan, yAlas);
            ctx.closePath();
            ctx.stroke();
            kotak(ctx, cx - lebar * 0.24, k.atas, lebar * 0.48, tinggi * 0.14, { isi: c.lime });
        }
        ctx.restore();
    };

    const gambar = (ctx: Ctx, w: number, h: number) => {
        const c = warnaSim();
        const u = jepit(w / 42, 7, 14);
        const yDasar = h - 96;
        const pX = w * 0.34;
        const tiangPiring = 52;
        // Cukup ruang di atas piring untuk benda tertinggi (botol)
        const pY = Math.round(Math.max(tiangPiring + 7 * u + 16, yDasar * 0.5));
        const xs0 = pX + w * 0.06;
        const x2 = w * 0.84;
        const xs1 = x2 - 24;
        const xUjung = w * 0.9;
        const lp = xUjung - pX;
        const spasi = jepit(h * 0.026, 8, 12);
        const jarakBaris = Math.round(jepit(h * 0.07, 26, 38));
        const baris: Record<Lengan, number> = { belakang: pY - jarakBaris, tengah: pY, depan: pY + jarakBaris };
        const xPiring = w * 0.14;
        const lebarPiring = Math.max(70, w * 0.2);

        // Meja benda di bawah
        const yMeja = h - 26;
        const lebarSlot = (w - 20) / DAFTAR_BENDA.length;
        const slot = DAFTAR_BENDA.map((id, i) => {
            const sk = Math.min(1, (lebarSlot - 10) / (BENDA[id].lebar * u), 44 / (BENDA[id].tinggi * u));
            return { id, cx: 10 + lebarSlot * (i + 0.5), yAlas: yMeja, sk };
        });
        const t: Tata = { u, pX, pY, xs0, xs1, baris, lp, spasi, xPiring, lebarPiring, tiangPiring, yDasar, slot };
        tataRef.current = t;
        const th = sudutKini(t);
        const s = seretRef.current;

        // Alas neraca, tiang tumpu, dan tiang pelat skala jarum
        kotak(ctx, w * 0.03, yDasar, w * 0.94, 12, { isi: c.kisi, tebal: 2 });
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pX - 24, yDasar);
        ctx.lineTo(pX - 6, pY + 4);
        ctx.lineTo(pX + 6, pY + 4);
        ctx.lineTo(pX + 24, yDasar);
        ctx.closePath();
        ctx.fillStyle = c.kisi;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = c.gelap;
        ctx.stroke();
        ctx.restore();
        const xPelat = xUjung + 4;
        const tinggiPelat = (SKALA_MAKS + 0.9) * spasi;
        kotak(ctx, xPelat + 6, pY + tinggiPelat, 8, yDasar - pY - tinggiPelat, { isi: c.kisi, tebal: 2 });
        kotak(ctx, xPelat, pY - tinggiPelat, 20, tinggiPelat * 2, { isi: c.krem, tebal: 2 });
        for (let k = -SKALA_MAKS; k <= SKALA_MAKS; k++) {
            const y = pY - k * spasi;
            garis(ctx, xPelat, y, xPelat + (k === 0 ? 14 : 6), y, { tebal: k === 0 ? 2.5 : 1.2 });
        }
        label(ctx, '0', xPelat + 24, pY, { ukuran: 12 });

        // Piring: titik gantungnya ikut lengan, piringnya tetap mendatar
        const p = posisiPiring(t);
        garis(ctx, p.x, p.yGantung, p.x, p.yPiring, { tebal: 3 });
        kotak(ctx, p.x - lebarPiring / 2, p.yPiring, lebarPiring, 6, { isi: c.kisi, tebal: 2 });

        // Lengan (berputar terhadap titik tumpu)
        ctx.save();
        ctx.translate(pX, pY);
        ctx.rotate(-th);
        ctx.translate(-pX, -pY);
        kotak(ctx, xPiring - 6, pY - 5, pX - xPiring + 6, 10, { isi: c.kisi, tebal: 2 });
        kotak(ctx, pX - 10, pY - jarakBaris - 12, xs0 - pX, jarakBaris * 2 + 24, { isi: c.kisi, tebal: 2 });
        kotak(ctx, xs1 + 14, pY - jarakBaris - 12, x2 - xs1 - 14, jarakBaris * 2 + 24, { isi: c.kisi, tebal: 2 });
        // Jarum
        ctx.beginPath();
        ctx.moveTo(x2, pY - 4);
        ctx.lineTo(xUjung, pY);
        ctx.lineTo(x2, pY + 4);
        ctx.closePath();
        ctx.fillStyle = c.gelap;
        ctx.fill();

        const panjangSkala = xs1 - xs0;
        for (const lengan of URUTAN_LENGAN) {
            const yb = baris[lengan];
            const { maks } = LENGAN[lengan];
            const X = (g: number) => xs0 + (g / maks) * panjangSkala;
            kotak(ctx, xs0 - 8, yb - 6, panjangSkala + 16, 12, { isi: c.latar, tebal: 2 });
            if (lengan === 'depan') {
                const halus = panjangSkala / 100 >= 3.5;
                for (let k = 0; k <= 100; k += halus ? 1 : 5) {
                    const panjang = k % 10 === 0 ? 7 : k % 5 === 0 ? 5 : 3;
                    garis(ctx, X(k / 10), yb - 6, X(k / 10), yb - 6 + panjang, { tebal: 1 });
                    if (k % 10 === 0) label(ctx, String(k / 10), X(k / 10), yb - 8, { rata: 'center', dasar: 'bottom', ukuran: 9, tebal: 600 });
                }
            } else {
                const langkah = LENGAN[lengan].langkah;
                const jarangkan = lengan === 'belakang' && panjangSkala / 10 < 22;
                for (let g = 0; g <= maks; g += langkah) {
                    // Takik berbentuk V tempat anting berhenti
                    ctx.beginPath();
                    ctx.moveTo(X(g) - 3, yb - 6);
                    ctx.lineTo(X(g), yb - 1);
                    ctx.lineTo(X(g) + 3, yb - 6);
                    ctx.lineWidth = 1.2;
                    ctx.strokeStyle = c.gelap;
                    ctx.stroke();
                    if (!jarangkan || (g / langkah) % 2 === 0) {
                        label(ctx, String(g), X(g), yb - 8, { rata: 'center', dasar: 'bottom', ukuran: 9, tebal: 600 });
                    }
                }
            }
            // Anting
            const nilai = lengan === 'depan' ? anting.depan10 / 10 : anting[lengan];
            const xa = X(nilai);
            const lebarA = lengan === 'depan' ? 8 : 12;
            kotak(ctx, xa - lebarA / 2, yb - 9, lebarA, 18, { isi: c.oranye, tebal: 2 });
            garis(ctx, xa, yb - 9, xa, yb + 9, { tebal: 1.5 });
        }
        ctx.restore();

        // Poros titik tumpu
        bulat(ctx, pX, pY, 4, { isi: c.gelap, tebal: 1 });

        // Benda di piring
        if (diPiring !== 'kosong' && !(s.jenis === 'benda' && s.id === diPiring)) {
            gambarBenda(ctx, diPiring, p.x, p.yPiring, 1, u);
        }

        // Meja dan benda-benda di atasnya
        garis(ctx, 0, yMeja + 1, w, yMeja + 1, { tebal: 2.5 });
        label(ctx, 'Seret benda ke piring neraca', 10, yDasar + 26, { ukuran: 11, tebal: 600, warna: c.redup });
        for (const sl of slot) {
            const sedangDiseret = s.jenis === 'benda' && s.id === sl.id;
            if (sl.id === diPiring || sedangDiseret) {
                const k = kotakBenda(sl.id, sl.cx, sl.yAlas, sl.sk, u);
                ctx.save();
                ctx.setLineDash([4, 3]);
                ctx.strokeStyle = c.redup;
                ctx.lineWidth = 1.5;
                ctx.strokeRect(k.kiri, k.atas, k.kanan - k.kiri, k.bawah - k.atas);
                ctx.restore();
            } else {
                gambarBenda(ctx, sl.id, sl.cx, sl.yAlas, sl.sk, u);
            }
            label(ctx, BENDA[sl.id].nama, sl.cx, yMeja + 12, { rata: 'center', ukuran: 10, tebal: 600 });
        }

        // Benda yang sedang diseret
        if (s.jenis === 'benda') {
            gambarBenda(ctx, s.id, s.x - s.dx, s.y - s.dy, 1, u);
        }
    };

    /* ----- Rumus dengan angka saat ini ----- */

    const mDepan = anting.depan10 / 10;
    const barisRumus: BarisRumus[] = [
        {
            mathml: `${mi('m')}${mo('=')}${msub(mi('m'), mtext('tengah'))}${mo('+')}${msub(mi('m'), mtext('belakang'))}${mo('+')}${msub(mi('m'), mtext('depan'))}`,
            baca: 'massa sama dengan bacaan lengan tengah ditambah lengan belakang ditambah lengan depan',
        },
        {
            mathml: `${mo('=')}${mn(anting.tengah)}${mo('+')}${mn(anting.belakang)}${mo('+')}${mn(angkaTetap(mDepan, 1))}${mo('=')}${mn(angkaTetap(anting10 / 10, 1))}${mtext('g')}`,
            baca: `sama dengan ${anting.tengah} ditambah ${anting.belakang} ditambah ${angka(mDepan, 1)}, yaitu ${angka(anting10 / 10, 1)} gram`,
        },
    ];

    const catatanRumus = 'Jumlah ini sama dengan massa benda hanya kalau jarum tepat menunjuk nol.';

    const keadaanJarum = target === 0 ? 'tepat di nol' : target > 0 ? 'di atas nol' : 'di bawah nol';

    /* ----- Ringkasan untuk pembaca layar ----- */

    const deskripsi = `Neraca tiga lengan. ${diPiring === 'kosong' ? 'Piring kosong.' : `${BENDA[diPiring].nama} ada di piring.`} Anting lengan tengah di ${anting.tengah} gram, lengan belakang di ${anting.belakang} gram, lengan depan di ${angka(mDepan, 1)} gram. Jarum ${keadaanJarum}${target !== 0 ? `, menyimpang ${angka(Math.abs(target), 1)} skala` : ''}. Seret benda dari meja ke piring dan seret anting di sepanjang lengan, atau pakai pengatur di samping.`;

    return (
        <SimShell
            panggung={<Panggung gambar={gambar} deskripsi={deskripsi} onTunjuk={tunjuk} rasio={16 / 11} tinggiMin={380} />}
            kendaliPutar={
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <Tombol jenis="utama" onClick={catat} nonaktif={diPiring === 'kosong'}>
                            <IconClipboardPlus size={18} stroke={2.5} aria-hidden="true" />
                            Catat simpangan jarum
                        </Tombol>
                        <Tombol onClick={acakLagi}>
                            <IconDice size={18} stroke={2.5} aria-hidden="true" />
                            Massa benda baru
                        </Tombol>
                        <p className="text-xs text-muted basis-full">Geser anting lengan tengah dulu, lalu lengan belakang, baru lengan depan. Kalau jarum turun di bawah nol, mundurkan anting yang terakhir digeser satu takik.</p>
                    </div>
                    <PeriksaBacaan
                        label={diPiring === 'kosong' ? 'Massa benda' : `Berapa massa ${BENDA[diPiring].nama.toLowerCase()}?`}
                        satuan="g"
                        nilai={jawaban}
                        onUbah={setJawaban}
                        onPeriksa={periksa}
                        umpan={umpan}
                    />
                </div>
            }
            bacaan={
                <BarisBacaan>
                    <Bacaan label="Di piring" nilai={diPiring === 'kosong' ? 'kosong' : BENDA[diPiring].nama} />
                    <Bacaan label="Jumlah bacaan lengan" nilai={angkaTetap(anting10 / 10, 1)} satuan="g" />
                    <Bacaan label="Jarum" nilai={keadaanJarum} sorot={seimbang && diPiring !== 'kosong' ? 'lime' : undefined} />
                    <Bacaan label="Benda ditimbang" nilai={String(benar.size)} satuan="benar" />
                </BarisBacaan>
            }
            pengatur={
                <>
                    <Pilihan
                        label="Benda di piring"
                        nilai={diPiring}
                        pilihan={[{ nilai: 'kosong' as IsiPiring, label: 'Kosong' }, ...DAFTAR_BENDA.map((id) => ({ nilai: id as IsiPiring, label: BENDA[id].nama }))]}
                        onUbah={taruh}
                    />
                    <Slider label="Lengan tengah" nilai={anting.tengah} min={0} maks={500} langkah={100} satuan="g" onUbah={(v) => ubahAnting('tengah', v)} catatan="Takik tiap 100 g." />
                    <Slider label="Lengan belakang" nilai={anting.belakang} min={0} maks={100} langkah={10} satuan="g" onUbah={(v) => ubahAnting('belakang', v)} catatan="Takik tiap 10 g." />
                    <Slider label="Lengan depan" nilai={mDepan} min={0} maks={10} langkah={0.1} desimal={1} satuan="g" onUbah={(v) => ubahAnting('depan', v)} catatan="Bisa digeser bebas, skala terkecil 0,1 g." />
                </>
            }
            rumus={<RumusHidup baris={barisRumus} catatan={catatanRumus} />}
            selidiki={
                <SelidikiHubungan
                    bebas={BEBAS}
                    terikat={TERIKAT}
                    tetap={['mBenda']}
                    percobaan={percobaan}
                    onHapus={() => setPercobaan([])}
                    ajakan="Taruh satu benda dan seimbangkan dengan lengan tengah dan belakang. Lalu geser anting depan sedikit demi sedikit dan tekan Catat tiap kali."
                />
            }
            tantangan={<Tantangan daftar={TANTANGAN} selesai={selesai} />}
        />
    );
}
