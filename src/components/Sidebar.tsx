import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
    LayoutDashboard,
    TrendingUp,
    Clock,
    Trophy,
    LogOut,
    Flame,
    Star,
    Award,
    ChevronRight
} from 'lucide-react';
import { getProgress } from '../utils/storage';
import { getStudentData, getCompletedChapters, getStudentQuizScores, calculateBadges, logoutStudent, isSupabaseConfigured, XP_UPDATED_EVENT } from '../utils/supabaseStorage';
import { supabase } from '../lib/supabase';

export default function Sidebar() {
    const [userXP, setUserXP] = useState(0);
    const [userLevel, setUserLevel] = useState(1);
    const [userStreak, setUserStreak] = useState(0);
    const [userBadges, setUserBadges] = useState(0);
    const [userName, setUserName] = useState('Siswa');
    const location = useLocation();
    const navigate = useNavigate();

    useEffect(() => {
        const loadData = async () => {
            if (isSupabaseConfigured()) {
                // DIPERBAIKI: Pakai getSession() bukan getUser() untuk performa
                const { data: sessionData } = await supabase.auth.getSession();

                if (sessionData.session) {
                    // Ambil data dari Supabase
                    const [result, chapters, scores] = await Promise.all([
                        getStudentData(),
                        getCompletedChapters(),
                        getStudentQuizScores(),
                    ]);
                    if (result.data) {
                        setUserXP(result.data.xp || 0);
                        setUserLevel(result.data.level || 1);
                        setUserStreak(result.data.streak || 0);
                        setUserName(result.data.name || 'Siswa');

                        // Hitung badge (aturan sama dengan Dashboard)
                        setUserBadges(calculateBadges({
                            xp: result.data.xp || 0,
                            level: result.data.level || 1,
                            streak: result.data.streak || 0,
                            completedChapters: (chapters.data || []).length,
                            quizPercentages: (scores.data || []).map((s: any) => s.percentage),
                        }).length);
                    }
                }
            } else {
                // Fallback ke localStorage
                const progress = getProgress();
                setUserXP(progress.xp);
                setUserLevel(progress.level);
                setUserStreak(progress.streak);
                setUserBadges(progress.earnedBadges.length);
            }
        };

        loadData();

        // Muat ulang saat XP bertambah (selesai bab / kuis) tanpa pindah halaman
        window.addEventListener(XP_UPDATED_EVENT, loadData);
        return () => window.removeEventListener(XP_UPDATED_EVENT, loadData);
    }, [location.pathname]);

    const handleLogout = async () => {
        if (isSupabaseConfigured()) {
            await logoutStudent();
        }
        navigate('/');
    };
    const levelProgress = userXP % 100;
    const levelNames = ['Pemula', 'Explorer', 'Penjelajah', 'Pelajar', 'Cendekia', 'Ahli', 'Master', 'Expert', 'Genius', 'Legenda'];
    const levelName = levelNames[Math.min(userLevel - 1, levelNames.length - 1)];

    return (
        <aside className="w-80 bg-secondary-background rounded-[28px] shadow-shadow-lg hidden lg:block fixed right-8 top-24 z-40 overflow-hidden">
            {/* Header */}
            <div className="p-6 bg-berry text-white">
                <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 bg-mustard rounded-full flex items-center justify-center -rotate-6">
                        <Star size={24} className="text-foreground fill-foreground" strokeWidth={3} />
                    </div>
                    <div>
                        <p className="text-sm text-white/90">{userName} · Level {userLevel}</p>
                        <p className="text-lg font-extrabold text-white">{levelName}</p>
                    </div>
                </div>

                {/* XP Progress */}
                <div>
                    <div className="flex justify-between text-sm mb-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-mustard text-foreground font-bold">{userXP} XP</span>
                        <span className="text-white/90">{userLevel * 100} XP</span>
                    </div>
                    <div className="w-full h-3 bg-white/20 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-main rounded-full transition-all duration-500"
                            style={{ width: `${levelProgress}%` }}
                        />
                    </div>
                    <p className="text-xs text-white/90 mt-2">
                        {100 - levelProgress} XP lagi ke Level {userLevel + 1}
                    </p>
                </div>
            </div>

            {/* Stats */}
            <div className="p-6 border-b-2 border-background">
                <h3 className="text-sm font-bold text-foreground mb-4">
                    STATISTIK
                </h3>
                <div className="grid grid-cols-2 gap-3">
                    <div className="bg-accent rounded-[20px] p-3 -rotate-2">
                        <div className="flex items-center gap-2 mb-1">
                            <Flame size={16} className="text-foreground fill-mustard" strokeWidth={3} />
                            <span className="text-xs text-foreground">Streak</span>
                        </div>
                        <p className="font-display text-2xl font-extrabold text-foreground">
                            {userStreak}
                        </p>
                        <p className="text-xs text-foreground">hari</p>
                    </div>
                    <div className="bg-main rounded-[20px] p-3 rotate-2">
                        <div className="flex items-center gap-2 mb-1">
                            <Award size={16} className="text-foreground fill-mustard" strokeWidth={3} />
                            <span className="text-xs text-foreground">Badge</span>
                        </div>
                        <p className="font-display text-2xl font-extrabold text-foreground">
                            {userBadges}
                        </p>
                        <p className="text-xs text-foreground">dari 8</p>
                    </div>
                </div>
            </div>

            {/* Menu */}
            <div className="p-6 border-b-2 border-background">
                <h3 className="text-sm font-bold text-foreground mb-4">
                    MENU
                </h3>
                <nav className="space-y-2">
                    <Link
                        to="/dashboard"
                        className="flex items-center justify-between px-4 py-3 text-foreground hover:bg-main rounded-full transition-colors"
                    >
                        <div className="flex items-center gap-3">
                            <LayoutDashboard size={20} strokeWidth={3} />
                            <span>Dashboard</span>
                        </div>
                        <ChevronRight size={16} strokeWidth={3} />
                    </Link>
                    <Link
                        to="/leaderboard"
                        className="flex items-center justify-between px-4 py-3 text-foreground hover:bg-main rounded-full transition-colors"
                    >
                        <div className="flex items-center gap-3">
                            <Trophy size={20} strokeWidth={3} />
                            <span>Peringkat</span>
                        </div>
                        <ChevronRight size={16} strokeWidth={3} />
                    </Link>
                </nav>
            </div>

            {/* Footer */}
            <div className="p-6">
                <button
                    onClick={handleLogout}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-background text-foreground font-semibold rounded-full hover:bg-accent-soft transition-colors"
                >
                    <LogOut size={18} strokeWidth={3} />
                    <span>Keluar</span>
                </button>
            </div>
        </aside>
    );
}
