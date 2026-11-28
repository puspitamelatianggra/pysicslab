import { IconCheck, IconInfoCircle, IconX } from '@tabler/icons-react';
import { ReactNode, useId } from 'react';

export interface UmpanBalik {
    jenis: 'benar' | 'salah' | 'info';
    teks: string;
}

interface PeriksaBacaanProps {
    /** Label kotak isian, misalnya "Hasil pengukuranmu" */
    label: string;
    satuan: string;
    nilai: string;
    onUbah: (teks: string) => void;
    onPeriksa: () => void;
    umpan: UmpanBalik | null;
    /** Tombol lain di samping tombol Periksa, misalnya "Lihat cara membaca" */
    aksiLain?: ReactNode;
    nonaktif?: boolean;
}

const GAYA_UMPAN = {
    benar: 'bg-mint',
    salah: 'bg-accent',
    info: 'bg-background',
};

const IKON_UMPAN = {
    benar: <IconCheck size={18} stroke={3} aria-hidden="true" />,
    salah: <IconX size={18} stroke={3} aria-hidden="true" />,
    info: <IconInfoCircle size={18} stroke={2.5} aria-hidden="true" />,
};

/**
 * Kotak isian hasil bacaan alat ukur dan tombol Periksa.
 * Simulasi sendiri yang menilai jawabannya lalu mengisi `umpan`.
 * Koma dan titik sama-sama diterima sebagai tanda desimal (lihat uraiAngka di engine).
 */
export default function PeriksaBacaan({ label, satuan, nilai, onUbah, onPeriksa, umpan, aksiLain, nonaktif }: PeriksaBacaanProps) {
    const id = useId();
    return (
        <div className="bg-background rounded-[20px] p-3 space-y-2.5">
            <label htmlFor={id} className="block text-sm font-semibold text-foreground">{label}</label>
            <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-[10rem]">
                    <input
                        id={id}
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="contoh: 12,35"
                        value={nilai}
                        disabled={nonaktif}
                        onChange={(e) => onUbah(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') onPeriksa();
                        }}
                        className="isian min-h-11 w-full min-w-0 px-4 font-display text-lg font-bold tabular-nums text-foreground placeholder:text-muted placeholder:font-medium placeholder:text-sm disabled:opacity-40"
                    />
                    <span className="text-sm font-bold text-foreground">{satuan}</span>
                </div>
                <button
                    type="button"
                    onClick={onPeriksa}
                    disabled={nonaktif}
                    className="inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-full bg-accent text-sm font-bold text-foreground shadow-shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-shadow disabled:opacity-40 disabled:hover:translate-x-0 disabled:hover:translate-y-0 disabled:hover:shadow-shadow-sm"
                >
                    <IconCheck size={18} stroke={2.5} aria-hidden="true" />
                    Periksa
                </button>
                {aksiLain}
            </div>
            <div aria-live="polite">
                {umpan && (
                    <div className={`flex items-start gap-2.5 rounded-2xl px-3 py-2 ${GAYA_UMPAN[umpan.jenis]}`}>
                        <span className="mt-0.5 shrink-0 text-foreground">{IKON_UMPAN[umpan.jenis]}</span>
                        <p className="text-sm font-semibold text-foreground">{umpan.teks}</p>
                    </div>
                )}
            </div>
        </div>
    );
}
