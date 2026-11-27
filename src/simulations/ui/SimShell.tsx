import { IconAdjustmentsHorizontal } from '@tabler/icons-react';
import { ReactNode } from 'react';
import { Panel } from './Kendali';

interface SimShellProps {
    /** <Panggung /> adegan utama */
    panggung: ReactNode;
    /** <PlayBar /> atau tombol aksi lain tepat di bawah panggung */
    kendaliPutar?: ReactNode;
    /** <BarisBacaan> berisi <Bacaan /> angka-angka saat ini */
    bacaan?: ReactNode;
    /** Slider, pilihan, dan sakelar. Dibungkus panel "Atur besaran" secara otomatis. */
    pengatur: ReactNode;
    /** <RumusHidup /> */
    rumus?: ReactNode;
    /** Grafik (<GrafikHidup /> di dalam <Panel>). Tampil di samping panggung di layar lebar. */
    grafik?: ReactNode;
    /** <SelidikiHubungan /> */
    selidiki?: ReactNode;
    /** <Tantangan /> */
    tantangan?: ReactNode;
}

/**
 * Tata letak baku semua simulasi.
 * Layar lebar: panggung di kiri dan grafik di kanan, supaya siswa melihat grafik tergambar
 * bersamaan dengan gerak benda. Di bawahnya pengatur dan rumus berdampingan, lalu selidiki dan tantangan.
 * Simulasi tanpa grafik: pengatur dan rumus di samping panggung (tata letak lama).
 * Layar sempit: panggung, tombol, bacaan, grafik, pengatur, rumus, selidiki, tantangan.
 * Titik pindahnya mengikuti lebar wadah (bukan lebar layar), karena saat login ada Sidebar di kanan.
 */
export default function SimShell({ panggung, kendaliPutar, bacaan, pengatur, rumus, grafik, selidiki, tantangan }: SimShellProps) {
    const panelPengatur = (
        <Panel judul="Atur besaran" ikon={<IconAdjustmentsHorizontal size={18} stroke={2.5} aria-hidden="true" />}>
            <div className="space-y-3">{pengatur}</div>
        </Panel>
    );

    // Tanpa grafik (misalnya radiasi benda hitam): pengatur dan rumus tetap di samping panggung
    if (!grafik) {
        return (
            <div className="@container">
                <div className="grid gap-4 @4xl:grid-cols-[minmax(0,1fr)_19rem] items-start">
                    <div className="space-y-3 min-w-0">
                        {panggung}
                        {kendaliPutar}
                        {bacaan}
                    </div>
                    <div className="space-y-4 min-w-0">
                        {panelPengatur}
                        {rumus}
                    </div>
                </div>
                {selidiki && <div className="mt-4">{selidiki}</div>}
                {tantangan && <div className="mt-4">{tantangan}</div>}
            </div>
        );
    }

    return (
        <div className="@container">
            <div className="grid gap-4 items-start @4xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                <div className="space-y-3 min-w-0">
                    {panggung}
                    {kendaliPutar}
                    {bacaan}
                </div>
                <div className="min-w-0">{grafik}</div>
            </div>

            <div className={`grid gap-4 mt-4 items-start ${rumus ? '@3xl:grid-cols-2' : ''}`}>
                <div className="min-w-0">{panelPengatur}</div>
                {rumus && <div className="min-w-0">{rumus}</div>}
            </div>

            {selidiki && <div className="mt-4">{selidiki}</div>}
            {tantangan && <div className="mt-4">{tantangan}</div>}
        </div>
    );
}
