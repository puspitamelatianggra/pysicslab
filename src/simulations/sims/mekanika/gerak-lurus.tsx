/* ============================================================
   SIMULASI: Gerak Lurus (Bab 1-2)
   ============================================================
   Susunan file mengikuti gerak-parabola.tsx:
   1. Fungsi fisika murni (tanpa React), supaya mudah diperiksa.
   2. Komponen: state pengatur → keadaan gerak (useRef) → loop → gambar → <SimShell>.

   Hubungan yang harus bisa ditemukan siswa:
   - a = 0 (GLB): jarak antarcap tetap dan kecepatan tidak berubah
   - a ≠ 0 (GLBB): jarak antarcap bertambah (atau berkurang) sama besar tiap selang, a·Δt²;
     dari diam dengan selang 1 s perbandingannya 1 : 3 : 5 : 7
   - a naik → kecepatan akhir naik sebanding
   - dari diam, t jadi 2 kali → perpindahan jadi 4 kali (sebanding t²)
   - a negatif → mobil melambat, berhenti sesaat, lalu berbalik arah
   - luas di bawah grafik v–t sama dengan perpindahan
   - posisi awal s₀ tidak mengubah perpindahan
   ============================================================ */

import { IconChartDots } from '@tabler/icons-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    angka, angkaTetap, buatSkala, bulat, Ctx, gambarGrafik, garis, jepit, kotak, label, langkahBagus,
    OpsiGrafik, panah, Seri, useSimLoop, warnaSim,
} from '../../engine';
import {
    Bacaan, BarisBacaan, BarisRumus, Besaran, GrafikHidup, mfrac, mi, mn, mo, mtext, msub, msup,
    Panel, Panggung, Percobaan, Pilihan, PlayBar, RumusHidup, Sakelar, SelidikiHubungan, SimShell,
    Slider, Tantangan, useTantangan,
} from '../../ui';

/* ---------- 1. Fisika ---------- */

export interface Mobil {
    s0: number; // posisi awal (m)
    v0: number; // kecepatan awal (m/s)
    a: number;  // percepatan (m/s²)
}

/** Posisi saat t: s = s₀ + v₀·t + ½·a·t² */
export function posisi(m: Mobil, t: number): number {
    return m.s0 + m.v0 * t + 0.5 * m.a * t * t;
}

/** Kecepatan saat t: v = v₀ + a·t */
export function kecepatan(m: Mobil, t: number): number {
    return m.v0 + m.a * t;
}

/** Perpindahan sejak awal sampai t: Δs = v₀·t + ½·a·t² */
export function perpindahan(m: Mobil, t: number): number {
    return m.v0 * t + 0.5 * m.a * t * t;
}

/** Kecepatan rata-rata = Δs / t (bernilai 0 saat t = 0) */
export function kecepatanRata(m: Mobil, t: number): number {
    return t > 0 ? perpindahan(m, t) / t : 0;
}

/** Saat mobil berhenti sesaat (v = 0) setelah gerak dimulai. null kalau tidak pernah berhenti. */
export function waktuBerhenti(m: Mobil): number | null {
    if (m.a === 0) return null;
    const t = -m.v0 / m.a;
    return t > 1e-9 ? t : null;
}

/** Luas di bawah kurva v–t dari 0 sampai t (selalu sama dengan perpindahan). Dihitung dengan trapesium. */
export function luasVT(m: Mobil, t: number, n = 400): number {
    let luas = 0;
    const dt = t / n;
    for (let i = 0; i < n; i++) {
        luas += 0.5 * (kecepatan(m, i * dt) + kecepatan(m, (i + 1) * dt)) * dt;
    }
    return luas;
}

/** Cap pita ketik: posisi mobil tiap `selang` detik, mulai t = 0 sampai `lama`. */
export function titikCap(m: Mobil, lama: number, selang: number): { t: number; s: number }[] {
    const jumlah = Math.floor(lama / selang + 1e-9);
    const hasil = [];
    for (let n = 0; n <= jumlah; n++) hasil.push({ t: n * selang, s: posisi(m, n * selang) });
    return hasil;
}

/**
 * Jarak antarcap: perpindahan selama tiap selang, Δsₙ = s(n·Δt) − s((n−1)·Δt).
 * GLB: semua sama. GLBB dari diam dengan selang 1 s: ½a·(1, 3, 5, 7, …), selisih tiap selang a·Δt².
 */
export function jarakAntarcap(m: Mobil, lama: number, selang: number): number[] {
    const cap = titikCap(m, lama, selang);
    return cap.slice(1).map((c, i) => c.s - cap[i].s);
}

