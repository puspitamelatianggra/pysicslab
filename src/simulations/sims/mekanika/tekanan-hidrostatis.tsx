/* ============================================================
   SIMULASI: Tekanan Hidrostatis (Bab 1-12)
   ============================================================
   Susunan file mengikuti gerak-parabola.tsx:
   1. Fungsi fisika murni (tanpa React), supaya mudah diperiksa.
   2. Komponen: state pengatur → keadaan isi bak (useRef) → loop → gambar → <SimShell>.

   Bak berisi zat cair. Banyaknya zat cair diatur lewat volume, lalu permukaannya naik
   atau turun perlahan. Sensor tekanan bisa diseret ke mana saja di dalam bak.

   Hubungan yang harus bisa ditemukan siswa:
   - kedalaman h naik → tekanan hidrostatis naik sebanding (p = ρ·g·h)
   - h diukur dari PERMUKAAN zat cair, bukan dari dasar bak:
     sensor diam lalu air ditambah → h bertambah → tekanan naik
   - posisi mendatar tidak mengubah tekanan (titik sedalam sama, tekanan sama)
   - massa jenis ρ naik → tekanan pada kedalaman yang sama naik sebanding
   ============================================================ */

import { IconClipboardPlus } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import {
    angka, angkaTetap, bulat, Ctx, garis, gerakDikurangi, jepit, kotak, label, lintasan, OpsiGrafik,
    panah, useSimLoop, warnaSim,
} from '../../engine';
import {
    Bacaan, BarisBacaan, BarisRumus, Besaran, GrafikHidup, JenisTunjuk, mi, mn, mo, msub, mtext,
    Panel, Panggung, Percobaan, Pilihan, RumusHidup, Sakelar, SelidikiHubungan, SimShell, Slider,
    Tantangan, Tombol, useTantangan,
} from '../../ui';

/* ---------- 1. Fisika ---------- */

const G = 10; // m/s², dibulatkan seperti di buku SMA
export const P0 = 101_000; // Pa, tekanan atmosfer (1 atm ≈ 1,01 × 10⁵ Pa)

// Ukuran bagian dalam bak (m)
const LEBAR_BAK = 1.0;
const TEBAL_BAK = 0.4; // ke belakang layar
const TINGGI_BAK = 1.2;
const LUAS_ALAS = LEBAR_BAK * TEBAL_BAK; // m²
const VOLUME_MAKS = 440; // L, permukaan paling tinggi 1,1 m
const LAJU_ISI = 80; // L/s, kecepatan keran mengisi atau menguras

export type Fluida = 'minyak' | 'air' | 'gliserin';

export const FLUIDA: Record<Fluida, { nama: string; rho: number }> = {
    minyak: { nama: 'Minyak', rho: 800 },
    air: { nama: 'Air', rho: 1000 },
    gliserin: { nama: 'Gliserin', rho: 1260 },
};

/** Tinggi permukaan zat cair dari dasar bak (m). V dalam liter, 1 L = 0,001 m³. */
export function tinggiPermukaan(volumeL: number): number {
    return volumeL / 1000 / LUAS_ALAS;
}

/** Kedalaman titik di bawah permukaan (m): h = H − y. Negatif berarti titik di atas permukaan. */
export function kedalaman(H: number, ySensor: number): number {
    return H - ySensor;
}

/** Tekanan hidrostatis p = ρ·g·h (Pa). Di atas permukaan zat cair tidak ada tekanan hidrostatis. */
export function tekananHidrostatis(rho: number, h: number): number {
    return h > 0 ? rho * G * h : 0;
}

/** Tekanan mutlak p = p₀ + ρ·g·h (Pa). */
export function tekananMutlak(rho: number, h: number): number {
    return P0 + tekananHidrostatis(rho, h);
}

/** Kedalaman yang memberi tekanan hidrostatis p pada zat cair bermassa jenis ρ: h = p / (ρ·g). */
export function kedalamanUntuk(p: number, rho: number): number {
    return p / (rho * G);
}

