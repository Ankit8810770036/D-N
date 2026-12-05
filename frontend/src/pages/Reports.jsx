import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../context/AuthContext'
import api from '../services/api'
import toast from 'react-hot-toast'
import {
    FileText, Download, Activity, Flame, Scale,
    Dumbbell, CalendarCheck, TrendingUp, Trophy, RefreshCw, Award
} from 'lucide-react'
import { getErrorMessage } from '../utils/errors'
import UserAvatar from '../components/UserAvatar'

function bmiMeta(bmi) {
    if (!bmi) return { label: '—', color: 'text-[#647D71] dark:text-[#678578]' }
    if (bmi < 18.5) return { label: 'Underweight', color: 'text-[#2563EB] dark:text-[#60A5FA]' }
    if (bmi < 25) return { label: 'Normal', color: 'text-[#047857] dark:text-[#34D399]' }
    if (bmi < 30) return { label: 'Overweight', color: 'text-[#B45309] dark:text-[#FBBF24]' }
    return { label: 'Obese', color: 'text-rose-600 dark:text-rose-400' }
}

function formatDateSafe(val) {
    if (!val) return '—'
    try {
        const d = new Date(val)
        if (isNaN(d.getTime())) return String(val)
        return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    } catch (_) {
        return String(val)
    }
}

