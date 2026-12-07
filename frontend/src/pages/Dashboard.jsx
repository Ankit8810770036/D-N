import { useState, useEffect, useMemo } from 'react'
import { useLocation, Link } from 'react-router-dom'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useQuery } from '@tanstack/react-query'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts'
import OnboardingWizard from '../components/OnboardingWizard'
import BadgeSection from '../components/BadgeSection'
import CelebrationOverlay from '../components/CelebrationOverlay'
import { DailyChallengesCard } from '../components/TokenWallet'
import TodayMealSection from '../components/TodayMealSection'
import { Flame, Calendar, CheckCircle2, Dumbbell } from 'lucide-react'
import { getLocalTodayStr } from '../utils/mealWindows'

export default function Dashboard() {
    const { user } = useAuth()
    const location = useLocation()
    const [isWizardOpen, setIsWizardOpen] = useState(false)

    // Track local today's date reactively so crossing 12:00 AM midnight resets Today's Calories immediately
    const [localToday, setLocalToday] = useState(() => getLocalTodayStr())

    useEffect(() => {
        const syncDate = () => {
            const nextToday = getLocalTodayStr()
            setLocalToday((prev) => (prev !== nextToday ? nextToday : prev))
        }
        const interval = setInterval(syncDate, 30000)
        window.addEventListener('focus', syncDate)
        document.addEventListener('visibilitychange', syncDate)
        return () => {
            clearInterval(interval)
            window.removeEventListener('focus', syncDate)
            document.removeEventListener('visibilitychange', syncDate)
        }
    }, [])

    // User-scoped localStorage keys to strictly isolate every user's data
    const uid = user?.id
    const profileCacheKey = uid ? `user_profile_cache_${uid}` : null
    const onboardingKey = uid ? `metrics_onboarding_completed_${uid}` : null
    const seenBadgesKey = uid ? `seen_badges_${uid}` : null

    // Read cached profile data so initial render is instant with 0 flicker
    const cachedProfileData = useMemo(() => {
        try {
            if (profileCacheKey) {
                const raw = localStorage.getItem(profileCacheKey)
                if (raw) {
                    const parsed = JSON.parse(raw)
                    if (parsed?.profile || parsed?.metrics) {
                        // Never carry yesterday's consumed calories past 12:00 AM midnight
                        if (parsed._cachedDate && parsed._cachedDate !== localToday && parsed.metrics) {
                            return {
                                ...parsed,
                                metrics: { ...parsed.metrics, calories_consumed: 0 },
                            }
                        }
                        return parsed
                    }
                }
            }
            if (user?.profile) {
                return {
                    profile: user.profile,
                    metrics: {
                        streak: user.current_streak ?? user.streak ?? 0,
                        current_streak: user.current_streak ?? user.streak ?? 0,
                        longest_streak: user.longest_streak ?? 0,
                    }
                }
            }
            return null
        } catch {
            return null
        }
    }, [user, profileCacheKey, localToday])

    const { data: profileData, isLoading: loadingProfile, isError: isProfileError, isSuccess: isProfileSuccess } = useQuery({
        queryKey: ['profile', uid, localToday],
        enabled: !!uid,
        queryFn: async () => {
            const res = await api.get(`/profile?date=${localToday}`)
            if (res.data && uid) {
                try {
                    if (profileCacheKey) localStorage.setItem(profileCacheKey, JSON.stringify({ ...res.data, _cachedDate: localToday }))
                    if (onboardingKey) {
                        if (res.data.profile && (res.data.profile.bmi || res.data.profile.height_cm || res.data.profile.age)) {
                            localStorage.setItem(onboardingKey, 'true')
                        } else {
                            localStorage.removeItem(onboardingKey)
                        }
                    }
                } catch (_) {}
            }
            return res.data
        },
        initialData: cachedProfileData,
        initialDataUpdatedAt: cachedProfileData?._cachedDate === localToday ? Date.now() : 0,
        staleTime: 30 * 1000,
    })

    const activeProfileData = profileData || cachedProfileData;
    const profile = activeProfileData?.profile;
    const metrics = activeProfileData?.metrics;

    // Check if user has metrics stored anywhere in state, cache, or auth
    const hasExistingMetrics = useMemo(() => {
        if (onboardingKey && localStorage.getItem(onboardingKey) === 'true') return true
        if (profile?.bmi || profile?.height_cm || profile?.age) return true
        if (user?.profile?.bmi || user?.profile?.height_cm || user?.profile?.age) return true
        if (cachedProfileData?.profile?.bmi || cachedProfileData?.profile?.height_cm) return true
        return false
    }, [profile, user, cachedProfileData, onboardingKey])

    const { data: plan, isLoading: loadingPlan } = useQuery({
        queryKey: ['mealPlan', uid, localToday],
        enabled: !!uid,
        queryFn: () => api.get(`/meal-plan?date=${localToday}`).then(res => res.data).catch(() => null),
    })

    const { data: summary, isLoading: loadingSummary } = useQuery({
        queryKey: ['summary', uid],
        enabled: !!uid,
        queryFn: () => api.get(`/report/summary?date=${localToday}`).then(res => res.data).catch(() => null),
        staleTime: 30 * 1000,
    })

    // Keep localStorage streak cache perfectly in sync whenever summary loads
    useEffect(() => {
        if (summary?.stats?.current_streak !== undefined && profileCacheKey) {
            try {
                const raw = localStorage.getItem(profileCacheKey)
                let parsed = raw ? JSON.parse(raw) : {}
                parsed.metrics = {
                    ...(parsed.metrics || {}),
                    current_streak: summary.stats.current_streak,
                    streak: summary.stats.current_streak,
                    longest_streak: summary.stats.longest_streak || summary.stats.current_streak
                }
                localStorage.setItem(profileCacheKey, JSON.stringify(parsed))
            } catch (_) {}
        }
    }, [summary, profileCacheKey])

    const loading = loadingProfile || loadingPlan || loadingSummary
    const [celebratingBadges, setCelebratingBadges] = useState([])
    const badges = summary?.badges || []

    const consumedFromPlan = useMemo(() => {
        if (!plan?.meals) return null
        let total = 0
        let hasItems = false
        for (const slot of ['breakfast', 'lunch', 'snack', 'dinner']) {
            const items = plan.meals[slot] || []
            if (items.length > 0) hasItems = true
            for (const item of items) {
                if (item.is_consumed) {
                    total += Number(item.calories || item.food?.calories || item.recipe?.calories || 0)
                }
            }
        }
        return hasItems ? Math.round(total) : null
    }, [plan?.meals])

    useEffect(() => {
        if (!loading && location.hash === '#daily-challenges') {
            const timer = setTimeout(() => {
                const el = document.getElementById('daily-challenges')
                if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
                    el.classList.add('ring-4', 'ring-amber-400', 'ring-offset-2', 'shadow-2xl')
                    setTimeout(() => {
                        el.classList.remove('ring-4', 'ring-amber-400', 'ring-offset-2', 'shadow-2xl')
                    }, 2000)
                }
            }, 100)
            return () => clearTimeout(timer)
        }
    }, [location.hash, loading])

    useEffect(() => {
        if (badges.length > 0 && seenBadgesKey) {
            try {
                const seenBadges = JSON.parse(localStorage.getItem(seenBadgesKey) || '[]')
                const newBadges = badges.filter(b => !b.celebrated_at && !seenBadges.includes(b.id))
                if (newBadges.length > 0) {
                    setCelebratingBadges(newBadges)
                }
            } catch (_) {}
        }
    }, [badges, seenBadgesKey])

    const handleCelebrationComplete = () => {
        const badgeIds = celebratingBadges.map(b => b.id).filter(Boolean)
        if (seenBadgesKey && badgeIds.length > 0) {
            try {
                const seenBadges = JSON.parse(localStorage.getItem(seenBadgesKey) || '[]')
                const updatedSeen = [...new Set([...seenBadges, ...badgeIds])]
                localStorage.setItem(seenBadgesKey, JSON.stringify(updatedSeen))
            } catch (_) {}
        }
        if (badgeIds.length > 0) {
            api.post('/badges/seen', { badge_ids: badgeIds }).catch(() => {})
        }
        setCelebratingBadges([])
    }

    if (loading) return (
        <div className="space-y-6 animate-pulse">
            <div className="page-header">
                <div className="h-8 bg-slate-200 dark:bg-white/10 rounded-xl w-64 mt-1"></div>
                <div className="h-4 bg-slate-100 dark:bg-white/5 rounded-lg w-96 mt-3"></div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                {[1, 2, 3, 4, 5].map(i => (
                    <div key={i} className="card p-5 h-[116px] flex flex-col items-center justify-center gap-3">
                        <div className="h-8 bg-slate-200 dark:bg-white/10 rounded-xl w-16"></div>
                        <div className="h-3 bg-slate-100 dark:bg-white/5 rounded w-20"></div>
                    </div>
                ))}
            </div>

            <div className="grid md:grid-cols-2 gap-4">
                <div className="card h-[280px] flex flex-col items-center justify-center">
                    <div className="w-32 h-32 rounded-full border-[12px] border-slate-100 dark:border-white/10"></div>
                </div>
                <div className="card h-[280px] space-y-4">
                    <div className="h-5 bg-slate-200 dark:bg-white/10 rounded w-32 mb-4"></div>
                    {[1, 2, 3, 4].map(i => (
                        <div key={i} className="h-10 bg-slate-50 dark:bg-white/5 rounded-xl flex items-center p-2 gap-3">
                            <div className="w-6 h-6 rounded shrink-0 bg-slate-200 dark:bg-white/10"></div>
                            <div className="h-3 bg-slate-200 dark:bg-white/10 rounded w-1/3"></div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )

    const macroRaw = metrics?.macros ? [
        { name: 'Protein', value: Math.round(metrics.macros.protein_g), calPerG: 4, color: 'var(--macro-protein)' },
        { name: 'Carbs', value: Math.round(metrics.macros.carbs_g), calPerG: 4, color: 'var(--macro-carbs)' },
        { name: 'Fat', value: Math.round(metrics.macros.fat_g), calPerG: 9, color: 'var(--macro-fat)' },
    ] : (profile?.calories_target ? [
        { name: 'Protein', value: Math.round((profile.calories_target * 0.3) / 4), calPerG: 4, color: 'var(--macro-protein)' },
        { name: 'Carbs', value: Math.round((profile.calories_target * 0.45) / 4), calPerG: 4, color: 'var(--macro-carbs)' },
        { name: 'Fat', value: Math.round((profile.calories_target * 0.25) / 9), calPerG: 9, color: 'var(--macro-fat)' },
    ] : [])

    const totalMacroCal = macroRaw.reduce((sum, m) => sum + (m.value * m.calPerG), 0) || 1
    const macroData = macroRaw.map(m => ({
        ...m,
        pct: Math.round(((m.value * m.calPerG) / totalMacroCal) * 100),
    }))

    const getBMIClass = (bmi) => {
        if (!bmi) return { label: 'Pending', pillClass: 'bg-[#EEF5F1] text-[#647D71] border-[#DCE8E1] dark:bg-[#14271F] dark:text-[#678578] dark:border-[#1B332A]' }
        if (bmi < 18.5) return { label: 'Underweight', pillClass: 'bg-blue-50 text-[#2563EB] border-[#2563EB]/25 dark:bg-[#10263b] dark:text-[#60A5FA] dark:border-[#60A5FA]/30' }
        if (bmi < 25) return { label: 'Normal', pillClass: 'bg-[#DDF5E8] text-[#047857] border-[#047857]/25 dark:bg-[#11382B] dark:text-[#34D399] dark:border-[#34D399]/30' }
        if (bmi < 30) return { label: 'Overweight', pillClass: 'bg-[#FEF3C7] text-[#B45309] border-[#B45309]/25 dark:bg-[#32280E] dark:text-[#FBBF24] dark:border-[#FBBF24]/30' }
        return { label: 'Obese', pillClass: 'bg-rose-50 text-[#DC2626] border-[#DC2626]/25 dark:bg-[#2c1215] dark:text-[#F87171] dark:border-[#F87171]/30' }
    }

    const getBMIMarkerPct = (bmi) => {
        if (!bmi || Number.isNaN(bmi)) return 0
        if (bmi < 18.5) return Math.min(24.5, Math.max(4, ((bmi - 12) / 6.5) * 21 + 4))
        if (bmi < 25) return 25 + ((bmi - 18.5) / 6.5) * 25
        if (bmi < 30) return 50 + ((bmi - 25) / 5) * 25
        return Math.min(96, 75 + ((bmi - 30) / 10) * 21)
    }

    const bmiValue = profile?.bmi ? Number(profile.bmi) : null
    const bmiInfo = getBMIClass(bmiValue)
    const bmiMarkerPct = getBMIMarkerPct(bmiValue)

    const targetCal = profile?.calories_target ? Math.round(profile.calories_target) : 0
    const consumedCal = consumedFromPlan !== null ? consumedFromPlan : Math.round(metrics?.calories_consumed || 0)
    const remainingCal = targetCal ? Math.max(0, targetCal - consumedCal) : 0
    const caloriePct = targetCal ? Math.min(100, Math.round((consumedCal / targetCal) * 100)) : 0

    const ringRadius = 58
    const ringCircumference = 2 * Math.PI * ringRadius
    const ringOffset = ringCircumference * (1 - caloriePct / 100)

    // Synchronized streak calculation matching Profile and Reports
    const currentStreakValue = Number(
        summary?.stats?.current_streak ??
        summary?.stats?.streak ??
        (profileData ? metrics?.current_streak ?? metrics?.streak : null) ??
        user?.current_streak ??
        user?.streak ??
        cachedProfileData?.metrics?.current_streak ??
        0
    );
    const longestStreakValue = Math.max(
        currentStreakValue,
        Number(
            summary?.stats?.longest_streak ??
            (profileData ? metrics?.longest_streak : null) ??
            user?.longest_streak ??
            cachedProfileData?.metrics?.longest_streak ??
            currentStreakValue
        )
    );

    const weekDays = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
    const todayMonIdx = (new Date().getDay() + 6) % 7
    const activeStreakDays = Math.min(currentStreakValue, todayMonIdx + 1)

    return (
        <div className="space-y-4 w-full min-w-0">
            {/* Landing Viewport Hero: 4 Main Containers */}
            <div className="flex flex-col gap-4 lg:min-h-[calc(100vh-136px)]">
                {/* Top Row: Today's Calories (8 cols) + BMI & Day Streak (4 cols) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 w-full lg:min-h-[250px]">
                    {/* Today's Calories Card */}
                    <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-5 sm:p-7 flex flex-col sm:flex-row items-center gap-6 lg:gap-8">
                        {/* Circular Progress Ring */}
                        <div className="relative w-36 h-36 sm:w-44 sm:h-44 shrink-0 flex items-center justify-center">
                        <svg className="w-full h-full -rotate-90" viewBox="0 0 140 140">
                            <circle
                                cx="70"
                                cy="70"
                                r={ringRadius}
                                fill="none"
                                stroke="var(--surface-raised)"
                                strokeWidth="12"
                            />
                            <circle
                                cx="70"
                                cy="70"
                                r={ringRadius}
                                fill="none"
                                stroke="var(--brand-primary)"
                                strokeWidth="12"
                                strokeLinecap="round"
                                strokeDasharray={ringCircumference}
                                strokeDashoffset={ringOffset}
                                className="transition-all duration-500"
                            />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                            <span className="text-3xl font-bold text-[#0B1F17] dark:text-[#ECF7F1] tabular-nums leading-none">
                                {consumedCal.toLocaleString()}
                            </span>
                            <span className="text-[11px] text-[#647D71] dark:text-[#678578] mt-1.5">
                                kcal eaten
                            </span>
                        </div>
                    </div>

                    {/* Right Stats & Progress Bar */}
                    <div className="flex-1 w-full space-y-4 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-base font-bold text-[#0B1F17] dark:text-[#ECF7F1]">
                                Today&apos;s calories
                            </h2>
                            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#DDF5E8] text-[#047857] border border-[#047857]/25 dark:bg-[#11382B] dark:text-[#34D399] dark:border-[#34D399]/30 tabular-nums">
                                {caloriePct}% of target
                            </span>
                        </div>

                        <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2 sm:gap-3">
                            <div className="rounded-xl bg-[#EEF5F1] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] p-2.5 sm:p-3">
                                <p className="text-[9px] min-[400px]:text-[10px] font-semibold uppercase tracking-wider text-[#4B6358] dark:text-[#93AFA2] truncate">
                                    Daily Target
                                </p>
                                <p className="text-base min-[400px]:text-lg sm:text-xl font-bold text-[#0B1F17] dark:text-[#ECF7F1] tabular-nums mt-1 leading-tight">
                                    {targetCal ? targetCal.toLocaleString() : '—'}
                                </p>
                                <p className="text-[11px] text-[#647D71] dark:text-[#678578] mt-0.5">kcal</p>
                            </div>

                            <div className="rounded-xl bg-[#EEF5F1] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] p-2.5 sm:p-3">
                                <p className="text-[9px] min-[400px]:text-[10px] font-semibold uppercase tracking-wider text-[#4B6358] dark:text-[#93AFA2] truncate">
                                    Consumed
                                </p>
                                <p className="text-base min-[400px]:text-lg sm:text-xl font-bold text-[#047857] dark:text-[#34D399] tabular-nums mt-1 leading-tight">
                                    {consumedCal.toLocaleString()}
                                </p>
                                <p className="text-[11px] text-[#647D71] dark:text-[#678578] mt-0.5">kcal</p>
                            </div>

                            <div className="rounded-xl bg-[#EEF5F1] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] p-2.5 sm:p-3">
                                <p className="text-[9px] min-[400px]:text-[10px] font-semibold uppercase tracking-wider text-[#4B6358] dark:text-[#93AFA2] truncate">
                                    Remaining
                                </p>
                                <p className="text-base min-[400px]:text-lg sm:text-xl font-bold text-[#0B1F17] dark:text-[#ECF7F1] tabular-nums mt-1 leading-tight">
                                    {targetCal ? remainingCal.toLocaleString() : '—'}
                                </p>
                                <p className="text-[11px] text-[#647D71] dark:text-[#678578] mt-0.5">kcal</p>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs tabular-nums">
                                <span className="text-[#647D71] dark:text-[#678578]">
                                    {consumedCal.toLocaleString()} of {targetCal ? targetCal.toLocaleString() : '—'} kcal
                                </span>
                                <span className="font-semibold text-[#0B1F17] dark:text-[#ECF7F1]">
                                    {targetCal ? `${remainingCal.toLocaleString()} left` : '—'}
                                </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-[#EEF5F1] dark:bg-[#14271F] overflow-hidden">
                                <div
                                    className="h-full rounded-full bg-[#047857] dark:bg-[#34D399] transition-all duration-500"
                                    style={{ width: `${caloriePct}%` }}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Stacked Column: BMI + Day Streak */}
                <div className="lg:col-span-4 flex flex-col gap-4">
                    {/* BODY MASS INDEX */}
                    <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-5 flex-1 flex flex-col justify-between space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#4B6358] dark:text-[#93AFA2]">
                                Body Mass Index
                            </span>
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${bmiInfo.pillClass}`}>
                                {bmiInfo.label}
                            </span>
                        </div>

                        <div className="text-3xl font-bold text-[#0B1F17] dark:text-[#ECF7F1] tabular-nums leading-none">
                            {bmiValue !== null ? bmiValue.toFixed(2) : '—'}
                        </div>

                        <div className="space-y-2">
                            <div className="relative py-1">
                                <div className="grid grid-cols-4 gap-1 h-1.5 rounded-full overflow-hidden">
                                    <div className="bg-[#2563EB] dark:bg-[#60A5FA] rounded-l-full" />
                                    <div className="bg-[#059669] dark:bg-[#34D399]" />
                                    <div className="bg-[#D97706] dark:bg-[#FBBF24]" />
                                    <div className="bg-[#DC2626] dark:bg-[#F87171] rounded-r-full" />
                                </div>
                                {bmiValue !== null && (
                                    <span
                                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-3.5 rounded-full bg-white border-2 border-[#0B1F17] dark:border-[#0E1B16] shadow-sm"
                                        style={{ left: `${bmiMarkerPct}%` }}
                                    />
                                )}
                            </div>
                            <p className="text-xs text-[#647D71] dark:text-[#678578]">
                                Healthy range 18.5 – 24.9
                            </p>
                        </div>
                    </div>

                    {/* DAY STREAK */}
                    <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-5 flex-1 flex flex-col justify-between space-y-3">
                        <div className="flex items-center gap-1.5">
                            <Flame className="w-3.5 h-3.5 text-[#B45309] dark:text-[#FBBF24]" />
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#4B6358] dark:text-[#93AFA2]">
                                Day Streak
                            </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <span className="text-3xl font-bold text-[#B45309] dark:text-[#FBBF24] tabular-nums leading-none">
                                    {currentStreakValue}
                                </span>
                                <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#EEF5F1] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] text-[#0B1F17] dark:text-[#ECF7F1] tabular-nums">
                                    Best: {longestStreakValue}d
                                </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                                {weekDays.map((day, idx) => {
                                    const isActive = idx <= todayMonIdx && idx > todayMonIdx - activeStreakDays
                                    const isToday = idx === todayMonIdx
                                    return (
                                        <div key={idx} className="flex flex-col items-center gap-1.5">
                                            <span
                                                className={`w-2.5 h-2.5 rounded-full transition-colors ${
                                                    isActive
                                                        ? 'bg-[#B45309] dark:bg-[#FBBF24]'
                                                        : 'bg-[#EEF5F1] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A]'
                                                }`}
                                            />
                                            <span className={`text-[10px] font-semibold ${
                                                isToday
                                                    ? 'text-[#0B1F17] dark:text-[#ECF7F1]'
                                                    : 'text-[#647D71] dark:text-[#678578]'
                                            }`}>
                                                {day}
                                            </span>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {!hasExistingMetrics && !isProfileError && !loadingProfile && (
                <div className="rounded-2xl w-full border-dashed border-2 border-[#047857]/40 dark:border-[#34D399]/35 bg-[#DDF5E8]/40 dark:bg-[#0E1B16] flex flex-col items-center py-8 gap-3">
                    <span className="text-4xl">🧬</span>
                    <p className="font-bold text-[#0B1F17] dark:text-[#ECF7F1]">Complete Your Health Profile</p>
                    <p className="text-sm text-[#4B6358] dark:text-[#93AFA2] text-center max-w-md">Add your metrics to get your BMI, calorie target, and personalized meal plan</p>
                    <button onClick={() => setIsWizardOpen(true)} className="btn-primary btn-sm mt-1">Start Onboarding Wizard →</button>
                </div>
            )}

            <OnboardingWizard
                isOpen={isWizardOpen || (!hasExistingMetrics && isProfileSuccess && Boolean(profileData) && !profile?.bmi && navigator.onLine)}
                initialData={profile || {}}
                onComplete={() => setIsWizardOpen(false)}
            />

            {/* Middle Row: Macro Targets (5 cols) + Current Meal (7 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 w-full min-w-0 lg:flex-1">
                {/* Macro Targets */}
                {macroData.length > 0 && (
                    <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-5 sm:p-6 flex flex-col justify-between space-y-5 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-base font-bold text-[#0B1F17] dark:text-[#ECF7F1]">Macro targets</h2>
                            <span className="text-xs text-[#647D71] dark:text-[#678578]">Daily split</span>
                        </div>

                        <div className="relative h-52 lg:flex-1 lg:min-h-[220px] w-full flex items-center justify-center">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={macroData}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius="66%"
                                        outerRadius="90%"
                                        paddingAngle={3}
                                        stroke="none"
                                        dataKey="value"
                                    >
                                        {macroData.map((d, i) => <Cell key={i} fill={d.color} />)}
                                    </Pie>
                                    <Tooltip formatter={(v, n) => [`${v}g`, n]} />
                                </PieChart>
                            </ResponsiveContainer>
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                                <span className="text-2xl font-bold text-[#0B1F17] dark:text-[#ECF7F1] tabular-nums leading-none">
                                    {targetCal ? targetCal.toLocaleString() : '—'}
                                </span>
                                <span className="text-[11px] text-[#647D71] dark:text-[#678578] mt-1">
                                    kcal / day
                                </span>
                            </div>
                        </div>

                        <div className="space-y-3.5">
                            {macroData.map(d => (
                                <div key={d.name} className="space-y-1.5">
                                    <div className="flex items-center justify-between text-xs">
                                        <div className="flex items-center gap-2">
                                            <span className="w-2 h-2 rounded-full inline-block" style={{ background: d.color }} />
                                            <span className="text-[#4B6358] dark:text-[#93AFA2] font-medium">{d.name}</span>
                                        </div>
                                        <div className="flex items-center gap-2 tabular-nums">
                                            <span className="font-bold text-[#0B1F17] dark:text-[#ECF7F1]">{d.value} g</span>
                                            <span className="text-[#647D71] dark:text-[#678578] w-8 text-right">{d.pct}%</span>
                                        </div>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-[#EEF5F1] dark:bg-[#14271F] overflow-hidden">
                                        <div
                                            className="h-full rounded-full transition-all duration-500"
                                            style={{ width: `${d.pct}%`, backgroundColor: d.color }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Current Meal */}
                <div className={`flex flex-col ${macroData.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
                    <TodayMealSection
                        plan={plan}
                        localToday={localToday}
                        profile={profile}
                    />
                </div>
            </div>
            </div>

            {/* Bottom Summary Row: Plans generated, Days logged, Workouts done */}
            {summary?.stats && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-4 sm:p-5 flex items-center gap-4">
                        <div className="w-11 h-11 rounded-xl bg-[#DDF5E8] dark:bg-[#11382B] border border-[#047857]/20 dark:border-[#34D399]/25 text-[#047857] dark:text-[#34D399] flex items-center justify-center shrink-0">
                            <Calendar className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-[#0B1F17] dark:text-[#ECF7F1] tabular-nums leading-none">
                                {summary.stats.total_plans_generated}
                            </p>
                            <p className="text-xs text-[#647D71] dark:text-[#678578] mt-1">Plans generated</p>
                        </div>
                    </div>

                    <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-4 sm:p-5 flex items-center gap-4">
                        <div className="w-11 h-11 rounded-xl bg-[#DDF5E8] dark:bg-[#11382B] border border-[#047857]/20 dark:border-[#34D399]/25 text-[#047857] dark:text-[#34D399] flex items-center justify-center shrink-0">
                            <CheckCircle2 className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-[#0B1F17] dark:text-[#ECF7F1] tabular-nums leading-none">
                                {summary.stats.total_logs}
                            </p>
                            <p className="text-xs text-[#647D71] dark:text-[#678578] mt-1">Days logged</p>
                        </div>
                    </div>

                    <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-4 sm:p-5 flex items-center gap-4">
                        <div className="w-11 h-11 rounded-xl bg-[#DDF5E8] dark:bg-[#11382B] border border-[#047857]/20 dark:border-[#34D399]/25 text-[#047857] dark:text-[#34D399] flex items-center justify-center shrink-0">
                            <Dumbbell className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-[#0B1F17] dark:text-[#ECF7F1] tabular-nums leading-none">
                                {summary.stats.workout_days}
                            </p>
                            <p className="text-xs text-[#647D71] dark:text-[#678578] mt-1">Workouts done</p>
                        </div>
                    </div>
                </div>
            )}

            {/* Achievements */}
            <BadgeSection badges={badges} />

            {/* Daily Challenges */}
            <DailyChallengesCard date={localToday} />

            <CelebrationOverlay
                newBadges={celebratingBadges}
                onComplete={handleCelebrationComplete}
            />
        </div>
    )
}