/* ---------- 2. Komponen ---------- */

const BEBAS: Besaran[] = [
    { id: 'h', label: 'kedalaman sensor', simbol: 'h', satuan: 'm', desimal: 2 },
    { id: 'rho', label: 'massa jenis', simbol: 'ρ', satuan: 'kg/m³', desimal: 0 },
    { id: 'H', label: 'tinggi permukaan', simbol: 'H', satuan: 'm', desimal: 2 },
    { id: 'x', label: 'posisi mendatar sensor', simbol: 'x', satuan: 'm', desimal: 2 },
];

const TERIKAT: Besaran[] = [
    { id: 'ph', label: 'tekanan hidrostatis', simbol: 'pₕ', satuan: 'Pa', desimal: 0 },
];

const TANTANGAN = [
    { id: 'p5000', teks: 'Di dalam air, letakkan sensor di titik yang tekanan hidrostatisnya tepat 5.000 Pa (boleh meleset 50 Pa).' },
    { id: 'tambahAir', teks: 'Letakkan sensor 0,20 m dari dasar bak. Tanpa menggeser sensor, atur banyaknya air sampai sensor membaca 6.000 Pa (boleh meleset 60 Pa).' },
    { id: 'mendatar', teks: 'Catat dua pengukuran pada kedalaman yang sama tetapi posisi mendatar berjauhan (paling sedikit 0,4 m). Bandingkan tekanannya.' },
    { id: 'minyak', teks: 'Pilih minyak. Cari kedalaman yang tekanan hidrostatisnya sama dengan tekanan di dalam air sedalam 0,40 m (boleh meleset 40 Pa).' },
];

/** Tata letak panggung dalam piksel, dipakai saat menggambar dan saat sensor diseret. */
interface Tata {
    ppm: number; // piksel per meter
    kiri: number; // dinding kiri bagian dalam bak
    dasar: number; // dasar bak bagian dalam
    kanan: number;
    atas: number; // bibir bak
    xLayar: number; // kiri layar sensor
    lebarLayar: number;
}

function hitungTata(w: number, h: number): Tata {
    const atasRuang = 54; // keran di atas bak
    const bawahRuang = 26;
    const kiri = 58; // penggaris di kiri bak
    const jarakLayar = 24;
    const lebarLayarMin = 120;
    // Bak sebesar mungkin, asal masih ada tempat untuk layar sensor di kanannya
    const ppm = Math.max(40, Math.min(
        (h - atasRuang - bawahRuang) / TINGGI_BAK,
        (w - kiri - jarakLayar - lebarLayarMin - 12) / LEBAR_BAK,
    ));
    const dasar = h - bawahRuang;
    const kanan = kiri + LEBAR_BAK * ppm;
    const xLayar = kanan + jarakLayar;
    return {
        ppm, kiri, dasar, kanan, atas: dasar - TINGGI_BAK * ppm,
        xLayar, lebarLayar: jepit(w - 12 - xLayar, lebarLayarMin, 240),
    };
}