/* ---------- 2. Komponen ---------- */

type Status = 'siap' | 'jalan' | 'selesai';
type Grafik = 's' | 'v' | 'a' | 'pita';

const BEBAS: Besaran[] = [
    { id: 'v0', label: 'kecepatan awal', simbol: 'v₀', satuan: 'm/s', desimal: 0 },
    { id: 'a', label: 'percepatan', simbol: 'a', satuan: 'm/s²', desimal: 1 },
    { id: 't', label: 'lama gerak', simbol: 't', satuan: 's', desimal: 0 },
];

const TERIKAT: Besaran[] = [
    { id: 'ds', label: 'perpindahan', simbol: 'Δs', satuan: 'm', desimal: 1 },
    { id: 'v', label: 'kecepatan akhir', simbol: 'v', satuan: 'm/s', desimal: 1 },
    { id: 'vrata', label: 'kecepatan rata-rata', simbol: 'v rata-rata', satuan: 'm/s', desimal: 1 },
];

const TANTANGAN = [
    { id: 'glb50', teks: 'Buat mobil menempuh tepat 50 m dalam 5 s dengan GLB (percepatan nol). Jalankan sampai selesai.' },
    { id: 'diam20', teks: 'Mobil mulai dari diam. Atur percepatan dan lama gerak supaya kecepatannya tepat 20 m/s di akhir gerak.' },
    { id: 'balik', teks: 'Buat mobil berhenti sesaat, lalu kembali sampai melewati atau tiba di posisi awalnya sebelum gerak selesai.' },
];

const PILIHAN_PANDANG = [40, 80, 150, 250, 400, 600]; // lebar lintasan dalam meter
const PX_PER_MS = 2.2; // panjang panah kecepatan: piksel per (m/s)
const PX_PER_A = 9; // panjang panah percepatan: piksel per (m/s²)
const BATAS_PANAH = 80;
const TINGGI_BARIS_PITA = 30; // px, satu baris cap di pita ketik
const RUANG_MOBIL = 62; // tinggi mobil + dua panah pada skala k = 1 (px)

/** Bilangan di MathML; bilangan negatif diberi kurung supaya tanda tidak tertukar dengan operator. */
function bil(x: number, desimal = 1): string {
    const teks = mn(angka(x, desimal));
    return x < -1e-9 ? `${mo('(')}${teks}${mo(')')}` : teks;
}

