import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import {
    BookOpen, HelpCircle, Trophy, Zap, Star, ArrowRight,
    Library, Target, TrendingUp, Flame, Check, FlaskConical,
} from 'lucide-react';

// Kemiringan stiker hiasan (dibaca oleh kelas .stiker-lepas di index.css)
const miring = (derajat: number) => ({ '--miring': `${derajat}deg` }) as CSSProperties;

// Stiker hiasan di sekeliling judul hero. Isinya diambil dari isi situs (bab, kuis, XP, simulasi).
// Di layar xl ke atas posisinya absolut mengelilingi judul; di bawahnya mengalir dalam grid.
function StikerHero() {
    return (
        <div
            aria-hidden="true"
            className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-12 xl:mt-0 xl:block pointer-events-none xl:pointer-events-auto"
        >
            {/* Cobalt: daftar langkah bab */}
            <div
                className="stiker-lepas col-span-2 sm:col-span-1 xl:absolute xl:left-0 xl:top-4 xl:w-64 bg-cobalt text-white rounded-[28px] p-6 shadow-shadow"
                style={miring(-6)}
            >
                <p className="text-2xl font-extrabold tracking-tight leading-tight mb-4">Gerak Lurus</p>
                <ul className="space-y-2 text-sm font-semibold">
                    {['Besaran Gerak', 'Kecepatan', 'Percepatan', 'GLB', 'GLBB'].map((t, i) => (
                        <li key={t} className="flex items-center gap-2">
                            <span className="grid place-items-center w-6 h-6 rounded-full bg-white/20 text-xs">{i + 1}</span>
                            {t}
                        </li>
                    ))}
                </ul>
            </div>

            {/* Mustard: kartu kuis */}
            <div
                className="stiker-lepas col-span-2 sm:col-span-1 xl:absolute xl:right-0 xl:top-0 xl:w-64 bg-mustard text-foreground rounded-[28px] p-5 shadow-shadow"
                style={miring(6)}
            >
                <div className="bg-secondary-background rounded-full px-4 py-2 text-sm font-semibold text-muted mb-3">
                    Kuis: soal 3 dari 10
                </div>
                <p className="font-extrabold mb-3 leading-snug">Benda bergerak lurus beraturan berarti...</p>
                <ul className="space-y-2 text-sm font-semibold">
                    <li className="flex items-center gap-2"><span className="w-5 h-5 rounded-full bg-secondary-background" />percepatannya tetap</li>
                    <li className="flex items-center gap-2">
                        <span className="grid place-items-center w-5 h-5 rounded-full bg-cobalt text-white"><Check size={12} strokeWidth={4} /></span>
                        kecepatannya tetap
                    </li>
                    <li className="flex items-center gap-2"><span className="w-5 h-5 rounded-full bg-secondary-background" />jaraknya tetap</li>
                </ul>
            </div>

            {/* Lencana bintang berry: XP */}
            <div
                className="stiker-lepas xl:absolute xl:left-6 xl:top-[400px] w-36 h-36 sm:w-44 sm:h-44 mx-auto bintang bg-berry text-white grid place-items-center text-center"
                style={miring(-6)}
            >
                <div>
                    <p className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">+10</p>
                    <p className="text-sm font-bold mt-1">XP per bab</p>
                </div>
            </div>

            {/* Lingkaran mint: level */}
            <div
                className="stiker-lepas xl:absolute xl:left-[200px] xl:top-[600px] w-32 h-32 mx-auto rounded-full bg-mint text-foreground grid place-items-center text-center shadow-shadow border-[6px] border-secondary-background"
                style={miring(12)}
            >
                <div>
                    <p className="text-xs font-bold uppercase tracking-wide">Level</p>
                    <p className="text-4xl font-extrabold tracking-tight leading-none">5</p>
                </div>
            </div>

            {/* Lime: kotak rumus */}
            <div
                className="stiker-lepas xl:absolute xl:left-[30%] xl:top-[620px] xl:w-52 bg-main text-foreground rounded-[24px] p-5 shadow-shadow"
                style={miring(8)}
            >
                <p className="text-xs font-bold uppercase tracking-wide mb-1">Rumus kecepatan</p>
                <p className="text-3xl font-extrabold tracking-tight">v = s / t</p>
            </div>

            {/* Putih: simulasi */}
            <div
                className="stiker-lepas xl:absolute xl:right-4 xl:top-[380px] xl:w-60 bg-secondary-background text-foreground rounded-[28px] p-5 shadow-shadow"
                style={miring(-4)}
            >
                <div className="flex items-center gap-2 mb-3">
                    <span className="grid place-items-center w-9 h-9 rounded-full bg-cobalt text-white"><FlaskConical size={18} /></span>
                    <p className="font-extrabold leading-tight">Simulasi Gerak Parabola</p>
                </div>
                <p className="text-xs font-semibold text-muted mb-1">Sudut elevasi: 45°</p>
                <div className="relative h-2.5 rounded-full bg-sim-abu">
                    <div className="absolute inset-y-0 left-0 w-1/2 rounded-full bg-cobalt" />
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-cobalt border-4 border-secondary-background shadow-shadow-sm" />
                </div>
            </div>

            {/* Coral: peringatan streak (teks besar tebal, jadi putih masih lolos kontras) */}
            <div
                className="stiker-lepas col-span-2 sm:col-span-1 xl:absolute xl:right-[24%] xl:top-[640px] xl:w-72 bg-accent text-white rounded-full pl-3 pr-6 py-3 flex items-center gap-3 shadow-shadow"
                style={miring(-3)}
            >
                <span className="grid place-items-center w-12 h-12 shrink-0 rounded-full bg-secondary-background text-accent">
                    <Flame size={24} className="text-foreground fill-accent" />
                </span>
                <p className="text-2xl font-extrabold tracking-tight">Streak 7 hari!</p>
            </div>
        </div>
    );
}