export default function TekananHidrostatis() {
    // Pengatur
    const [volume, setVolume] = useState(280);
    const [fluida, setFluida] = useState<Fluida>('air');
    const [sx, setSx] = useState(0.5); // posisi mendatar sensor dari dinding kiri (m)
    const [sy, setSy] = useState(0.3); // tinggi sensor dari dasar bak (m)
    const [garisSama, setGarisSama] = useState(false);
    const [denganP0, setDenganP0] = useState(false);
    const rho = FLUIDA[fluida].rho;

    // Keadaan isi bak: volume yang sudah ada di bak, mengejar volume yang diatur
    const volRef = useRef(volume);
    const tataRef = useRef<Tata | null>(null);
    const seretRef = useRef(false);

    const [percobaan, setPercobaan] = useState<Percobaan[]>([]);
    const [selesai, tandai] = useTantangan();

    const loop = useSimLoop((dt) => {
        const selisih = volume - volRef.current;
        const langkah = LAJU_ISI * dt;
        if (Math.abs(selisih) <= langkah) {
            volRef.current = volume;
            loop.jeda();
        } else {
            volRef.current += Math.sign(selisih) * langkah;
        }
    });

    // Volume diubah: keran mengisi atau menguras sampai volume tercapai
    useEffect(() => {
        if (gerakDikurangi()) {
            volRef.current = volume;
            loop.segarkan();
        } else if (Math.abs(volume - volRef.current) > 1e-9) {
            loop.mainkan();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [volume]);

    // Bacaan (diperbarui sekitar 12 kali per detik lewat loop.denyut saat bak sedang diisi)
    const H = tinggiPermukaan(volRef.current);
    const h = kedalaman(H, sy);
    const terendam = h > 0;
    const ph = tekananHidrostatis(rho, h);
    const pMutlak = tekananMutlak(rho, h);
    const mengisi = loop.jalan;

    // Periksa tantangan yang cukup dilihat dari keadaan sekarang
    useEffect(() => {
        if (mengisi || !terendam) return;
        if (fluida === 'air' && Math.abs(ph - 5000) <= 50) tandai('p5000');
        if (fluida === 'air' && Math.abs(sy - 0.2) < 0.005 && Math.abs(ph - 6000) <= 60) tandai('tambahAir');
        if (fluida === 'minyak' && Math.abs(ph - 4000) <= 40) tandai('minyak');
    }, [mengisi, terendam, fluida, ph, sy, tandai]);

    const catat = () => {
        const baru: Percobaan = { nilai: { h: Math.max(0, h), rho, H, x: sx, ph } };
        if (terendam) {
            for (const p of percobaan) {
                const q = p.nilai;
                if (q.rho === rho && q.ph > 0 && Math.abs(q.h - h) < 0.005 && Math.abs(q.x - sx) >= 0.4 - 1e-9) tandai('mendatar');
            }
        }
        setPercobaan([...percobaan, baru]);
    };

    /* ----- Seret sensor ----- */

    const tunjuk = (jenis: JenisTunjuk, px: number, py: number) => {
        const t = tataRef.current;
        if (!t) return;
        if (jenis === 'lepas') {
            seretRef.current = false;
            return;
        }
        const dalamBak = px >= t.kiri - 12 && px <= t.kanan + 12 && py >= t.atas - 12 && py <= t.dasar + 12;
        if (jenis === 'turun') {
            if (!dalamBak) return;
            seretRef.current = true;
        }
        if (!seretRef.current) return;
        // Dibulatkan ke 1 cm supaya angkanya rapi dan bisa diulang
        setSx(jepit(Math.round(((px - t.kiri) / t.ppm) * 100) / 100, 0.05, LEBAR_BAK - 0.05));
        setSy(jepit(Math.round(((t.dasar - py) / t.ppm) * 100) / 100, 0, 1.15));
    };

    /* ----- Gambar panggung ----- */

    const isiFluida = (ctx: Ctx, x: number, y: number, w: number, hh: number) => {
        const c = warnaSim();
        if (hh <= 0) return;
        ctx.save();
        if (fluida === 'minyak') {
            ctx.fillStyle = c.oranyeLembut;
        } else {
            ctx.globalAlpha = fluida === 'air' ? 0.2 : 0.38;
            ctx.fillStyle = c.biru;
        }
        ctx.fillRect(x, y, w, hh);
        ctx.restore();
    };

    const gambar = (ctx: Ctx, w: number, hPanggung: number) => {
        const c = warnaSim();
        const t = hitungTata(w, hPanggung);
        tataRef.current = t;
        const Hk = tinggiPermukaan(volRef.current);
        const yPermukaan = t.dasar - Hk * t.ppm;
        const hk = kedalaman(Hk, sy);
        const phk = tekananHidrostatis(rho, hk);
        const targetLebihTinggi = volume > volRef.current + 1e-6;
        const targetLebihRendah = volume < volRef.current - 1e-6;

        // Penggaris tinggi dari dasar bak, tiap 0,1 m
        const xPenggaris = t.kiri - 16;
        garis(ctx, xPenggaris, t.dasar, xPenggaris, t.atas, { tebal: 2 });
        for (let i = 0; i <= 12; i++) {
            const y = t.dasar - i * 0.1 * t.ppm;
            const besar = i % 2 === 0;
            garis(ctx, xPenggaris - (besar ? 8 : 5), y, xPenggaris, y, { tebal: 2 });
            garis(ctx, t.kiri, y, t.kanan, y, { warna: c.kisi, tebal: 1 });
            if (besar) label(ctx, angka(i / 10, 1), xPenggaris - 11, y, { rata: 'right', ukuran: 11, tebal: 500, warna: c.redup });
        }
        label(ctx, 'm', xPenggaris, t.atas - 12, { rata: 'center', ukuran: 11 });

        // Zat cair
        isiFluida(ctx, t.kiri, yPermukaan, t.kanan - t.kiri, t.dasar - yPermukaan);

        // Garis tekanan sama, tiap 0,2 m di bawah permukaan
        if (garisSama && Hk > 0.05) {
            for (let d = 0.2; d < Hk - 1e-6; d += 0.2) {
                const y = yPermukaan + d * t.ppm;
                garis(ctx, t.kiri + 4, y, t.kanan - 4, y, { warna: c.gelap, tebal: 1.5, putus: [6, 5] });
                label(ctx, `${angka(tekananHidrostatis(rho, d), 0)} Pa`, t.kanan - 8, y - 9, { rata: 'right', ukuran: 10, tebal: 600 });
            }
        }

        // Permukaan dan garis ketinggian
        if (Hk > 0.002) {
            garis(ctx, t.kiri, yPermukaan, t.kanan, yPermukaan, { tebal: 2.5 });
            const xs = t.kiri + 0.12 * t.ppm;
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(xs - 7, yPermukaan - 12);
            ctx.lineTo(xs + 7, yPermukaan - 12);
            ctx.lineTo(xs, yPermukaan - 2);
            ctx.closePath();
            ctx.fillStyle = c.latar;
            ctx.fill();
            ctx.strokeStyle = c.gelap;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
            garis(ctx, xPenggaris, yPermukaan, t.kiri, yPermukaan, { tebal: 2, putus: [4, 3] });
            label(ctx, `H = ${angkaTetap(Hk, 2)} m`, xs + 12, yPermukaan - 12, { ukuran: 12, latar: c.lime });
        }

        // Keran di atas kiri bak, aliran saat mengisi
        const yKeran = t.atas - 30;
        const xNosel = t.kiri + 0.16 * t.ppm;
        kotak(ctx, t.kiri - 26, yKeran - 7, xNosel - t.kiri + 30, 12, { isi: c.krem, tebal: 2 });
        kotak(ctx, xNosel - 6, yKeran - 7, 12, 22, { isi: c.krem, tebal: 2 });
        if (targetLebihTinggi) {
            ctx.save();
            ctx.globalAlpha = 0.5;
            ctx.fillStyle = fluida === 'minyak' ? c.oranye : c.biru;
            ctx.fillRect(xNosel - 3, yKeran + 15, 6, yPermukaan - yKeran - 15);
            ctx.restore();
        }

        // Saluran buang di kanan bawah, aliran saat menguras
        const yBuang = t.dasar - 10;
        kotak(ctx, t.kanan, yBuang - 6, 18, 10, { isi: c.krem, tebal: 2 });
        if (targetLebihRendah && Hk > 0.002) {
            ctx.save();
            ctx.globalAlpha = 0.5;
            ctx.fillStyle = fluida === 'minyak' ? c.oranye : c.biru;
            ctx.fillRect(t.kanan + 12, yBuang + 4, 6, Math.max(4, hPanggung - yBuang - 6));
            ctx.restore();
        }

        // Dinding bak (bentuk U)
        lintasan(ctx, [
            { x: t.kiri, y: t.atas }, { x: t.kiri, y: t.dasar }, { x: t.kanan, y: t.dasar }, { x: t.kanan, y: t.atas },
        ], { tebal: 3 });

        // Sensor dan kabelnya ke layar
        const xSen = t.kiri + sx * t.ppm;
        const ySen = t.dasar - sy * t.ppm;
        const yKabel = t.atas - 12;
        lintasan(ctx, [
            { x: xSen, y: ySen }, { x: xSen, y: yKabel }, { x: t.xLayar + t.lebarLayar / 2, y: yKabel },
            { x: t.xLayar + t.lebarLayar / 2, y: Math.min(t.atas + 4, hPanggung) },
        ], { tebal: 2 });

        // Garis kedalaman: dari sensor ke permukaan
        if (hk > 0.005) {
            const xd = xSen + 18 > t.kanan - 20 ? xSen - 18 : xSen + 18;
            panah(ctx, xd, (ySen + yPermukaan) / 2, xd, yPermukaan + 1, { tebal: 2 });
            panah(ctx, xd, (ySen + yPermukaan) / 2, xd, ySen - 1, { tebal: 2 });
            const kiriLabel = xd < xSen;
            label(ctx, `h = ${angkaTetap(hk, 2)} m`, xd + (kiriLabel ? -6 : 6), (ySen + yPermukaan) / 2, {
                rata: kiriLabel ? 'right' : 'left', ukuran: 12, latar: c.lime,
            });
        }
        bulat(ctx, xSen, ySen, 8, { isi: c.lime, tebal: 2.5 });
        garis(ctx, xSen - 4, ySen, xSen + 4, ySen, { tebal: 2 });

        // Layar sensor
        const yLayar = t.atas + 4;
        const tinggiLayar = denganP0 ? 128 : 100;
        kotak(ctx, t.xLayar, yLayar, t.lebarLayar, tinggiLayar, { isi: c.latar, tebal: 2.5 });
        label(ctx, 'Sensor: pₕ (Pa)', t.xLayar + 10, yLayar + 14, { ukuran: 11, tebal: 600, warna: c.redup });
        kotak(ctx, t.xLayar + 8, yLayar + 26, t.lebarLayar - 16, 40, { isi: c.lime, tebal: 2 });
        const ukAngka = jepit((t.lebarLayar - 30) / 4, 18, 28);
        label(ctx, hk > 0 ? angka(phk, 0) : '0', t.xLayar + t.lebarLayar - 16, yLayar + 47, {
            rata: 'right', ukuran: ukAngka,
        });
        label(ctx, hk > 0 ? `h = ${angkaTetap(hk, 2)} m` : 'di atas permukaan', t.xLayar + 10, yLayar + 82, { ukuran: 12, tebal: 600 });
        if (denganP0) {
            label(ctx, `p = ${angka(tekananMutlak(rho, hk), 0)} Pa`, t.xLayar + 10, yLayar + 108, { ukuran: 12, tebal: 600 });
        }

        label(ctx, `${FLUIDA[fluida].nama}, ρ = ${angka(rho, 0)} kg/m³`, t.kiri + 6, t.dasar + 14, { ukuran: 11, tebal: 600, warna: c.redup });
    };

    /* ----- Grafik tekanan terhadap kedalaman ----- */

    const ambilGrafik = (): OpsiGrafik => {
        const c = warnaSim();
        const Hk = tinggiPermukaan(volRef.current);
        const hk = Math.max(0, kedalaman(Hk, sy));
        return {
            seri: [
                { nama: 'teori', titik: [{ x: 0, y: 0 }, { x: Hk, y: tekananHidrostatis(rho, Hk) }], warna: c.gelap },
                ...(Hk < 1.2 ? [{
                    nama: 'lanjutan', titik: [{ x: Hk, y: tekananHidrostatis(rho, Hk) }, { x: 1.2, y: rho * G * 1.2 }],
                    gaya: 'putus' as const, warna: c.redup, tebal: 1.5,
                }] : []),
            ],
            penanda: [{ x: hk, y: tekananHidrostatis(rho, hk) }],
            labelX: 'h (m)', labelY: 'pₕ (Pa)',
            xMin: 0, xMaks: 1.2, yMin: 0, yMaks: 16000,
        };
    };

    /* ----- Rumus dengan angka saat ini ----- */

    const hTampil = angka(Math.max(0, h), 2);
    const barisRumus: BarisRumus[] = [
        {
            mathml: `${mi('h')}${mo('=')}${mi('H')}${mo('−')}${msub(mi('y'), mi('s'))}${mo('=')}${mn(angka(H, 2))}${mo('−')}${mn(angka(sy, 2))}${mo('=')}${mn(angka(h, 2))}${mtext('m')}`,
            baca: `kedalaman h sama dengan tinggi permukaan ${angka(H, 2)} dikurangi tinggi sensor ${angka(sy, 2)}, yaitu ${angka(h, 2)} meter`,
        },
        {
            mathml: `${msub(mi('p'), mi('h'))}${mo('=')}${mi('ρ')}${mo('·')}${mi('g')}${mo('·')}${mi('h')}`,
            baca: 'p h sama dengan rho kali g kali h',
        },
        {
            mathml: `${mo('=')}${mn(angka(rho, 0))}${mo('·')}${mn(G)}${mo('·')}${mn(hTampil)}${mo('=')}${mn(angka(ph, 0))}${mtext('Pa')}`,
            baca: `sama dengan ${angka(rho, 0)} kali ${G} kali ${hTampil}, yaitu ${angka(ph, 0)} pascal`,
        },
    ];
    if (denganP0) {
        barisRumus.push({
            mathml: `${mi('p')}${mo('=')}${msub(mi('p'), mn(0))}${mo('+')}${msub(mi('p'), mi('h'))}${mo('=')}${mn(angka(P0, 0))}${mo('+')}${mn(angka(ph, 0))}${mo('=')}${mn(angka(pMutlak, 0))}${mtext('Pa')}`,
            baca: `tekanan mutlak sama dengan ${angka(P0, 0)} ditambah ${angka(ph, 0)}, yaitu ${angka(pMutlak, 0)} pascal`,
        });
    }

    const catatanRumus = terendam
        ? 'h diukur dari permukaan zat cair ke sensor, bukan dari dasar bak. g = 10 m/s².'
        : 'Sensor di atas permukaan zat cair, jadi tidak ada tekanan hidrostatis (h ≤ 0).';

    /* ----- Ringkasan untuk pembaca layar ----- */

    const deskripsi = `Bak berisi ${angka(volRef.current, 0)} liter ${FLUIDA[fluida].nama.toLowerCase()}, tinggi permukaan ${angka(H, 2)} meter dari dasar${mengisi ? ', sedang diisi atau dikuras' : ''}. Sensor ${angka(sy, 2)} meter dari dasar dan ${angka(sx, 2)} meter dari dinding kiri. ${terendam ? `Kedalaman sensor ${angka(h, 2)} meter, tekanan hidrostatis ${angka(ph, 0)} pascal.` : 'Sensor di atas permukaan, tekanan hidrostatis nol.'} Klik atau seret di dalam bak untuk memindahkan sensor.`;

    const deskripsiGrafik = `Grafik tekanan hidrostatis terhadap kedalaman untuk ${FLUIDA[fluida].nama.toLowerCase()}. Garis lurus dari nol, kemiringannya ρ·g = ${angka(rho * G, 0)} pascal per meter. Titik oranye adalah sensor: kedalaman ${hTampil} meter, ${angka(ph, 0)} pascal.`;

    return (
        <SimShell
            panggung={<Panggung gambar={gambar} deskripsi={deskripsi} onTunjuk={tunjuk} rasio={16 / 10} tinggiMin={300} />}
            kendaliPutar={
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <Tombol jenis="utama" onClick={catat} nonaktif={mengisi}>
                        <IconClipboardPlus size={18} stroke={2.5} aria-hidden="true" />
                        Catat pengukuran
                    </Tombol>
                    <p className="text-xs text-muted max-w-md">
                        Klik atau seret di dalam bak untuk memindahkan sensor. Angka di layar sensor ikut berubah.
                    </p>
                </div>
            }
            bacaan={
                <BarisBacaan>
                    <Bacaan label="Volume (V)" nilai={angkaTetap(volRef.current, 0)} satuan="L" />
                    <Bacaan label="Tinggi permukaan (H)" nilai={angkaTetap(H, 2)} satuan="m" />
                    <Bacaan label="Tinggi sensor (yₛ)" nilai={angkaTetap(sy, 2)} satuan="m" />
                    <Bacaan label="Kedalaman (h)" nilai={angkaTetap(Math.max(0, h), 2)} satuan="m" />
                    <Bacaan label="Tekanan hidrostatis (pₕ)" nilai={angka(ph, 0)} satuan="Pa" sorot="lime" />
                    <Bacaan label="Tekanan mutlak (p)" nilai={angka(pMutlak, 0)} satuan="Pa" />
                </BarisBacaan>
            }
            pengatur={
                <>
                    <Slider
                        label="Banyaknya zat cair" simbol="V" nilai={volume} min={0} maks={VOLUME_MAKS} langkah={10} satuan="L" onUbah={setVolume}
                        catatan={`Alas bak ${angka(LEBAR_BAK, 1)} m × ${angka(TEBAL_BAK, 1)} m, jadi tiap 40 L menaikkan permukaan 0,1 m.`}
                    />
                    <Pilihan
                        label="Jenis zat cair"
                        nilai={fluida}
                        pilihan={(Object.keys(FLUIDA) as Fluida[]).map((k) => ({ nilai: k, label: `${FLUIDA[k].nama} (${angka(FLUIDA[k].rho, 0)})` }))}
                        onUbah={setFluida}
                    />
                    <Slider label="Tinggi sensor dari dasar" simbol="yₛ" nilai={sy} min={0} maks={1.15} langkah={0.01} satuan="m" onUbah={setSy} />
                    <Slider label="Posisi mendatar sensor" simbol="x" nilai={sx} min={0.05} maks={0.95} langkah={0.01} satuan="m" onUbah={setSx} />
                    <Sakelar label="Garis tekanan sama" aktif={garisSama} onUbah={setGarisSama} teksAktif="Ada" catatan="Garis putus tiap 0,2 m di bawah permukaan. Semua titik di satu garis bertekanan sama." />
                    <Sakelar label="Tampilkan tekanan mutlak" aktif={denganP0} onUbah={setDenganP0} teksAktif="Ya" catatan="Tekanan udara di permukaan p₀ = 101.000 Pa ikut dijumlahkan." />
                </>
            }
            rumus={<RumusHidup baris={barisRumus} catatan={catatanRumus} />}
            grafik={
                <Panel judul="Tekanan terhadap kedalaman">
                    <GrafikHidup
                        ambil={ambilGrafik}
                        rasio={1.4}
                        deskripsi={deskripsiGrafik}
                        keterangan={[
                            { nama: `${FLUIDA[fluida].nama}: pₕ = ρ·g·h` },
                            { nama: 'Seandainya bak lebih penuh', warna: warnaSim().redup, putus: true },
                        ]}
                    />
                    <p className="text-xs text-muted mt-2">
                        Titik oranye adalah sensor. Garis lurus dari nol berarti tekanan sebanding dengan kedalaman. Ganti zat cair untuk melihat kemiringannya berubah.
                    </p>
                </Panel>
            }
            selidiki={
                <SelidikiHubungan
                    bebas={BEBAS}
                    terikat={TERIKAT}
                    percobaan={percobaan}
                    onHapus={() => setPercobaan([])}
                    ajakan="Pindahkan sensor lalu tekan Catat pengukuran. Ubah satu hal saja tiap kali, misalnya kedalaman saja atau posisi mendatar saja, lalu catat lagi."
                />
            }
            tantangan={<Tantangan daftar={TANTANGAN} selesai={selesai} />}
        />
    );
}
