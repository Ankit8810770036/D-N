import React, { useState, useEffect, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import api from '../services/api'
import toast from 'react-hot-toast'
import { getErrorMessage } from '../utils/errors'
import { useAuth } from '../context/AuthContext'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { syncProgressChange, syncProfileChange } from '../utils/realtimeSync'
import {
    LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
    ResponsiveContainer, Legend, ReferenceLine
} from 'recharts'
import {
    Scale,
    Sparkles,
    ArrowRight,
    Check,
    X,
    Flame,
    Activity,
    TrendingUp,
    Dumbbell,
    PieChart,
    Lock,
    Loader2,
    Calendar,
    Droplets,
    Footprints,
    Moon,
    FileText
} from 'lucide-react'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'

function TrackerStatCard({ icon: Icon, val, lbl, sub, valColor }) {
    return (
        <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-4 sm:p-5 flex flex-col justify-between gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#DDF5E8] dark:bg-[#11382B] border border-[#047857]/20 dark:border-[#34D399]/25 flex items-center justify-center text-[#047857] dark:text-[#34D399] shrink-0">
                <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
                <div className={`text-xl sm:text-2xl font-bold tabular-nums leading-tight truncate ${valColor || 'text-[#0B1F17] dark:text-[#ECF7F1]'}`}>
                    {val}
                </div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#647D71] dark:text-[#93AFA2] mt-1">
                    {lbl}
                </div>
                {sub && (
                    <div className="text-[11px] font-medium text-[#647D71] dark:text-[#678578] mt-0.5 truncate">
                        {sub}
                    </div>
                )}
            </div>
        </div>
    )
}

export default function Progress() {
    const { user, isAdmin } = useAuth()
    const location = useLocation()
    const navigate = useNavigate()
    const queryClient = useQueryClient()
    const [loading, setLoading] = useState(false)
    const [recalibrating, setRecalibrating] = useState(false)
    const [recalibrationModal, setRecalibrationModal] = useState(null)
    const [dismissedBanner, setDismissedBanner] = useState(false)

    useBodyScrollLock(!!recalibrationModal)

    const todayStr = useMemo(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0], [])
    const minDate = useMemo(() => {
        const d = new Date()
        d.setDate(d.getDate() - 30)
        return d.toISOString().split('T')[0]
    }, [])

    const [form, setForm] = useState({
        date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0],
        weight: '', calories_consumed: '',
        protein: '', carbs: '', fat: '',
        water_intake_liters: '',
        steps: '', sleep_hours: '', workout_done: false, notes: '',
    })

    const { data: analyticsData, isLoading: fetching, refetch: fetchAnalytics } = useQuery({
        queryKey: ['analytics', user?.id],
        enabled: !!user?.id,
        queryFn: async () => {
            const { data } = await api.get('/analytics?days=30')
            return data
        },
        staleTime: 30 * 1000,
    })

    const logs = useMemo(() => (
        analyticsData?.logs?.map(l => ({
            ...l,
            date: new Date(l.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
        })) || []
    ), [analyticsData])
    const summary = analyticsData?.summary || null

    useEffect(() => {
        if (!fetching && location.hash === '#log-form') {
            const timer = setTimeout(() => {
                const el = document.getElementById('log-form')
                if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    el.classList.add('ring-2', 'ring-[#047857]', 'dark:ring-[#34D399]')
                    setTimeout(() => el.classList.remove('ring-2', 'ring-[#047857]', 'dark:ring-[#34D399]'), 2000)
                }
            }, 100)
            return () => clearTimeout(timer)
        }
    }, [location.hash, fetching])

    const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

    async function handleLog(e) {
        e.preventDefault()
        setLoading(true)
        try {
            const { data } = await api.post('/log-progress', form)
            syncProgressChange(queryClient)
            toast.success('Progress logged')

            if (data.recalibration_prompt && data.recalibration_prompt.needed) {
                setRecalibrationModal(data.recalibration_prompt)
            }

            await fetchAnalytics()
        } catch (err) {
            toast.error(getErrorMessage(err, 'Failed to log progress.'))
        } finally {
            setLoading(false)
        }
    }

    async function handleRecalibrate(targetWeight) {
        setRecalibrating(true)
        try {
            const { data } = await api.post('/profile/recalibrate', { weight_kg: targetWeight })
            toast.success(data.message || 'Targets successfully recalibrated')
            syncProfileChange(queryClient)
            setRecalibrationModal(null)
            setDismissedBanner(true)
            await fetchAnalytics()
        } catch (err) {
            toast.error(getErrorMessage(err, 'Failed to recalibrate targets.'))
        } finally {
            setRecalibrating(false)
        }
    }

    const isPremium = user?.plan_type === 'premium' || isAdmin
    const hasWeightPoints = useMemo(() => logs.some(l => l.weight !== null && l.weight !== undefined && Number(l.weight) > 0), [logs])
    const baselineWeight = summary?.weight_latest ? Number(summary.weight_latest) : (summary?.weight_start ? Number(summary.weight_start) : 55)
    const adherencePct = Math.min(100, Math.max(0, Number(summary?.goal_forecast?.adherence_pct ?? 0)))

    return (
        <div className="space-y-5 w-full pb-12 animate-fade-in">
            {/* Page Header */}
            <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-[#DDF5E8] dark:bg-[#11382B] border border-[#047857]/25 dark:border-[#34D399]/30 flex items-center justify-center text-[#047857] dark:text-[#34D399] shrink-0">
                    <TrendingUp className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F17] dark:text-[#ECF7F1] tracking-tight">
                        Progress tracker
                    </h1>
                    <p className="text-xs sm:text-sm text-[#4B6358] dark:text-[#93AFA2]">
                        Log and visualize your daily health metrics
                    </p>
                </div>
            </div>

            {/* Recalibration Banner (if ±2kg difference detected) */}
            {summary?.recalibration_prompt?.needed && !dismissedBanner && !recalibrationModal && (
                <div className="bg-gradient-to-r from-[#0E241C] to-[#11382B] text-white rounded-2xl p-5 border border-[#34D399]/30 flex flex-col md:flex-row md:items-center justify-between gap-4 animate-fade-in">
                    <div className="flex items-start gap-4">
                        <div className="w-11 h-11 rounded-xl bg-[#34D399]/15 border border-[#34D399]/30 flex items-center justify-center text-[#34D399] shrink-0">
                            <Scale className="w-5 h-5" />
                        </div>
                        <div>
                            <span className="bg-[#34D399]/20 text-[#34D399] text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                                Weight Milestone &bull; {summary.recalibration_prompt.abs_diff_kg} kg {summary.recalibration_prompt.direction}
                            </span>
                            <h3 className="font-bold text-base mt-1 text-white">
                                {summary.recalibration_prompt.direction === 'lost' ? 'Great job on your weight loss' : 'Weight change detected'}
                            </h3>
                            <p className="text-emerald-100/80 text-xs sm:text-sm mt-0.5 max-w-xl">
                                Your weight changed from <strong>{summary.recalibration_prompt.old_weight} kg</strong> to <strong>{summary.recalibration_prompt.new_weight} kg</strong>. Recalibrate your TDEE ({summary.recalibration_prompt.old_tdee} &rarr; {summary.recalibration_prompt.new_tdee} kcal) and daily calorie targets?
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={() => setRecalibrationModal(summary.recalibration_prompt)}
                            className="bg-[#34D399] hover:bg-[#10B981] text-[#04130D] font-bold px-4 py-2 rounded-xl text-xs sm:text-sm transition-colors inline-flex items-center gap-1.5"
                        >
                            <Sparkles className="w-4 h-4" /> Recalibrate Now
                        </button>
                        <button
                            type="button"
                            onClick={() => setDismissedBanner(true)}
                            className="text-emerald-300 hover:text-white p-2 rounded-lg hover:bg-white/10"
                            title="Dismiss reminder"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}

            {fetching ? (
                <div className="flex items-center justify-center py-20">
                    <div className="animate-spin w-8 h-8 border-4 border-[#047857] dark:border-[#34D399] border-t-transparent rounded-full" />
                </div>
            ) : (
                <>
                    {/* Top 4 Summary Cards */}
                    {summary && (
                        <>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                                <TrackerStatCard
                                    icon={Scale}
                                    val={summary.weight_start ?? '—'}
                                    lbl="Start Weight"
                                    sub={!summary.has_weight_logs && summary.weight_start ? 'kg, from profile' : 'kg, initial'}
                                />
                                <TrackerStatCard
                                    icon={Scale}
                                    val={summary.weight_latest ?? '—'}
                                    lbl="Current Weight"
                                    sub={!summary.has_weight_logs && summary.weight_latest ? 'kg, from profile' : 'kg, latest'}
                                />
                                <TrackerStatCard
                                    icon={TrendingUp}
                                    val={summary.weight_change !== null ? `${summary.weight_change > 0 ? '+' : ''}${summary.weight_change} kg` : '—'}
                                    lbl="30-Day Change"
                                    sub={summary.weight_change !== null ? 'vs 30 days ago' : 'Not enough entries yet'}
                                    valColor={
                                        summary.weight_change > 0
                                            ? 'text-[#B45309] dark:text-[#FBBF24]'
                                            : summary.weight_change < 0
                                                ? 'text-[#047857] dark:text-[#34D399]'
                                                : undefined
                                    }
                                />
                                <TrackerStatCard
                                    icon={Dumbbell}
                                    val={summary.total_workout_days ?? 0}
                                    lbl="Total Workout Days"
                                    sub="all-time"
                                />
                            </div>

                            {/* Goal Forecast Card */}
                            {summary.goal_forecast && (
                                <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                                    <div className="space-y-1 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#047857] dark:text-[#34D399]">
                                                Goal Forecast
                                            </span>
                                            {summary.goal_forecast.adherence_pct !== null && (
                                                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#EEF5F1] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] text-[#4B6358] dark:text-[#93AFA2]">
                                                    {adherencePct}% adherence
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-base sm:text-lg font-bold text-[#0B1F17] dark:text-[#ECF7F1]">
                                            {summary.goal_forecast.headline}
                                        </p>
                                        <p className="text-xs text-[#647D71] dark:text-[#93AFA2]">
                                            {summary.goal_forecast.subtext}
                                        </p>
                                    </div>

                                    <div className="w-full md:w-64 shrink-0 space-y-2">
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="text-[#647D71] dark:text-[#93AFA2] font-medium">14-day adherence</span>
                                            <span className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] tabular-nums">{adherencePct}%</span>
                                        </div>
                                        <div className="h-2 w-full rounded-full bg-[#EEF5F1] dark:bg-[#14271F] overflow-hidden">
                                            <div
                                                className="h-full rounded-full bg-[#047857] dark:bg-[#34D399] transition-all duration-500"
                                                style={{ width: `${adherencePct}%` }}
                                            />
                                        </div>
                                        {summary.goal_forecast.estimated_date && (
                                            <p className="text-[11px] text-[#047857] dark:text-[#34D399] font-semibold text-right">
                                                Target ({summary.goal_forecast.target_weight} kg): {summary.goal_forecast.estimated_date}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}
                        </>
                    )}

                    {/* Charts Row */}
                    {logs.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Weight Trend */}
                            <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-4 sm:p-5 relative">
                                <div className="flex items-center justify-between mb-4">
                                    <h3 className="text-sm font-bold text-[#0B1F17] dark:text-[#ECF7F1] inline-flex items-center gap-2">
                                        <Scale className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
                                        <span>Weight trend</span>
                                    </h3>
                                    <span className="text-[11px] font-medium text-[#647D71] dark:text-[#678578]">
                                        Last 30 days
                                    </span>
                                </div>

                                <div className="relative h-[190px]">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <LineChart data={logs}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                                            <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="#647D71" axisLine={false} tickLine={false} />
                                            <YAxis
                                                domain={[Math.floor(baselineWeight - 5), Math.ceil(baselineWeight + 5)]}
                                                tick={{ fontSize: 10 }}
                                                stroke="#647D71"
                                                axisLine={false}
                                                tickLine={false}
                                                width={32}
                                            />
                                            <Tooltip formatter={(v) => [`${v} kg`, 'Weight']} />
                                            {!hasWeightPoints && (
                                                <ReferenceLine y={baselineWeight} stroke="#60A5FA" strokeDasharray="4 4" strokeWidth={2} />
                                            )}
                                            <Line type="monotone" dataKey="weight" stroke="#34D399" strokeWidth={2.5} dot={{ r: 3, fill: '#34D399' }} connectNulls />
                                        </LineChart>
                                    </ResponsiveContainer>

                                    {!hasWeightPoints && (
                                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                            <div className="px-4 py-2.5 rounded-xl bg-white/95 dark:bg-[#08130F]/95 border border-[#DCE8E1] dark:border-[#1B332A] text-center shadow-sm">
                                                <p className="text-xs font-bold text-[#0B1F17] dark:text-[#ECF7F1]">No weight entries yet</p>
                                                <p className="text-[11px] text-[#647D71] dark:text-[#93AFA2]">Log your weight to see the trend</p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Calories Consumed */}
                            <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-4 sm:p-5">
                                <div className="flex items-center justify-between mb-4">
                                    <h3 className="text-sm font-bold text-[#0B1F17] dark:text-[#ECF7F1] inline-flex items-center gap-2">
                                        <Flame className="w-4 h-4 text-[#B45309] dark:text-[#FBBF24]" />
                                        <span>Calories consumed</span>
                                    </h3>
                                    <span className="text-[11px] font-medium text-[#647D71] dark:text-[#678578]">
                                        Last 30 days
                                    </span>
                                </div>

                                <div className="h-[190px]">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={logs}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                                            <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="#647D71" axisLine={false} tickLine={false} />
                                            <YAxis tick={{ fontSize: 10 }} stroke="#647D71" axisLine={false} tickLine={false} width={34} />
                                            <Tooltip formatter={(v) => [`${v} kcal`, 'Calories']} />
                                            <Bar dataKey="calories_consumed" fill="#34D399" radius={[6, 6, 0, 0]} maxBarSize={44} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] py-10 px-6 flex flex-col items-center text-center gap-2">
                            <div className="w-12 h-12 rounded-xl bg-[#DDF5E8] dark:bg-[#11382B] text-[#047857] dark:text-[#34D399] flex items-center justify-center mb-1">
                                <TrendingUp className="w-6 h-6" />
                            </div>
                            <h3 className="font-bold text-[#0B1F17] dark:text-[#ECF7F1]">No data logged yet</h3>
                            <p className="text-xs sm:text-sm text-[#647D71] dark:text-[#93AFA2] max-w-sm">
                                Log your first entry below to start seeing your progress charts and health trends.
                            </p>
                        </div>
                    )}

                    {/* Macro Distribution History (Premium) */}
                    <div className={`rounded-2xl bg-white dark:bg-[#0E1B16] border p-4 sm:p-5 ${
                        isPremium
                            ? 'border-[#DCE8E1] dark:border-[#1B332A]'
                            : 'border-[#F59E0B]/45 dark:border-[#FBBF24]/45'
                    }`}>
                        {isPremium ? (
                            <div className="space-y-4">
                                <div className="flex items-center justify-between gap-2">
                                    <h3 className="text-sm font-bold text-[#0B1F17] dark:text-[#ECF7F1] inline-flex items-center gap-2">
                                        <PieChart className="w-4 h-4 text-[#047857] dark:text-[#34D399]" />
                                        <span>Macro distribution history</span>
                                    </h3>
                                    <span className="text-[11px] font-medium text-[#647D71] dark:text-[#678578]">
                                        Last 30 days
                                    </span>
                                </div>
                                <ResponsiveContainer width="100%" height={240}>
                                    <BarChart data={logs}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                                        <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="#647D71" />
                                        <YAxis tick={{ fontSize: 10 }} unit="g" stroke="#647D71" />
                                        <Tooltip />
                                        <Legend verticalAlign="top" height={36} />
                                        <Bar dataKey="protein" stackId="a" fill="#059669" name="Protein (g)" />
                                        <Bar dataKey="carbs" stackId="a" fill="#34D399" name="Carbs (g)" />
                                        <Bar dataKey="fat" stackId="a" fill="#f59e0b" name="Fat (g)" />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        ) : (
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                                <div className="space-y-3 max-w-md">
                                    <div className="flex items-center gap-2.5 flex-wrap">
                                        <PieChart className="w-4 h-4 text-[#B45309] dark:text-[#FBBF24] shrink-0" />
                                        <h3 className="text-base font-bold text-[#0B1F17] dark:text-[#ECF7F1]">
                                            Macro distribution history
                                        </h3>
                                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-[#F59E0B]/40 text-[#B45309] bg-[#FEF3C7]/60 dark:border-[#FBBF24]/40 dark:text-[#FBBF24] dark:bg-[#32280E]/60">
                                            PREMIUM
                                        </span>
                                    </div>
                                    <p className="text-xs sm:text-sm text-[#647D71] dark:text-[#93AFA2]">
                                        Upgrade to Premium to see how your protein, carb and fat intake changes over time.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => navigate('/subscription')}
                                        className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[#FBBF24] hover:bg-[#F59E0B] text-[#0B1F17] font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors shadow-sm"
                                    >
                                        <Lock className="w-4 h-4" />
                                        <span>Get Pro access</span>
                                    </button>
                                </div>

                                {/* Stylized locked chart preview */}
                                <div className="relative w-full md:w-80 h-32 rounded-xl bg-[#F6FAF7] dark:bg-[#0A1410] border border-[#DCE8E1] dark:border-[#1B332A] p-3 flex items-end justify-between gap-2 overflow-hidden shrink-0">
                                    {[
                                        [24, 34, 20],
                                        [34, 42, 24],
                                        [22, 36, 22],
                                        [36, 38, 22],
                                        [28, 44, 24],
                                        [22, 34, 20],
                                        [26, 40, 22],
                                    ].map(([p, c, f], idx) => (
                                        <div key={idx} className="flex-1 flex flex-col justify-end gap-0.5 opacity-55">
                                            <div className="w-full rounded-t-sm bg-[#F59E0B]/70" style={{ height: `${f}px` }} />
                                            <div className="w-full bg-[#3B82F6]/65" style={{ height: `${c}px` }} />
                                            <div className="w-full rounded-b-sm bg-[#10B981]/65" style={{ height: `${p}px` }} />
                                        </div>
                                    ))}
                                    <div className="absolute inset-0 flex items-center justify-center">
                                        <div className="w-11 h-11 rounded-full bg-[#FEF3C7] dark:bg-[#32280E] border border-[#F59E0B]/50 dark:border-[#FBBF24]/50 flex items-center justify-center text-[#B45309] dark:text-[#FBBF24] shadow-md">
                                            <Lock className="w-4 h-4" />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* Split-Section Log Today's Progress Form (Profile-style cards) */}
            <form id="log-form" onSubmit={handleLog} className="space-y-4 scroll-mt-24 transition-all duration-300 rounded-2xl">
                {/* Form Section Header */}
                <div className="flex items-center justify-between gap-2 pt-1">
                    <div>
                        <h2 className="text-base sm:text-lg font-bold text-[#0B1F17] dark:text-[#ECF7F1]">
                            Log today&apos;s progress
                        </h2>
                        <p className="text-xs text-[#647D71] dark:text-[#93AFA2]">
                            Enter your weight, intake, and daily habits across the sections below
                        </p>
                    </div>
                </div>

                {/* Section 1: Date & Body Intake */}
                <div className="card space-y-4">
                    <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-[#047857] dark:text-[#34D399]" />
                        <h3 className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] text-base">
                            Date &amp; core metrics
                        </h3>
                    </div>
                    <div className="grid sm:grid-cols-3 gap-4">
                        <div>
                            <label className="input-label normal-case tracking-normal ml-0 font-medium">
                                Date (past 30 days to today)
                            </label>
                            <input
                                type="date"
                                min={minDate}
                                max={todayStr}
                                value={form.date}
                                onChange={e => set('date', e.target.value)}
                                className="input-field tabular-nums"
                                required
                            />
                        </div>
                        <div>
                            <label className="input-label normal-case tracking-normal ml-0 font-medium">
                                Weight
                            </label>
                            <div className="relative">
                                <input
                                    type="number"
                                    value={form.weight}
                                    onChange={e => set('weight', e.target.value)}
                                    className="input-field pr-10 tabular-nums"
                                    placeholder="70.5"
                                    step="0.1"
                                    required
                                />
                                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">kg</span>
                            </div>
                        </div>
                        <div>
                            <label className="input-label normal-case tracking-normal ml-0 font-medium">
                                Calories consumed
                            </label>
                            <div className="relative">
                                <input
                                    type="number"
                                    value={form.calories_consumed}
                                    onChange={e => set('calories_consumed', e.target.value)}
                                    className="input-field pr-12 tabular-nums"
                                    placeholder="1850"
                                    required
                                />
                                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">kcal</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Section 2: Macronutrients */}
                <div className="card space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <Flame className="w-4 h-4 text-[#B45309] dark:text-[#FBBF24]" />
                            <h3 className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] text-base">
                                Macronutrients
                            </h3>
                        </div>
                        <span className="text-[11px] font-medium text-[#647D71] dark:text-[#678578]">Optional</span>
                    </div>
                    <div className="grid sm:grid-cols-3 gap-4">
                        <div>
                            <label className="input-label normal-case tracking-normal ml-0 font-medium">Protein</label>
                            <div className="relative">
                                <input
                                    type="number"
                                    value={form.protein}
                                    onChange={e => set('protein', e.target.value)}
                                    className="input-field pr-9 tabular-nums"
                                    placeholder="120"
                                />
                                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">g</span>
                            </div>
                        </div>
                        <div>
                            <label className="input-label normal-case tracking-normal ml-0 font-medium">Carbs</label>
                            <div className="relative">
                                <input
                                    type="number"
                                    value={form.carbs}
                                    onChange={e => set('carbs', e.target.value)}
                                    className="input-field pr-9 tabular-nums"
                                    placeholder="210"
                                />
                                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">g</span>
                            </div>
                        </div>
                        <div>
                            <label className="input-label normal-case tracking-normal ml-0 font-medium">Fat</label>
                            <div className="relative">
                                <input
                                    type="number"
                                    value={form.fat}
                                    onChange={e => set('fat', e.target.value)}
                                    className="input-field pr-9 tabular-nums"
                                    placeholder="55"
                                />
                                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">g</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Section 3: Lifestyle & Activity */}
                <div className="card space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <Activity className="w-4 h-4 text-[#047857] dark:text-[#34D399]" />
                            <h3 className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] text-base">
                                Lifestyle &amp; activity
                            </h3>
                        </div>
                        <span className="text-[11px] font-medium text-[#647D71] dark:text-[#678578]">Optional</span>
                    </div>
                    <div className="grid sm:grid-cols-3 gap-4">
                        <div>
                            <label className="input-label normal-case tracking-normal ml-0 font-medium inline-flex items-center gap-1.5">
                                <Droplets className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                                <span>Water intake</span>
                            </label>
                            <div className="relative">
                                <input
                                    type="number"
                                    value={form.water_intake_liters}
                                    onChange={e => set('water_intake_liters', e.target.value)}
                                    className="input-field pr-9 tabular-nums"
                                    placeholder="3.0"
                                    step="0.1"
                                />
                                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">L</span>
                            </div>
                        </div>
                        <div>
                            <label className="input-label normal-case tracking-normal ml-0 font-medium inline-flex items-center gap-1.5">
                                <Footprints className="w-3.5 h-3.5 text-[#047857] dark:text-[#34D399]" />
                                <span>Steps (daily)</span>
                            </label>
                            <div className="relative">
                                <input
                                    type="number"
                                    value={form.steps}
                                    onChange={e => set('steps', e.target.value)}
                                    className="input-field pr-14 tabular-nums"
                                    placeholder="8500"
                                />
                                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">steps</span>
                            </div>
                        </div>
                        <div>
                            <label className="input-label normal-case tracking-normal ml-0 font-medium inline-flex items-center gap-1.5">
                                <Moon className="w-3.5 h-3.5 text-[#B45309] dark:text-[#FBBF24]" />
                                <span>Sleep hours</span>
                            </label>
                            <div className="relative">
                                <input
                                    type="number"
                                    value={form.sleep_hours}
                                    onChange={e => set('sleep_hours', e.target.value)}
                                    className="input-field pr-11 tabular-nums"
                                    placeholder="7.5"
                                    step="0.5"
                                />
                                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">hrs</span>
                            </div>
                        </div>
                    </div>

                    <div className="pt-1">
                        <button
                            type="button"
                            onClick={() => set('workout_done', !form.workout_done)}
                            className={`w-full sm:w-auto px-4 py-2.5 rounded-xl border text-left transition-all inline-flex items-center gap-2.5 text-xs font-bold ${
                                form.workout_done
                                    ? 'bg-[#DDF5E8] border-[#047857] text-[#047857] dark:bg-[#11382B] dark:border-[#34D399] dark:text-[#34D399]'
                                    : 'bg-[#EEF5F1] border-[#DCE8E1] text-[#4B6358] hover:border-[#047857]/40 dark:bg-[#14271F] dark:border-[#1B332A] dark:text-[#93AFA2] dark:hover:border-[#34D399]/40'
                            }`}
                        >
                            <span className={`w-4 h-4 rounded flex items-center justify-center border ${
                                form.workout_done
                                    ? 'bg-[#047857] border-[#047857] text-white dark:bg-[#34D399] dark:border-[#34D399] dark:text-[#04130D]'
                                    : 'border-[#647D71]/50 bg-white dark:bg-[#0E1B16]'
                            }`}>
                                {form.workout_done && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <Dumbbell className="w-3.5 h-3.5" />
                            <span>Workout done today</span>
                        </button>
                    </div>
                </div>

                {/* Section 4: Notes & Save */}
                <div className="card space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-[#047857] dark:text-[#34D399]" />
                            <h3 className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] text-base">
                                Notes &amp; reflections
                            </h3>
                        </div>
                        <span className="text-[11px] font-medium text-[#647D71] dark:text-[#678578]">Optional</span>
                    </div>

                    <textarea
                        value={form.notes}
                        onChange={e => set('notes', e.target.value)}
                        className="input-field"
                        placeholder="e.g. Felt energetic throughout the day, hit water target easily..."
                        rows={2}
                    />

                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={loading}
                            className="btn-primary min-h-[44px] px-6 py-2.5 text-sm font-bold inline-flex items-center gap-2"
                        >
                            {loading ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    <span>Saving...</span>
                                </>
                            ) : (
                                <>
                                    <Check className="w-4 h-4" />
                                    <span>Log Progress</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </form>

            {/* Dynamic Calorie Recalibration Modal */}
            {recalibrationModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
                    <div className="bg-white dark:bg-[#0E1B16] border border-emerald-100 dark:border-white/15 rounded-3xl max-w-lg w-full p-6 md:p-8 shadow-2xl relative overflow-hidden">
                        <div className="absolute -right-20 -top-20 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

                        <div className="flex items-start justify-between gap-4 mb-5">
                            <div className="flex items-center gap-3">
                                <div className="w-12 h-12 rounded-2xl bg-[#DDF5E8] dark:bg-[#11382B] text-[#047857] dark:text-[#34D399] flex items-center justify-center shadow-sm">
                                    <Scale className="w-6 h-6" />
                                </div>
                                <div>
                                    <span className="text-[11px] font-black tracking-widest text-emerald-600 dark:text-[#34D399] uppercase bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-full">
                                        Clinical Recalibration
                                    </span>
                                    <h3 className="text-xl font-black text-gray-900 dark:text-white mt-0.5">
                                        Dynamic Target Recalibration
                                    </h3>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setRecalibrationModal(null)}
                                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1.5 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/40 rounded-2xl p-4 mb-5 text-sm text-emerald-900 dark:text-emerald-200 font-medium">
                            <p>{recalibrationModal.message}</p>
                        </div>

                        <div className="space-y-3 mb-6">
                            <h4 className="text-xs font-black uppercase tracking-wider text-gray-400">
                                Target Comparison Preview
                            </h4>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="bg-gray-50 dark:bg-black/30 p-3 rounded-2xl border border-gray-100 dark:border-white/10">
                                    <span className="text-[11px] font-bold text-gray-400 uppercase">Body Weight</span>
                                    <div className="flex items-center gap-2 mt-1">
                                        <span className="text-sm font-semibold text-gray-500 line-through">
                                            {recalibrationModal.old_weight} kg
                                        </span>
                                        <ArrowRight className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                        <span className="text-base font-black text-gray-900 dark:text-white">
                                            {recalibrationModal.new_weight} kg
                                        </span>
                                    </div>
                                </div>

                                <div className="bg-gray-50 dark:bg-black/30 p-3 rounded-2xl border border-gray-100 dark:border-white/10">
                                    <span className="text-[11px] font-bold text-gray-400 uppercase">Daily Calories</span>
                                    <div className="flex items-center gap-2 mt-1">
                                        <span className="text-sm font-semibold text-gray-500 line-through">
                                            {recalibrationModal.old_target} kcal
                                        </span>
                                        <ArrowRight className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                        <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
                                            {recalibrationModal.new_target} kcal
                                        </span>
                                    </div>
                                </div>

                                <div className="bg-gray-50 dark:bg-black/30 p-3 rounded-2xl border border-gray-100 dark:border-white/10">
                                    <span className="text-[11px] font-bold text-gray-400 uppercase">BMR (Mifflin-St Jeor)</span>
                                    <div className="flex items-center gap-2 mt-1">
                                        <span className="text-sm font-semibold text-gray-500 line-through">
                                            {recalibrationModal.old_bmr} kcal
                                        </span>
                                        <ArrowRight className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                        <span className="text-base font-black text-gray-900 dark:text-white">
                                            {recalibrationModal.new_bmr} kcal
                                        </span>
                                    </div>
                                </div>

                                <div className="bg-gray-50 dark:bg-black/30 p-3 rounded-2xl border border-gray-100 dark:border-white/10">
                                    <span className="text-[11px] font-bold text-gray-400 uppercase">TDEE Expenditure</span>
                                    <div className="flex items-center gap-2 mt-1">
                                        <span className="text-sm font-semibold text-gray-500 line-through">
                                            {recalibrationModal.old_tdee} kcal
                                        </span>
                                        <ArrowRight className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                        <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
                                            {recalibrationModal.new_tdee} kcal
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <p className="text-xs text-gray-500 dark:text-gray-400 mb-6 leading-relaxed">
                            As your body composition shifts, recalculating energy requirements prevents metabolic adaptation and weight plateaus.
                        </p>

                        <div className="flex flex-col sm:flex-row gap-3">
                            <button
                                type="button"
                                onClick={() => handleRecalibrate(recalibrationModal.new_weight)}
                                disabled={recalibrating}
                                className="btn-primary flex-1 py-3 flex items-center justify-center gap-2 font-bold shadow-lg shadow-emerald-600/20"
                            >
                                {recalibrating ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" /> Recalibrating...
                                    </>
                                ) : (
                                    <>
                                        <Sparkles className="w-4 h-4" /> Recalibrate Targets Now
                                    </>
                                )}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setRecalibrationModal(null)
                                    setDismissedBanner(true)
                                }}
                                disabled={recalibrating}
                                className="btn-secondary py-3 px-5 text-sm font-semibold text-gray-600 dark:text-gray-300"
                            >
                                Keep Current Targets
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