export default function GerakLurus() {
    // Pengatur
    const [v0, setV0] = useState(0);
    const [a, setA] = useState(2);
    const [s0, setS0] = useState(0);
    const [lama, setLama] = useState(5);
    const [banding, setBanding] = useState(false);
    const [v02, setV02] = useState(10);
    const [a2, setA2] = useState(0);
    const [selang, setSelang] = useState(1);
    const [grafik, setGrafik] = useState<Grafik>('v');

    const mobil1: Mobil = useMemo(() => ({ s0, v0, a }), [s0, v0, a]);
    const mobil2: Mobil = useMemo(() => ({ s0, v0: v02, a: a2 }), [s0, v02, a2]);

    // Keadaan gerak
    const tRef = useRef(0);
    const statusRef = useRef<Status>('siap');
    const [status, setStatus] = useState<Status>('siap');
    const aturStatus = (s: Status) => {
        statusRef.current = s;
        setStatus(s);
    };

    const [percobaan, setPercobaan] = useState<Percobaan[]>([]);
    const [selesai, tandai] = useTantangan();

    const loop = useSimLoop((dt) => {
        if (statusRef.current === 'selesai') return;
        if (statusRef.current === 'siap') aturStatus('jalan');
        tRef.current += dt;
        if (tRef.current >= lama - 1e-9) {
            tRef.current = lama;
            saatSelesai();
        }
    });

    function saatSelesai() {
        aturStatus('selesai');
        loop.jeda();
        const ds = perpindahan(mobil1, lama);
        const vAkhir = kecepatan(mobil1, lama);
        setPercobaan((p) => [...p, {
            nilai: { v0, a, t: lama, s0, ds, v: vAkhir, vrata: ds / lama },
        }]);

        // Periksa tantangan
        if (a === 0 && lama === 5 && Math.abs(ds - 50) < 1e-6) tandai('glb50');
        if (v0 === 0 && Math.abs(vAkhir - 20) < 1e-6) tandai('diam20');
        const tb = waktuBerhenti(mobil1);
        if (tb !== null && tb < lama - 1e-9 && ds <= 1e-9) tandai('balik');
    }

    // Pengatur diubah: mobil kembali ke garis start
    useEffect(() => {
        tRef.current = 0;
        aturStatus('siap');
        loop.jeda();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [v0, a, s0, lama, banding, v02, a2]);

    const mulai = () => {
        if (statusRef.current === 'selesai') {
            tRef.current = 0;
            aturStatus('siap');
        }
        loop.mainkan();
    };

    const ulang = () => {
        tRef.current = 0;
        aturStatus('siap');
        loop.jeda();
    };

    // Data untuk bacaan dan rumus (diperbarui sekitar 12 kali per detik lewat loop.denyut)
    const t = tRef.current;
    const sKini = posisi(mobil1, t);
    const vKini = kecepatan(mobil1, t);
    const dsKini = perpindahan(mobil1, t);
    const tBerhenti = waktuBerhenti(mobil1);

    /* ----- Rentang tampilan yang tetap selama percobaan ----- */

    const rentang = useMemo(() => {
        const daftar = banding ? [mobil1, mobil2] : [mobil1];
        let sLo = Infinity, sHi = -Infinity, vLo = Infinity, vHi = -Infinity;
        for (const m of daftar) {
            for (let i = 0; i <= 100; i++) {
                const tt = (lama * i) / 100;
                sLo = Math.min(sLo, posisi(m, tt));
                sHi = Math.max(sHi, posisi(m, tt));
                vLo = Math.min(vLo, kecepatan(m, tt));
                vHi = Math.max(vHi, kecepatan(m, tt));
            }
            // titik balik di antara dua cuplikan
            const tb = waktuBerhenti(m);
            if (tb !== null && tb < lama) {
                sLo = Math.min(sLo, posisi(m, tb));
                sHi = Math.max(sHi, posisi(m, tb));
            }
        }
        return { sLo, sHi, vLo, vHi };
    }, [mobil1, mobil2, banding, lama]);

    /* ----- Gambar panggung ----- */

    const gambar = (ctx: Ctx, w: number, h: number) => {
        const c = warnaSim();
        const tt = tRef.current;
        const pad = { kiri: 20, kanan: 20, atas: 8, bawah: 30 };

        // Pilih lebar pandang tetap yang memuat seluruh lintasan, termasuk bagian negatif
        const lo = Math.min(0, rentang.sLo) - 6;
        const hi = Math.max(rentang.sHi, 10) + 6;
        const perlu = hi - lo;
        const lebar = PILIHAN_PANDANG.find((p) => p >= perlu) ?? Math.ceil(perlu / 100) * 100;
        const xMin = lo - (lebar - perlu) / 2;
        const s = buatSkala({ w, h, pad, xMin, xMaks: xMin + lebar, yMin: 0, yMaks: 1 });

        // Penggaris meter di bawah lintasan
        const yPenggaris = s.bawah;
        const langkah = langkahBagus(lebar, Math.max(3, Math.round((s.kanan - s.kiri) / 70)));
        for (let v = Math.ceil(s.xMin / langkah) * langkah; v <= s.xMaks + 1e-9; v += langkah) {
            const px = s.x(v);
            garis(ctx, px, s.atas, px, yPenggaris, { warna: c.kisi, tebal: 1 });
            garis(ctx, px, yPenggaris, px, yPenggaris + 5, { tebal: 2 });
            label(ctx, angka(v, 0), px, yPenggaris + 8, { rata: 'center', dasar: 'top', ukuran: 11, tebal: 500, warna: c.redup });
        }
        garis(ctx, s.kiri, yPenggaris, s.kanan, yPenggaris, { tebal: 2 });
        label(ctx, 'm', s.kanan, yPenggaris - 8, { rata: 'right', ukuran: 11 });

        // Tiap lajur: ruang mobil dan panah, lintasan, lalu pita ketik di bawahnya.
        // Pita mendapat baris kedua kalau mobil berbalik arah, supaya cap sesudah balik tidak menimpa cap lama.
        const JARAK_PITA = 8; // px dari lintasan ke pita
        const RUANG_NAMA = 20; // px untuk keterangan di bawah pita
        const jalur = (banding
            ? [{ m: mobil1, warna: c.lime, nama: 'Mobil 1' }, { m: mobil2, warna: c.biru, nama: 'Mobil 2' }]
            : [{ m: mobil1, warna: c.lime, nama: 'Mobil' }]
        ).map((j) => {
            const tb = waktuBerhenti(j.m);
            const balik = tb !== null && tb < lama - 1e-9;
            return { ...j, tb: tb ?? Infinity, balik, tinggiPita: (balik ? 2 : 1) * TINGGI_BARIS_PITA };
        });

        // Ukuran mobil mengikuti ruang yang tersisa setelah pita, paling besar 20% tinggi panggung (15% untuk dua lajur).
        // k = faktor skala terhadap mobil rancangan setinggi 29 px.
        const tersedia = yPenggaris - 12 - 8;
        const tetap = jalur.reduce((jml, j) => jml + JARAK_PITA + j.tinggiPita + RUANG_NAMA, 0);
        const kMaks = Math.max(26, h * (banding ? 0.15 : 0.2)) / 29;
        const k = jepit((tersedia - tetap) / (RUANG_MOBIL * jalur.length), 0.8, kMaks);
        const celah = Math.max(0, (tersedia - tetap - RUANG_MOBIL * k * jalur.length) / (jalur.length + 1));
        const ukuranTeks = Math.round(Math.min(18, 11 + k * 2));
        const tebalPanah = Math.min(5, 2 + k);

        let kursor = 8 + celah;
        for (const j of jalur) {
            const y = kursor + RUANG_MOBIL * k;
            const atasPita = y + JARAK_PITA;
            kursor = atasPita + j.tinggiPita + RUANG_NAMA + celah;

            // Lintasan
            garis(ctx, s.kiri, y, s.kanan, y, { tebal: 3 });

            // Pita ketik
            kotak(ctx, s.kiri, atasPita, s.kanan - s.kiri, j.tinggiPita, { isi: c.krem, tebal: 2 });
            if (j.balik) {
                garis(ctx, s.kiri, atasPita + TINGGI_BARIS_PITA, s.kanan, atasPita + TINGGI_BARIS_PITA, { warna: c.kisi, tebal: 1.5, putus: [5, 4] });
            }
            label(
                ctx,
                `${j.nama}: cap tiap ${angka(selang, 1)} s${j.balik ? ', baris bawah setelah berbalik' : ''}`,
                s.kiri + 2, atasPita + j.tinggiPita + 11,
                { ukuran: 11, tebal: 600, warna: c.redup },
            );

            // Garis start
            const xs = s.x(j.m.s0);
            garis(ctx, xs, y - 34 * k, xs, y, { tebal: 1.5, putus: [4, 3] });

            // Titik balik: garis putus melintang pita
            if (j.balik && tt >= j.tb) {
                const xb = s.x(posisi(j.m, j.tb));
                garis(ctx, xb, atasPita, xb, atasPita + j.tinggiPita, { tebal: 2, putus: [4, 3] });
            }

            // Cap yang waktunya sudah lewat. Jarak antarcap ditulis kalau celahnya cukup lebar.
            const cap = titikCap(j.m, lama, selang).filter((p) => p.t <= tt + 1e-9);
            const barisCap = (t: number) => (j.balik && t > j.tb + 1e-9 ? 1 : 0);
            const yCap = (t: number) => atasPita + barisCap(t) * TINGGI_BARIS_PITA + 10;
            for (let i = 1; i < cap.length; i++) {
                const p0 = cap[i - 1];
                const p1 = cap[i];
                if (barisCap(p0.t) !== barisCap(p1.t)) continue;
                const x0 = s.x(p0.s);
                const x1 = s.x(p1.s);
                if (Math.abs(x1 - x0) < 34) continue;
                label(ctx, `${angka(Math.abs(p1.s - p0.s), 2)} m`, (x0 + x1) / 2, yCap(p1.t) + 11, {
                    rata: 'center', ukuran: 10, tebal: 600,
                });
            }
            for (const p of cap) bulat(ctx, s.x(p.s), yCap(p.t), 4, { isi: c.gelap, tebal: 1 });

            // Mobil: kotak + roda, menghadap ke arah kecepatan
            const x = s.x(posisi(j.m, tt));
            const v = kecepatan(j.m, tt);
            const arah = v < -1e-9 ? -1 : 1;
            kotak(ctx, x - 18 * k, y - 21 * k, 36 * k, 12 * k, { isi: j.warna, tebal: 2.5 });
            kotak(ctx, x - 9 * k + arah * 4 * k, y - 29 * k, 18 * k, 8 * k, { isi: c.krem, tebal: 2.5 });
            bulat(ctx, x - 10 * k, y - 5 * k, 5 * k, { isi: c.krem, tebal: 2.5 });
            bulat(ctx, x + 10 * k, y - 5 * k, 5 * k, { isi: c.krem, tebal: 2.5 });

            // Panah kecepatan (gelap) dan percepatan (oranye) di atas mobil
            const batas = BATAS_PANAH * k;
            const pv = jepit(v * PX_PER_MS * k, -batas, batas);
            const pa = jepit(j.m.a * PX_PER_A * k, -batas, batas);
            const yv = y - 41 * k;
            const ya = y - 54 * k - 4;
            panah(ctx, x, yv, x + pv, yv, { tebal: tebalPanah });
            if (Math.abs(pv) >= 4) label(ctx, 'v', x + pv + (pv > 0 ? 8 : -8), yv, { rata: pv > 0 ? 'left' : 'right', ukuran: ukuranTeks });
            panah(ctx, x, ya, x + pa, ya, { warna: c.oranye, tebal: tebalPanah });
            if (Math.abs(pa) >= 4) label(ctx, 'a', x + pa + (pa > 0 ? 8 : -8), ya, { rata: pa > 0 ? 'left' : 'right', ukuran: ukuranTeks });
        }

        // Keterangan keadaan penting
        if (!banding && tBerhenti !== null && tBerhenti < lama && tt >= tBerhenti) {
            label(ctx, 'berhenti lalu berbalik', s.kanan, s.atas + 10, { rata: 'right', ukuran: 12, latar: c.lime });
        }
    };

    /* ----- Grafik terhadap waktu ----- */

    /** Titik grafik dari t = 0 sampai waktu sekarang. */
    const cuplik = (m: Mobil, fungsi: (m: Mobil, t: number) => number) => {
        const tt = tRef.current;
        const n = Math.max(1, Math.ceil(tt / 0.1));
        const hasil = [];
        for (let i = 0; i <= n; i++) {
            const x = (tt * i) / n;
            hasil.push({ x, y: fungsi(m, x) });
        }
        return hasil;
    };

    const opsiGrafik = (jenis: Grafik): OpsiGrafik => {
        const c = warnaSim();
        const tt = tRef.current;
        const fungsi = jenis === 's' ? posisi : jenis === 'v' ? kecepatan : (m: Mobil) => m.a;
        const seri: Seri[] = [{ nama: 'Mobil 1', titik: cuplik(mobil1, fungsi) }];
        if (banding) seri.push({ nama: 'Mobil 2', titik: cuplik(mobil2, fungsi), warna: c.biru });
        let yMin: number, yMaks: number, labelY: string;
        if (jenis === 's') {
            yMin = Math.min(0, rentang.sLo) - 1;
            yMaks = rentang.sHi * 1.08 + 1;
            labelY = 's (m)';
        } else if (jenis === 'v') {
            yMin = Math.min(0, rentang.vLo) * 1.1 - (rentang.vLo < 0 ? 1 : 0);
            yMaks = Math.max(rentang.vHi, 1) * 1.1 + 1;
            labelY = 'v (m/s)';
        } else {
            yMin = -4.8;
            yMaks = 4.8;
            labelY = 'a (m/s²)';
        }
        const penanda: NonNullable<OpsiGrafik['penanda']> = [{ x: tt, y: fungsi(mobil1, tt) }];
        if (banding) penanda.push({ x: tt, y: fungsi(mobil2, tt), warna: c.biru });
        return { seri, penanda, labelX: 't (s)', labelY, xMin: 0, xMaks: lama, yMin, yMaks };
    };

    /** Grafik v–t dengan luas di bawah kurva diarsir (lime untuk positif, krem oranye untuk negatif). */
    const gambarVT = (ctx: Ctx, w: number, h: number) => {
        const c = warnaSim();
        const o = opsiGrafik('v');
        const tt = tRef.current;
        const s = buatSkala({
            w, h, xMin: 0, xMaks: lama, yMin: o.yMin as number, yMaks: o.yMaks as number,
            pad: { kiri: 46, kanan: 14, atas: 14, bawah: 30 },
        });
        if (tt > 0) {
            const titik = cuplik(mobil1, kecepatan);
            const isi = (atas: boolean, warna: string) => {
                ctx.save();
                ctx.beginPath();
                const y0 = s.y(0);
                if (atas) ctx.rect(s.kiri, s.atas, s.kanan - s.kiri, y0 - s.atas);
                else ctx.rect(s.kiri, y0, s.kanan - s.kiri, s.bawah - y0);
                ctx.clip();
                ctx.beginPath();
                ctx.moveTo(s.x(0), y0);
                for (const p of titik) ctx.lineTo(s.x(p.x), s.y(p.y));
                ctx.lineTo(s.x(tt), y0);
                ctx.closePath();
                ctx.fillStyle = warna;
                ctx.fill();
                ctx.restore();
            };
            isi(true, c.lime);
            isi(false, c.oranyeLembut);
        }
        gambarGrafik(ctx, w, h, o);
        const luas = perpindahan(mobil1, tt);
        label(ctx, `luas = Δs = ${angka(luas, 1)} m`, s.kiri + 8, s.atas + 10, { ukuran: 12, latar: c.lime });
    };

    /**
     * Potongan pita: pita ketik dipotong tiap selang lalu dijajarkan berdiri.
     * Tinggi tiap potongan = jarak antarcap. GLB: sama tinggi. GLBB: bertangga.
     * Hanya selang yang sudah selesai yang digambar, seperti pita yang sudah keluar dari pengetik.
     */
    const jarak1 = useMemo(() => jarakAntarcap(mobil1, lama, selang), [mobil1, lama, selang]);
    const jarak2 = useMemo(() => jarakAntarcap(mobil2, lama, selang), [mobil2, lama, selang]);

    const gambarPita = (ctx: Ctx, w: number, h: number) => {
        const c = warnaSim();
        const tt = tRef.current;
        const semua = banding ? [...jarak1, ...jarak2] : jarak1;
        const atas = Math.max(0, ...semua);
        const bawah = Math.min(0, ...semua);
        const ruang = Math.max(atas - bawah, 1) * 0.12;
        const o: OpsiGrafik = {
            seri: [], labelX: 't (s)', labelY: 'Δs (m)',
            xMin: 0, xMaks: lama, yMin: bawah < 0 ? bawah - ruang : 0, yMaks: atas + ruang + (atas > 0 ? 0 : 1),
        };
        const s = buatSkala({
            w, h, xMin: 0, xMaks: lama, yMin: o.yMin as number, yMaks: o.yMaks as number,
            pad: { kiri: 46, kanan: 14, atas: 14, bawah: 30 },
        });
        gambarGrafik(ctx, w, h, o);

        const daftar = banding ? [{ d: jarak1, isi: c.lime }, { d: jarak2, isi: c.biru }] : [{ d: jarak1, isi: c.lime }];
        const lebarSelang = s.x(selang) - s.x(0);
        const lebarBatang = (lebarSelang - 4) / daftar.length;
        const y0 = s.y(0);
        daftar.forEach(({ d, isi }, urut) => {
            d.forEach((ds, i) => {
                if ((i + 1) * selang > tt + 1e-9) return;
                const x = s.x(i * selang) + 2 + urut * lebarBatang;
                const y = s.y(ds);
                kotak(ctx, x, Math.min(y, y0), lebarBatang, Math.abs(y - y0), { isi, tebal: 2 });
                // Cap di ujung potongan
                bulat(ctx, x + lebarBatang / 2, y, 3, { isi: c.gelap, tebal: 1 });
                if (lebarBatang >= 26 && Math.abs(y - y0) >= 4) {
                    label(ctx, angka(ds, 2), x + lebarBatang / 2, ds >= 0 ? y - 9 : y + 9, { rata: 'center', ukuran: 10, tebal: 600 });
                }
            });
        });
        garis(ctx, s.kiri, y0, s.kanan, y0, { tebal: 2 });
    };

    /* ----- Rumus dengan angka saat ini ----- */

    const S0 = msub(mi('s'), mn(0));
    const V0 = msub(mi('v'), mn(0));
    const setengah = mfrac(mn(1), mn(2));
    const tTampil = angka(t, 2);
    const barisRumus: BarisRumus[] = [
        {
            mathml: `${mi('v')}${mo('=')}${V0}${mo('+')}${mi('a')}${mo('·')}${mi('t')}`,
            baca: 'v sama dengan v nol ditambah a kali t',
        },
        {
            mathml: `${mo('=')}${bil(v0, 0)}${mo('+')}${bil(a)}${mo('·')}${mn(tTampil)}${mo('=')}${mn(angka(vKini, 1))}${mtext('m/s')}`,
            baca: `sama dengan ${angka(v0, 0)} ditambah ${angka(a, 1)} kali ${tTampil}, yaitu ${angka(vKini, 1)} meter per sekon`,
        },
        {
            mathml: `${mi('s')}${mo('=')}${S0}${mo('+')}${V0}${mi('t')}${mo('+')}${setengah}${mi('a')}${msup(mi('t'), mn(2))}`,
            baca: 's sama dengan s nol ditambah v nol t ditambah setengah a t kuadrat',
        },
        {
            mathml: `${mo('=')}${bil(s0, 0)}${mo('+')}${bil(v0, 0)}${mo('·')}${mn(tTampil)}${mo('+')}${setengah}${mo('·')}${bil(a)}${mo('·')}${msup(mn(tTampil), mn(2))}`,
            baca: `sama dengan ${angka(s0, 0)} ditambah ${angka(v0, 0)} kali ${tTampil} ditambah setengah kali ${angka(a, 1)} kali ${tTampil} kuadrat`,
        },
        {
            mathml: `${mo('=')}${mn(angka(sKini, 1))}${mtext('m')}`,
            baca: `sama dengan ${angka(sKini, 1)} meter`,
        },
    ];

    const catatanRumus = a === 0
        ? 'Percepatan nol berarti GLB: v tetap sama dengan v₀ dan s bertambah teratur.'
        : 'Dengan a tetap, v berubah teratur (GLBB). Suku ½at² membuat s tidak berubah teratur.';

    /* ----- Ringkasan untuk pembaca layar ----- */

    const selisihCap = a * selang * selang; // perubahan jarak antarcap tiap selang
    const teksPita = a === 0
        ? `Di pita ketik, jarak antarcap tetap ${angka(Math.abs(jarak1[0] ?? 0), 2)} meter.`
        : `Di pita ketik, jarak antarcap ${selisihCap > 0 ? 'bertambah' : 'berkurang'} ${angka(Math.abs(selisihCap), 2)} meter tiap selang ${angka(selang, 1)} sekon.`;

    const deskripsi = (status === 'selesai'
        ? `Mobil selesai bergerak ${lama} sekon. Perpindahan ${angka(dsKini, 1)} meter, kecepatan akhir ${angka(vKini, 1)} meter per sekon.`
        : status === 'jalan'
            ? `Mobil sedang bergerak. Waktu ${angka(t, 1)} sekon, posisi ${angka(sKini, 1)} meter, kecepatan ${angka(vKini, 1)} meter per sekon, percepatan ${angka(a, 1)} meter per sekon kuadrat.`
            : `Mobil siap di posisi ${angka(s0, 0)} meter dengan kecepatan awal ${angka(v0, 0)} meter per sekon dan percepatan ${angka(a, 1)} meter per sekon kuadrat.${banding ? ' Ada mobil pembanding di lajur kedua.' : ''}`) + ` ${teksPita}`;

    const deskripsiGrafik = grafik === 's'
        ? `Grafik posisi terhadap waktu. Saat ini t ${angka(t, 2)} sekon, posisi ${angka(sKini, 1)} meter.`
        : grafik === 'v'
            ? `Grafik kecepatan terhadap waktu dengan luas di bawah kurva diarsir. Saat ini kecepatan ${angka(vKini, 1)} meter per sekon, luas sama dengan perpindahan ${angka(dsKini, 1)} meter.`
            : grafik === 'a'
                ? `Grafik percepatan terhadap waktu. Percepatan tetap ${angka(a, 1)} meter per sekon kuadrat.`
                : `Potongan pita ketik dijajarkan berdiri, satu potongan tiap ${angka(selang, 1)} sekon. Tinggi potongan sama dengan jarak antarcap: ${jarak1.filter((_, i) => (i + 1) * selang <= t + 1e-9).map((d) => angka(d, 2)).join(', ') || 'belum ada'} meter.`;

    const catatanGrafik = grafik === 's'
        ? (a === 0 ? 'GLB: grafik s–t berupa garis lurus miring.' : 'GLBB: grafik s–t melengkung (parabola).')
        : grafik === 'v'
            ? 'Luas arsiran lime sampai waktu sekarang sama dengan perpindahan. Luas di bawah sumbu (krem) berarti mobil bergerak mundur.'
            : grafik === 'a'
                ? 'Percepatan tetap, jadi grafik a–t berupa garis mendatar.'
                : (a === 0
                    ? 'GLB: semua potongan pita sama tinggi, karena jarak yang ditempuh tiap selang sama.'
                    : 'GLBB: potongan pita membentuk tangga. Tiap potongan berbeda a·Δt² dari potongan sebelumnya, jadi puncaknya membentuk garis lurus seperti grafik v–t. Potongan di bawah sumbu berarti mobil bergerak mundur.');

    return (
        <SimShell
            panggung={<Panggung gambar={gambar} deskripsi={deskripsi} rasio={banding ? 16 / 11 : 16 / 8} tinggiMin={banding ? 360 : 250} />}
            kendaliPutar={
                <PlayBar
                    loop={loop}
                    onMulai={mulai}
                    onUlang={ulang}
                    labelMulai={status === 'jalan' ? 'Lanjut' : 'Jalan'}
                />
            }
            bacaan={
                <BarisBacaan>
                    <Bacaan label="Waktu (t)" nilai={angkaTetap(t, 2)} satuan="s" />
                    <Bacaan label="Posisi (s)" nilai={angkaTetap(sKini, 1)} satuan="m" />
                    <Bacaan label="Kecepatan (v)" nilai={angkaTetap(vKini, 1)} satuan="m/s" />
                    <Bacaan label="Percepatan (a)" nilai={angkaTetap(a, 1)} satuan="m/s²" />
                    <Bacaan label="Perpindahan (Δs)" nilai={angkaTetap(dsKini, 1)} satuan="m" sorot={status === 'selesai' ? 'lime' : undefined} />
                    <Bacaan label="v rata-rata" nilai={angkaTetap(kecepatanRata(mobil1, t), 1)} satuan="m/s" />
                </BarisBacaan>
            }
            pengatur={
                <>
                    <Slider label="Kecepatan awal" simbol="v₀" nilai={v0} min={0} maks={20} satuan="m/s" onUbah={setV0} />
                    <Slider
                        label="Percepatan" simbol="a" nilai={a} min={-4} maks={4} langkah={0.5} satuan="m/s²" onUbah={setA}
                        catatan={a === 0 ? 'a = 0 berarti GLB.' : a < 0 ? 'a negatif: mobil diperlambat.' : undefined}
                    />
                    <Slider label="Posisi awal" simbol="s₀" nilai={s0} min={0} maks={20} satuan="m" onUbah={setS0} />
                    <Slider label="Lama gerak" simbol="t" nilai={lama} min={2} maks={10} satuan="s" onUbah={setLama} />
                    <Pilihan
                        label="Selang cap pita ketik"
                        nilai={selang}
                        pilihan={[{ nilai: 1, label: '1 s' }, { nilai: 0.5, label: '0,5 s' }]}
                        onUbah={setSelang}
                    />
                    <Sakelar
                        label="Mobil pembanding"
                        aktif={banding}
                        onUbah={setBanding}
                        teksAktif="Ada"
                        catatan="Mobil biru memakai v₀ dan a sendiri, mulai dari posisi awal yang sama."
                    />
                    {banding && (
                        <>
                            <Slider label="Kecepatan awal mobil biru" simbol="v₀" nilai={v02} min={0} maks={20} satuan="m/s" onUbah={setV02} />
                            <Slider label="Percepatan mobil biru" simbol="a" nilai={a2} min={-4} maks={4} langkah={0.5} satuan="m/s²" onUbah={setA2} />
                        </>
                    )}
                </>
            }
            rumus={<RumusHidup baris={barisRumus} catatan={catatanRumus} />}
            grafik={
                <Panel
                    judul="Grafik terhadap waktu"
                    ikon={<IconChartDots size={18} stroke={2.5} aria-hidden="true" />}
                >
                    <div className="mb-3">
                        <Pilihan
                            label="Grafik yang ditampilkan"
                            labelTersembunyi
                            nilai={grafik}
                            pilihan={[
                                { nilai: 's', label: 's–t' },
                                { nilai: 'v', label: 'v–t' },
                                { nilai: 'a', label: 'a–t' },
                                { nilai: 'pita', label: 'Potongan pita' },
                            ]}
                            onUbah={setGrafik}
                        />
                    </div>
                    {grafik === 'v' ? (
                        <Panggung gambar={gambarVT} deskripsi={deskripsiGrafik} rasio={1.4} tinggiMin={220} />
                    ) : grafik === 'pita' ? (
                        <Panggung gambar={gambarPita} deskripsi={deskripsiGrafik} rasio={1.4} tinggiMin={220} />
                    ) : (
                        <GrafikHidup
                            ambil={() => opsiGrafik(grafik)}
                            deskripsi={deskripsiGrafik}
                            rasio={1.4}
                            keterangan={banding ? [{ nama: 'Mobil 1' }, { nama: 'Mobil 2', warna: warnaSim().biru }] : undefined}
                        />
                    )}
                    {banding && (
                        <p className="text-xs text-muted mt-2">Garis biru adalah mobil pembanding. Hanya mobil pertama yang dihitung di bacaan dan di panel Selidiki.</p>
                    )}
                    <p className="text-xs text-muted mt-2">{catatanGrafik}</p>
                </Panel>
            }
            selidiki={
                <SelidikiHubungan
                    bebas={BEBAS}
                    terikat={TERIKAT}
                    percobaan={percobaan}
                    onHapus={() => setPercobaan([])}
                    ajakan="Jalankan mobil sampai selesai, lalu ubah satu besaran saja (misalnya lama gerak dari diam) dan jalankan lagi. Tiap gerak yang selesai jadi satu titik di grafik ini."
                />
            }
            tantangan={<Tantangan daftar={TANTANGAN} selesai={selesai} />}
        />
    );
}
