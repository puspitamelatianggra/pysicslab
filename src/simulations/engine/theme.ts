// Warna panggung simulasi. Nilainya dibaca dari variabel CSS di src/index.css,
// jadi kalau warna situs berubah, simulasi ikut berubah.

export interface WarnaSim {
    latar: string;      // putih, latar panggung
    krem: string;       // isi benda netral
    gelap: string;      // garis tepi, teks, vektor utama
    lime: string;       // aksen lime
    oranye: string;     // aksen coral: panas, muatan positif, komponen vektor
    oranyeLembut: string;
    redup: string;      // teks sekunder, jejak lama
    biru: string;       // dingin, muatan negatif
    kisi: string;       // garis kisi
}

const CADANGAN: WarnaSim = {
    latar: '#FFFFFF',
    krem: '#EDF1F5',
    gelap: '#111827',
    lime: '#B8F300',
    oranye: '#FF4D2D',
    oranyeLembut: '#FFE1DA',
    redup: '#4B5563',
    biru: '#1D5CE5',
    kisi: '#D5DCE4',
};

let tembolok: WarnaSim | null = null;

export function warnaSim(): WarnaSim {
    if (tembolok) return tembolok;
    if (typeof window === 'undefined') return CADANGAN;
    const gaya = getComputedStyle(document.documentElement);
    const baca = (nama: string, cadangan: string) => gaya.getPropertyValue(nama).trim() || cadangan;
    tembolok = {
        latar: baca('--secondary-background', CADANGAN.latar),
        krem: baca('--background', CADANGAN.krem),
        gelap: baca('--foreground', CADANGAN.gelap),
        lime: baca('--main', CADANGAN.lime),
        oranye: baca('--accent', CADANGAN.oranye),
        oranyeLembut: baca('--accent-soft', CADANGAN.oranyeLembut),
        redup: baca('--muted', CADANGAN.redup),
        biru: baca('--sim-biru', CADANGAN.biru),
        kisi: baca('--sim-abu', CADANGAN.kisi),
    };
    return tembolok;
}

// Angka, label besaran, dan teks biasa sama-sama memakai Plus Jakarta Sans.
export const FONT_ANGKA = '"Plus Jakarta Sans", Arial, sans-serif';
export const FONT_TEKS = '"Plus Jakarta Sans", Arial, sans-serif';

// true kalau pengguna meminta animasi dikurangi. Simulasi yang biasanya langsung
// bergerak harus mulai dalam keadaan jeda saat ini bernilai true.
export function gerakDikurangi(): boolean {
    return typeof window !== 'undefined'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