function SnapshotTile({ icon: Icon, tone = 'emerald', val, lbl, sub, subColor }) {
    const iconBox = tone === 'amber'
        ? 'bg-[#FEF3C7] text-[#B45309] border-[#F59E0B]/25 dark:bg-[#32280E] dark:text-[#FBBF24] dark:border-[#FBBF24]/25'
        : 'bg-[#DDF5E8] text-[#047857] border-[#047857]/20 dark:bg-[#11382B] dark:text-[#34D399] dark:border-[#34D399]/25'

    return (
        <div className="p-3.5 sm:p-4 rounded-xl bg-[#F6FAF7] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] flex flex-col justify-between gap-3">
            <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${iconBox}`}>
                <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
                <div className="text-xl sm:text-2xl font-bold text-[#0B1F17] dark:text-[#ECF7F1] tabular-nums leading-tight truncate">
                    {val}
                </div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#647D71] dark:text-[#93AFA2] mt-1">
                    {lbl}
                </div>
                {sub && (
                    <div className={`text-[11px] font-medium mt-0.5 truncate ${subColor || 'text-[#647D71] dark:text-[#678578]'}`}>
                        {sub}
                    </div>
                )}
            </div>
        </div>
    )
}

export default function Reports() {
    const { user: authUser } = useAuth()
    const navigate = useNavigate()
    const [downloading, setDownloading] = useState(false)
    const [date, setDate] = useState(() => {
        try {
            return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0]
        } catch (_) {
            return new Date().toISOString().split('T')[0]
        }
    })

    const minDate = useMemo(() => {
        try {
            const d = new Date()
            d.setDate(d.getDate() - 30)
            return d.toISOString().split('T')[0]
        } catch (_) {
            return ''
        }
    }, [])

    const maxDate = useMemo(() => {
        try {
            const d = new Date()
            d.setDate(d.getDate() + 30)
            return d.toISOString().split('T')[0]
        } catch (_) {
            return ''
        }
    }, [])

    const { data: summary, isLoading: loading, refetch: fetchSummary } = useQuery({
        queryKey: ['summary', authUser?.id, date],
        enabled: !!authUser?.id,
        queryFn: async () => {
            const res = await api.get(`/report/summary?date=${date}`)
            return res.data
        },
        staleTime: 30 * 1000,
    })

    async function downloadPDF() {
        if (downloading) return
        setDownloading(true)
        try {
            const response = await api.get(`/report/pdf?date=${date}`, { responseType: 'blob' })

            if (response.data && response.data.type === 'application/json') {
                const text = await response.data.text()
                const json = JSON.parse(text)
                throw new Error(json.error || json.message || 'Failed to generate PDF.')
            }

            const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }))
            const link = document.createElement('a')
            link.href = url
            link.setAttribute('download', `diet_report_${date}.pdf`)
            document.body.appendChild(link)
            link.click()
            link.remove()
            window.URL.revokeObjectURL(url)
            toast.success('PDF report downloaded')
        } catch (err) {
            if (err.response?.data instanceof Blob) {
                try {
                    const text = await err.response.data.text()
                    const json = JSON.parse(text)
                    toast.error(json.error || json.message || 'Failed to generate PDF report.')
                    return
                } catch (_) { }
            }
            toast.error(getErrorMessage(err, 'Failed to generate PDF report. Please try again.'))
        } finally {
            setDownloading(false)
        }
    }

    const profile = summary?.profile
    const stats = summary?.stats
    const bmi = profile?.bmi ? parseFloat(profile.bmi) : null
    const meta = bmiMeta(bmi)
    const currentStreak = Number(stats?.current_streak ?? stats?.streak) || 0
    const bestStreak = Number(stats?.longest_streak ?? stats?.current_streak ?? stats?.streak) || 0
    const badges = Array.isArray(summary?.badges) ? summary.badges : []

    return (
        <div className="space-y-5 w-full pb-12 animate-fade-in">
            {/* Page Header */}
            <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-[#DDF5E8] dark:bg-[#11382B] border border-[#047857]/25 dark:border-[#34D399]/30 flex items-center justify-center text-[#047857] dark:text-[#34D399] shrink-0">
                    <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F17] dark:text-[#ECF7F1] tracking-tight">
                        Reports
                    </h1>
                    <p className="text-xs sm:text-sm text-[#4B6358] dark:text-[#93AFA2]">
                        Your complete health &amp; diet overview
                    </p>
                </div>
            </div>

            {/* Loading */}
            {loading ? (
                <div className="flex items-center justify-center py-16">
                    <div className="animate-spin w-10 h-10 border-4 border-[#047857] dark:border-[#34D399] border-t-transparent rounded-full" />
                </div>
            ) : summary ? (
                <>
                    {/* Hero User Card */}
                    <div className="rounded-2xl p-4 sm:p-5 border border-[#047857]/30 dark:border-[#34D399]/40 bg-gradient-to-r from-[#EBF7F0] via-[#F4FBF7] to-[#E2F4EA] dark:from-[#0E241C] dark:via-[#112E24] dark:to-[#0C211A]">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center gap-3.5 min-w-0">
                                <UserAvatar
                                    user={summary.user}
                                    size="lg"
                                    className="w-12 h-12 sm:w-14 sm:h-14 rounded-full ring-2 ring-[#047857] dark:ring-[#34D399] shrink-0"
                                />
                                <div className="min-w-0">
                                    <h2 className="text-base sm:text-lg font-bold text-[#0B1F17] dark:text-[#ECF7F1] truncate">
                                        {summary.user?.name}
                                    </h2>
                                    <p className="text-xs sm:text-sm text-[#4B6358] dark:text-[#93AFA2] truncate">
                                        {summary.user?.email}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-2.5 shrink-0">
                                <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white/85 dark:bg-[#08130F]/90 border border-[#DCE8E1] dark:border-[#1B332A]">
                                    <Flame className="w-4 h-4 text-[#B45309] dark:text-[#FBBF24] shrink-0" />
                                    <div>
                                        <p className="text-sm font-bold text-[#B45309] dark:text-[#FBBF24] tabular-nums leading-none">
                                            {currentStreak} day{currentStreak === 1 ? '' : 's'}
                                        </p>
                                        <p className="text-[10px] font-medium text-[#647D71] dark:text-[#93AFA2] mt-1 leading-none">
                                            Current streak
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white/85 dark:bg-[#08130F]/90 border border-[#DCE8E1] dark:border-[#1B332A]">
                                    <Trophy className="w-4 h-4 text-[#047857] dark:text-[#34D399] shrink-0" />
                                    <div>
                                        <p className="text-sm font-bold text-[#047857] dark:text-[#34D399] tabular-nums leading-none">
                                            {bestStreak} day{bestStreak === 1 ? '' : 's'}
                                        </p>
                                        <p className="text-[10px] font-medium text-[#647D71] dark:text-[#93AFA2] mt-1 leading-none">
                                            Best ever
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* No profile warning */}
                    {!summary.has_profile && (
                        <div className="flex items-start gap-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 rounded-2xl px-4 py-3 text-sm">
                            <Activity className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                            <div>
                                <p className="font-semibold text-amber-800 dark:text-amber-300">Health profile not set up</p>
                                <p className="text-amber-700 dark:text-amber-400 text-xs mt-0.5">
                                    BMI and calorie target will show once you fill in your health profile.{' '}
                                    <button type="button" onClick={() => navigate('/profile')} className="underline font-bold hover:text-amber-900">
                                        Set up profile →
                                    </button>
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Main 2-Column Asymmetric Layout */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                        {/* Left Column (8 cols) */}
                        <div className="lg:col-span-8 space-y-5">
                            {/* Health Snapshot */}
                            <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-4 sm:p-5 space-y-4">
                                <div>
                                    <h3 className="text-sm sm:text-base font-bold text-[#0B1F17] dark:text-[#ECF7F1]">
                                        Health snapshot
                                    </h3>
                                    <p className="text-xs text-[#647D71] dark:text-[#93AFA2] mt-0.5">
                                        Based on your profile and logged meals
                                    </p>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                    <SnapshotTile
                                        icon={Scale}
                                        tone="emerald"
                                        val={bmi ? bmi.toFixed(2) : '—'}
                                        lbl="BMI"
                                        sub={meta.label}
                                        subColor={bmi ? meta.color : undefined}
                                    />
                                    <SnapshotTile
                                        icon={Flame}
                                        tone="amber"
                                        val={profile?.calories_target ? Math.round(Number(profile.calories_target)).toLocaleString() : '—'}
                                        lbl="Calorie Target"
                                        sub="kcal / day"
                                    />
                                    <SnapshotTile
                                        icon={Activity}
                                        tone="emerald"
                                        val={stats?.avg_calories ? Math.round(Number(stats.avg_calories)).toLocaleString() : '—'}
                                        lbl="Avg Consumed"
                                        sub={stats?.avg_calories ? 'kcal / day' : 'Log progress to see'}
                                    />
                                    <SnapshotTile
                                        icon={TrendingUp}
                                        tone="emerald"
                                        val={
                                            stats?.avg_weight !== null && stats?.avg_weight !== undefined
                                                ? Number(stats.avg_weight).toFixed(1).replace(/\.0$/, '')
                                                : (profile?.weight_kg ? `${parseFloat(profile.weight_kg)}` : '—')
                                        }
                                        lbl="Avg Weight"
                                        sub={stats?.avg_weight ? 'kg, from logs' : (profile?.weight_kg ? 'kg, from profile' : 'No data yet')}
                                    />
                                </div>
                            </div>

                            {/* Activity & Consistency */}
                            <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-4 sm:p-5 space-y-4">
                                <div>
                                    <h3 className="text-sm sm:text-base font-bold text-[#0B1F17] dark:text-[#ECF7F1]">
                                        Activity &amp; consistency
                                    </h3>
                                    <p className="text-xs text-[#647D71] dark:text-[#93AFA2] mt-0.5">
                                        Your all-time totals
                                    </p>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                    <SnapshotTile
                                        icon={CalendarCheck}
                                        tone="emerald"
                                        val={Number(stats?.total_plans_generated) || 0}
                                        lbl="Meal Plans"
                                        sub="generated"
                                    />
                                    <SnapshotTile
                                        icon={Dumbbell}
                                        tone="emerald"
                                        val={Number(stats?.workout_days) || 0}
                                        lbl="Workout Days"
                                        sub={Number(stats?.workout_days) > 0 ? 'all-time' : 'none logged yet'}
                                    />
                                    <SnapshotTile
                                        icon={Flame}
                                        tone="amber"
                                        val={currentStreak}
                                        lbl="Current Streak"
                                        sub={currentStreak > 0 ? 'consecutive days' : 'start logging daily'}
                                    />
                                    <SnapshotTile
                                        icon={Trophy}
                                        tone="amber"
                                        val={bestStreak}
                                        lbl="Longest Streak"
                                        sub="all-time record"
                                    />
                                </div>
                            </div>

                            {/* Last progress entry */}
                            {stats?.latest_log_date && (
                                <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] px-4 py-3 flex items-center gap-2.5 text-xs">
                                    <Activity className="w-4 h-4 text-[#047857] dark:text-[#34D399] shrink-0" />
                                    <span className="text-[#647D71] dark:text-[#93AFA2]">Last progress entry</span>
                                    <span className="font-bold text-[#0B1F17] dark:text-[#ECF7F1]">
                                        {formatDateSafe(stats.latest_log_date)}
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* Right Column (4 cols) */}
                        <div className="lg:col-span-4 space-y-5">
                            {/* Download diet report */}
                            <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-4 sm:p-5 space-y-4">
                                <div>
                                    <h3 className="text-sm sm:text-base font-bold text-[#0B1F17] dark:text-[#ECF7F1]">
                                        Download diet report
                                    </h3>
                                    <p className="text-xs text-[#647D71] dark:text-[#93AFA2] mt-1 leading-relaxed">
                                        A PDF with your health metrics, the meal plan for the selected date and your recent 7-day progress.
                                    </p>
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="report-date" className="block text-xs font-medium text-[#4B6358] dark:text-[#93AFA2]">
                                        Report date
                                    </label>
                                    <input
                                        id="report-date"
                                        type="date"
                                        min={minDate}
                                        max={maxDate}
                                        value={date}
                                        onChange={(e) => setDate(e.target.value)}
                                        className="w-full px-3.5 py-2.5 rounded-xl text-sm font-medium bg-[#F6FAF7] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] text-[#0B1F17] dark:text-[#ECF7F1] focus:outline-none focus:ring-2 focus:ring-[#047857]/30 dark:focus:ring-[#34D399]/30"
                                    />
                                    <p className="text-[11px] text-[#647D71] dark:text-[#678578]">
                                        Pick any date from 30 days ago to 30 days ahead.
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={downloadPDF}
                                    disabled={downloading}
                                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#FBBF24] hover:bg-[#F59E0B] text-[#0B1F17] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 shadow-sm"
                                >
                                    {downloading ? (
                                        <>
                                            <span className="animate-spin w-4 h-4 border-2 border-[#0B1F17] border-t-transparent rounded-full" />
                                            <span>Generating…</span>
                                        </>
                                    ) : (
                                        <>
                                            <Download className="w-4 h-4" />
                                            <span>Download PDF report</span>
                                        </>
                                    )}
                                </button>
                            </div>

                            {/* Your badges */}
                            <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-4 sm:p-5 space-y-3.5">
                                <div>
                                    <h3 className="text-sm sm:text-base font-bold text-[#0B1F17] dark:text-[#ECF7F1]">
                                        Your badges
                                    </h3>
                                    <p className="text-xs text-[#647D71] dark:text-[#93AFA2] mt-0.5">
                                        {badges.length} earned
                                    </p>
                                </div>

                                {badges.length > 0 ? (
                                    <div className="flex flex-wrap gap-2">
                                        {badges.map((b) => (
                                            <span
                                                key={b.id || b.badge_type}
                                                className="inline-flex items-center gap-2 text-xs font-semibold px-3.5 py-2 rounded-full bg-[#FEF3C7]/60 dark:bg-[#32280E]/70 border border-[#F59E0B]/40 dark:border-[#FBBF24]/35 text-[#92400E] dark:text-[#FBBF24]"
                                            >
                                                <Award className="w-3.5 h-3.5 shrink-0" />
                                                <span>{b.badge_name || (b.badge_type ? b.badge_type.replace(/_/g, ' ') : 'Achievement')}</span>
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-xs text-[#647D71] dark:text-[#678578]">
                                        Complete workouts, log meals, and build streaks to earn badges.
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>
                </>
            ) : (
                <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] flex flex-col items-center py-12 gap-3 text-center p-6">
                    <Activity className="w-10 h-10 text-[#647D71] dark:text-[#678578]" />
                    <p className="font-semibold text-[#0B1F17] dark:text-[#ECF7F1]">Could not load report data</p>
                    <p className="text-sm text-[#647D71] dark:text-[#93AFA2]">Check your connection or try fetching again.</p>
                    <button type="button" onClick={fetchSummary} className="btn-primary mt-2 inline-flex items-center gap-2">
                        <RefreshCw className="w-4 h-4" />
                        <span>Try Again</span>
                    </button>
                </div>
            )}
        </div>
    )
}