export default function HomePage() {
    return (
        <div className="w-full">

            {/* Hero Section */}
            <section className="w-full py-12 lg:py-16 overflow-x-clip">
                <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 xl:min-h-[780px]">
                    <div className="relative z-10 xl:pt-36 max-w-2xl mx-auto text-center">
                        <div className="bg-secondary-background/80 backdrop-blur-md rounded-[28px] shadow-shadow-lg px-6 py-8 sm:px-10 sm:py-10">
                            {/* Badge */}
                            <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-main rounded-full mb-5">
                                <Zap size={16} className="text-foreground" />
                                <span className="text-sm font-bold text-foreground">
                                    Platform Belajar SMA #1
                                </span>
                            </div>

                            {/* Headline */}
                            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-foreground mb-5 leading-[1.12]">
                                Belajar <span className="inline-block bg-accent text-white leading-[0.95] px-2 pb-1 rounded-xl">Fisika</span> & <span className="inline-block bg-main leading-[0.95] px-2 pb-1 rounded-xl">Matematika</span>
                                <br />
                                Jadi Lebih Menyenangkan
                            </h1>

                            <p className="text-base sm:text-lg text-muted mb-7">
                                Platform belajar mandiri dengan materi lengkap, latihan soal interaktif,
                                laboratorium virtual, dan sistem gamifikasi yang membuat belajar jadi seru.
                            </p>

                            <Link
                                to="/materials"
                                className="inline-flex items-center gap-2 px-8 py-4 bg-accent text-white text-xl font-extrabold rounded-full shadow-shadow hover:-translate-y-1 hover:shadow-shadow-lg transition-all"
                            >
                                <Zap size={22} />
                                Mulai Belajar Sekarang
                            </Link>
                        </div>
                    </div>

                    <StikerHero />
                </div>

                {/* Quick Access Cards - Pilihan Langsung */}
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-16 xl:mt-4">
                    <div className="stiker-goyang grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
                        {/* Belajar Materi */}
                        <Link
                            to="/materials"
                            className="stiker bg-cobalt text-white p-6 group"
                        >
                            <BookOpen className="mb-3" size={40} strokeWidth={2.5} />
                            <h3 className="text-xl font-extrabold mb-2">
                                Belajar Materi
                            </h3>
                            <p className="text-sm text-white/90 mb-4">
                                Pelajari konsep dari dasar dengan penjelasan lengkap
                            </p>
                            <div className="flex items-center font-bold text-sm">
                                Mulai Belajar
                                <ArrowRight size={16} className="ml-1 group-hover:translate-x-1 transition-transform" />
                            </div>
                        </Link>

                        {/* Latihan Soal per Mapel */}
                        <Link
                            to="/practice"
                            className="stiker bg-main text-foreground p-6 group"
                        >
                            <HelpCircle className="mb-3" size={40} strokeWidth={2.5} />
                            <h3 className="text-xl font-extrabold mb-2">
                                Latihan Soal
                            </h3>
                            <p className="text-sm mb-4">
                                Latihan per mata pelajaran dengan pembahasan
                            </p>
                            <div className="flex items-center font-bold text-sm">
                                Mulai Latihan
                                <ArrowRight size={16} className="ml-1 group-hover:translate-x-1 transition-transform" />
                            </div>
                        </Link>

                        {/* TKA */}
                        <Link
                            to="/practice/tka"
                            className="stiker bg-mustard text-foreground p-6 group"
                        >
                            <Trophy className="mb-3" size={40} strokeWidth={2.5} />
                            <h3 className="text-xl font-extrabold mb-2">
                                TKA
                            </h3>
                            <p className="text-sm mb-4">
                                Test Kompetensi Akademik level ujian
                            </p>
                            <div className="flex items-center font-bold text-sm">
                                Coba TKA
                                <ArrowRight size={16} className="ml-1 group-hover:translate-x-1 transition-transform" />
                            </div>
                        </Link>

                        {/* SNBT/UTBK */}
                        <Link
                            to="/practice/snbt"
                            className="stiker bg-berry text-white p-6 group"
                        >
                            <Star className="mb-3" size={40} strokeWidth={2.5} />
                            <h3 className="text-xl font-extrabold mb-2">
                                SNBT/UTBK
                            </h3>
                            <p className="text-sm text-white/90 mb-4">
                                Persiapan masuk PTN dengan try out lengkap
                            </p>
                            <div className="flex items-center font-bold text-sm">
                                Mulai Persiapan
                                <ArrowRight size={16} className="ml-1 group-hover:translate-x-1 transition-transform" />
                            </div>
                        </Link>
                    </div>
                </div>
            </section>

            {/* Fitur Section */}
            <section className="w-full py-16">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center mb-12">
                        <h2 className="text-3xl lg:text-5xl font-extrabold text-foreground mb-4">
                            Kenapa Pilih Fermionsplus?
                        </h2>
                        <p className="text-lg text-muted">
                            Fitur lengkap untuk belajar efektif dan menyenangkan
                        </p>
                    </div>

                    <div className="stiker-goyang grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
                        <div className="stiker bisa-disorot bg-secondary-background p-6">
                            <div className="grid place-items-center w-14 h-14 rounded-2xl bg-cobalt text-white mb-4">
                                <Library size={28} />
                            </div>
                            <h3 className="text-xl font-extrabold text-foreground mb-2">
                                Materi Lengkap
                            </h3>
                            <p className="text-sm text-muted">
                                Penjelasan detail dengan rumus dan contoh soal dari dasar hingga advanced
                            </p>
                        </div>

                        <div className="stiker bisa-disorot bg-secondary-background p-6">
                            <div className="grid place-items-center w-14 h-14 rounded-2xl bg-accent text-foreground mb-4">
                                <Target size={28} />
                            </div>
                            <h3 className="text-xl font-extrabold text-foreground mb-2">
                                Latihan Berjenjang
                            </h3>
                            <p className="text-sm text-muted">
                                Dari latihan harian hingga TKA dan SNBT, semua level tersedia
                            </p>
                        </div>

                        <div className="stiker bisa-disorot bg-secondary-background p-6">
                            <div className="grid place-items-center w-14 h-14 rounded-2xl bg-mustard text-foreground mb-4">
                                <Trophy size={28} />
                            </div>
                            <h3 className="text-xl font-extrabold text-foreground mb-2">
                                Gamifikasi
                            </h3>
                            <p className="text-sm text-muted">
                                Kumpulkan XP, raih badge, dan bersaing di leaderboard
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Gamification Section */}
            <section className="w-full py-16">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="bg-berry text-white rounded-[28px] px-6 py-12 sm:px-10 shadow-shadow">
                        <div className="text-center mb-12">
                            <h2 className="text-3xl lg:text-5xl font-extrabold mb-4">
                                Belajar Sambil Bermain 🎮
                            </h2>
                            <p className="text-lg text-white/90">
                                Kumpulkan XP, raih badge, dan bersaing di papan peringkat
                            </p>
                        </div>

                        <div className="stiker-goyang grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
                            <div className="stiker bisa-disorot bg-main text-foreground p-6">
                                <Star className="mb-3" size={36} strokeWidth={2.5} />
                                <h3 className="text-xl font-extrabold mb-2">
                                    Kumpulkan XP
                                </h3>
                                <p className="text-sm">
                                    +10 XP per bab selesai, +5 XP per soal benar
                                </p>
                            </div>

                            <div className="stiker bisa-disorot bg-mustard text-foreground p-6">
                                <Trophy className="mb-3" size={36} strokeWidth={2.5} />
                                <h3 className="text-xl font-extrabold mb-2">
                                    Raih Badge
                                </h3>
                                <p className="text-sm">
                                    8 badge pencapaian yang bisa kamu koleksi
                                </p>
                            </div>

                            <div className="stiker bisa-disorot bg-mint text-foreground p-6">
                                <TrendingUp className="mb-3" size={36} strokeWidth={2.5} />
                                <h3 className="text-xl font-extrabold mb-2">
                                    Naik Level
                                </h3>
                                <p className="text-sm">
                                    Setiap 100 XP, kamu naik 1 level
                                </p>
                            </div>
                        </div>

                        <div className="text-center mt-10">
                            <Link
                                to="/leaderboard"
                                className="inline-flex items-center gap-2 px-7 py-3.5 bg-secondary-background text-foreground font-extrabold rounded-full shadow-shadow hover:-translate-y-1 hover:shadow-shadow-lg transition-all"
                            >
                                Lihat Peringkat
                                <ArrowRight size={18} />
                            </Link>
                        </div>
                    </div>
                </div>
            </section>

            {/* CTA Section */}
            <section className="w-full pb-16">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="bg-cobalt text-white rounded-[28px] px-6 py-14 text-center shadow-shadow">
                        <h2 className="text-3xl lg:text-5xl font-extrabold mb-4">
                            Siap Mulai Belajar?
                        </h2>
                        <p className="text-xl text-white/90 mb-8">
                            Gratis, tanpa batas, dan sepenuhnya interaktif
                        </p>
                        <Link
                            to="/materials"
                            className="inline-flex items-center gap-2 px-10 py-5 bg-main text-foreground font-extrabold text-xl rounded-full shadow-shadow hover:-translate-y-1 hover:shadow-shadow-lg transition-all"
                        >
                            <Zap size={24} />
                            Mulai Belajar Sekarang
                        </Link>
                    </div>
                </div>
            </section>

            {/* Footer */}
            <footer className="w-full bg-foreground py-12 rounded-t-[28px]">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="grid md:grid-cols-4 gap-8 mb-8">
                        {/* Brand */}
                        <div className="md:col-span-2">
                            <div className="flex items-center gap-2 mb-4">
                                <div className="w-10 h-10 bg-main rounded-full flex items-center justify-center">
                                    <Zap size={22} className="text-foreground" strokeWidth={3} />
                                </div>
                                <span className="font-display text-xl font-extrabold text-white">
                                    Fermions+
                                </span>
                            </div>
                            <p className="text-white/70 max-w-md">
                                Platform belajar fisika dan matematika mandiri dengan materi interaktif,
                                latihan soal, dan sistem gamifikasi untuk siswa SMA.
                            </p>
                        </div>

                        {/* Links */}
                        <div>
                            <h4 className="text-main font-bold mb-4">
                                Navigasi
                            </h4>
                            <ul className="space-y-2">
                                <li><Link to="/" className="text-white/70 hover:text-main transition-colors">Home</Link></li>
                                <li><Link to="/materials" className="text-white/70 hover:text-main transition-colors">Materi</Link></li>
                                <li><Link to="/practice" className="text-white/70 hover:text-main transition-colors">Latihan Soal</Link></li>
                                <li><Link to="/lab" className="text-white/70 hover:text-main transition-colors">Simulasi</Link></li>
                            </ul>
                        </div>

                        <div>
                            <h4 className="text-main font-bold mb-4">
                                Fitur
                            </h4>
                            <ul className="space-y-2">
                                <li><Link to="/dashboard" className="text-white/70 hover:text-main transition-colors">Dashboard</Link></li>
                                <li><Link to="/leaderboard" className="text-white/70 hover:text-main transition-colors">Peringkat</Link></li>
                                <li><Link to="/login" className="text-white/70 hover:text-main transition-colors">Masuk</Link></li>
                            </ul>
                        </div>
                    </div>

                    <div className="border-t border-white/15 pt-8 text-center">
                        <p className="text-white/70 text-sm">
                            © 2024 Fermionsplus - Platform Belajar Fisika & Matematika untuk Siswa SMA
                        </p>
                    </div>
                </div>
            </footer>
        </div>
    );
}
