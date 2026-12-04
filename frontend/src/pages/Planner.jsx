import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../services/api'
import toast from 'react-hot-toast'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import BarcodeScanner from '../components/BarcodeScanner'
import { Scan, Lock, Sparkles, Calendar, Zap, RefreshCw, ChevronLeft, ChevronRight, CheckCircle2, AlertCircle, Check, Sunrise, Sun, Coffee, Moon, Apple } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'

const mealIcons = { breakfast: Sunrise, lunch: Sun, snack: Coffee, dinner: Moon }
const mealLabels = { breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner' }

export default function Planner() {
    const queryClient = useQueryClient()
    const navigate = useNavigate()
    const { user, isAdmin } = useAuth()
    const isPremium = user?.plan_type === 'premium' || isAdmin
    const [loading, setLoading] = useState(false)
    const [aiWeeklyLoading, setAiWeeklyLoading] = useState(false)
    const [showAiWeeklyModal, setShowAiWeeklyModal] = useState(false)
    const [date, setDate] = useState(new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0])
    const [isScannerOpen, setIsScannerOpen] = useState(false)
    const [showCustomFoodModal, setShowCustomFoodModal] = useState(false)

    useBodyScrollLock(showAiWeeklyModal || showCustomFoodModal)
    const [customFoodForm, setCustomFoodForm] = useState({
        name: '', calories: '', protein: '', carbs: '', fat: '',
        is_veg: true, is_vegan: false, is_jain: false
    })

    const todayStr = useMemo(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0], [])

    // Limits: Past 30 days and Future 30 days (1 month)
    const minDate = useMemo(() => {
        const d = new Date()
        d.setDate(d.getDate() - 30)
        return d.toISOString().split('T')[0]
    }, [])

    const maxDate = useMemo(() => {
        const d = new Date()
        d.setDate(d.getDate() + 30)
        return d.toISOString().split('T')[0]
    }, [])

    const isPastDate = date < todayStr

    const { data: profileData } = useQuery({
        queryKey: ['profile'],
        queryFn: () => api.get('/profile').then(res => res.data?.data || res.data).catch(() => null),
    })

    const { data: plan, isPending: fetching, refetch: fetchPlan } = useQuery({
        queryKey: ['mealPlan', date],
        queryFn: () => api.get(`/meal-plan?date=${date}`).then(res => res.data).catch(() => null),
    })

    // Compute 7-day strip around currently selected date (bounded to [minDate, maxDate])
    const weekDays = useMemo(() => {
        const list = []
        const base = new Date(date)
        for (let i = -2; i <= 4; i++) {
            const d = new Date(base)
            d.setDate(base.getDate() + i)
            const dateStr = d.toISOString().split('T')[0]
            const dayName = d.toLocaleDateString('en-US', { weekday: 'short' })
            const dayNum = d.getDate()
            const isToday = dateStr === todayStr
            const isPast = dateStr < todayStr
            const isOutOfRange = dateStr < minDate || dateStr > maxDate
            list.push({ dateStr, dayName, dayNum, isToday, isPast, isOutOfRange })
        }
        return list
    }, [date, todayStr, minDate, maxDate])

    async function generatePlan(focusNutrients = null) {
        if (isPastDate) {
            toast.error('Meal plans cannot be generated for past dates. Please select today or a future date.')
            return
        }
        setLoading(true)
        try {
            const payload = { date }
            if (Array.isArray(focusNutrients) && focusNutrients.length > 0) {
                payload.focus_nutrients = focusNutrients
            }
            const res = await api.post('/generate-plan', payload)
            queryClient.invalidateQueries({ queryKey: ['mealPlan'] })
            queryClient.invalidateQueries({ queryKey: ['groceryList'] })
            queryClient.invalidateQueries({ queryKey: ['grocery-list'] })
            const focused = res.data?.focused_on
            toast.success(
                focused?.length > 0
                    ? `Meal plan generated & boosted for ${focused.join(', ').toUpperCase()}!`
                    : `Meal plan generated for ${date}! 🍽️`
            )
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to generate plan.')
        } finally {
            setLoading(false)
        }
    }

    async function generateAiWeeklyPlan() {
        const targetStartDate = date < todayStr ? todayStr : date
        setAiWeeklyLoading(true)
        try {
            const res = await api.post('/generate-ai-weekly-plan', { start_date: targetStartDate })
            if (date < todayStr) {
                setDate(todayStr)
            }
            queryClient.invalidateQueries({ queryKey: ['mealPlan'] })
            queryClient.invalidateQueries({ queryKey: ['groceryList'] })
            queryClient.invalidateQueries({ queryKey: ['grocery-list'] })
            toast.success(res.data?.message || '7-Day AI Weekly Meal Plan generated successfully! 🥗', { duration: 4500 })
            setShowAiWeeklyModal(false)
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to generate AI Weekly Plan.')
        } finally {
            setAiWeeklyLoading(false)
        }
    }

    async function swapItem(itemId) {
        try {
            toast.loading('Swapping ingredient...', { id: 'swap' });
            await api.put(`/meal-item/${itemId}/swap`);
            queryClient.invalidateQueries({ queryKey: ['mealPlan'] });
            queryClient.invalidateQueries({ queryKey: ['groceryList'] });
            queryClient.invalidateQueries({ queryKey: ['grocery-list'] });
            toast.success('Swapped perfectly! 🔄', { id: 'swap' });
        } catch (err) {
            toast.error(err.response?.data?.message || 'Swap failed.', { id: 'swap' });
        }
    }

    async function toggleConsumed(itemId) {
        if (isPastDate) {
            toast('Past meal records are locked and read-only.', {
                icon: '🔒',
                id: 'past-lock',
            });
            return;
        }

        await queryClient.cancelQueries({ queryKey: ['mealPlan', date] });
        const previousPlan = queryClient.getQueryData(['mealPlan', date]);

        let willBeConsumed = true;
        let itemName = 'Meal';

        if (previousPlan && previousPlan.meals) {
            queryClient.setQueryData(['mealPlan', date], old => {
                if (!old || !old.meals) return old;
                const newMeals = {};
                for (const type in old.meals) {
                    newMeals[type] = old.meals[type].map(item => {
                        if (String(item.id) === String(itemId)) {
                            willBeConsumed = !item.is_consumed;
                            itemName = item.recipe?.name || item.food?.name || item.name || 'Meal';
                            return { ...item, is_consumed: !item.is_consumed };
                        }
                        return item;
                    });
                }
                return { ...old, meals: newMeals };
            });
        }

        // Instant responsive toast without network round-trip delay
        const toastId = `meal-${itemId}`;
        toast.success(willBeConsumed ? `Marked ${itemName} as consumed ✅` : `Unmarked ${itemName}`, {
            id: toastId,
            duration: 2000,
        });

        try {
            await api.put(`/meal-item/${itemId}/consume`);
            queryClient.invalidateQueries({ queryKey: ['mealPlan'] });
            queryClient.invalidateQueries({ queryKey: ['summary'] });
            queryClient.invalidateQueries({ queryKey: ['profile'] });
        } catch (err) {
            if (previousPlan) {
                queryClient.setQueryData(['mealPlan', date], previousPlan);
            }
            toast.error(err.response?.data?.message || 'Failed to update.', { id: toastId, duration: 2000 });
        }
    }

    async function handleAddCustomFood(e) {
        e.preventDefault()
        // Guard on the frontend too — saves a round-trip for free users
        if (!isPremium) {
            toast.error('Upgrade to Premium to add custom foods! ⭐', { duration: 2000 })
            setShowCustomFoodModal(false)
            navigate('/subscription')
            return
        }
        setLoading(true)
        try {
            await api.post('/foods', customFoodForm)
            toast.success('Custom food added! 🎉', { duration: 2000 })
            setShowCustomFoodModal(false)
            setCustomFoodForm({ name: '', calories: '', protein: '', carbs: '', fat: '', is_veg: true, is_vegan: false, is_jain: false })
            queryClient.invalidateQueries({ queryKey: ['foods'] })
        } catch (err) {
            if (err.response?.status === 403 && err.response?.data?.premium_required) {
                toast.error('This feature requires a Premium subscription. Upgrade now! ⭐', { duration: 2000 })
                setShowCustomFoodModal(false)
                navigate('/subscription')
            } else {
                toast.error(err.response?.data?.message || 'Failed to add custom food.', { duration: 2000 })
            }
        } finally {
            setLoading(false)
        }
    }

    const handleScannerDetected = (productData, wasLogged = false) => {
        if (wasLogged) {
            // Already logged and compensated via the scanner confirmation card
            queryClient.invalidateQueries({ queryKey: ['mealPlan'] })
            queryClient.invalidateQueries({ queryKey: ['progress'] })
            queryClient.invalidateQueries({ queryKey: ['summary'] })
            return
        }

        setCustomFoodForm({
            name: productData.name || '',
            calories: productData.calories !== undefined ? String(Math.round(productData.calories)) : '',
            protein: productData.protein !== undefined ? String(Math.round(productData.protein)) : '',
            carbs: productData.carbs !== undefined ? String(Math.round(productData.carbs)) : '',
            fat: productData.fat !== undefined ? String(Math.round(productData.fat)) : '',
            is_veg: productData.is_veg !== undefined ? productData.is_veg : true,
            is_vegan: productData.is_vegan || false,
            is_jain: false
        })
        setShowCustomFoodModal(true)
    }

    return (
        <div className="space-y-6 w-full pb-10 animate-fade-in">
            {/* Header */}
            <div className="page-header flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="page-title">Diet Planner</h1>
                    <p className="page-subtitle">Daily meal plan and nutrition breakdown</p>
                </div>
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 w-full md:w-auto">
                    <button
                        onClick={() => setShowAiWeeklyModal(true)}
                        className="col-span-2 sm:col-span-1 btn-primary whitespace-nowrap"
                    >
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span>AI Weekly Plan</span>
                    </button>
                    <button
                        onClick={() => setShowCustomFoodModal(true)}
                        className="btn-secondary whitespace-nowrap"
                    >
                        <Apple className="w-4 h-4 text-orange-500 shrink-0" />
                        <span>Custom Food</span>
                        {!isPremium && <Lock className="w-3 h-3 text-amber-500 shrink-0" title="Premium feature" />}
                    </button>
                    <button
                        onClick={() => setIsScannerOpen(true)}
                        className="btn-secondary whitespace-nowrap"
                    >
                        <Scan className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>Barcode Scan</span>
                    </button>
                </div>
            </div>

            {/* Unified Date Navigator & Quick Actions */}
            <div className="card p-4 sm:p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="text-sm sm:text-base font-bold text-slate-800 dark:text-white">
                            {new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', weekday: 'long' })}
                        </span>
                        {isPastDate && (
                            <span className="text-[10px] bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 px-2 py-0.5 rounded-full font-semibold inline-flex items-center gap-1">
                                <Lock className="w-2.5 h-2.5" /> Read-Only
                            </span>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center gap-1 bg-slate-100/80 dark:bg-white/5 p-1 rounded-xl border border-slate-200/70 dark:border-white/10">
                            <button
                                onClick={() => {
                                    if (date <= minDate) return
                                    const prev = new Date(date)
                                    prev.setDate(prev.getDate() - 1)
                                    setDate(prev.toISOString().split('T')[0])
                                }}
                                disabled={date <= minDate}
                                className={`p-1.5 rounded-lg transition-colors ${date <= minDate
                                    ? 'text-slate-300 dark:text-white/20 cursor-not-allowed'
                                    : 'text-slate-600 hover:bg-white dark:text-white/70 dark:hover:bg-white/10 dark:hover:text-white'
                                    }`}
                                title={date <= minDate ? 'Limited to past 30 days' : 'Previous Day'}
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                                onClick={() => setDate(new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0])}
                                className="px-2.5 py-1 text-xs font-bold rounded-lg bg-white dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 shadow-2xs transition-all"
                            >
                                Today
                            </button>
                            <button
                                onClick={() => {
                                    if (date >= maxDate) return
                                    const next = new Date(date)
                                    next.setDate(next.getDate() + 1)
                                    setDate(next.toISOString().split('T')[0])
                                }}
                                disabled={date >= maxDate}
                                className={`p-1.5 rounded-lg transition-colors ${date >= maxDate
                                    ? 'text-slate-300 dark:text-white/20 cursor-not-allowed'
                                    : 'text-slate-600 hover:bg-white dark:text-white/70 dark:hover:bg-white/10 dark:hover:text-white'
                                    }`}
                                title={date >= maxDate ? 'Limited to 30 days in advance' : 'Next Day'}
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>

                        <input
                            type="date"
                            min={minDate}
                            max={maxDate}
                            value={date}
                            onChange={e => setDate(e.target.value)}
                            aria-label="Jump to Date"
                            className="input-field py-1.5 px-3 text-xs sm:text-sm w-auto"
                        />

                        <button
                            onClick={() => generatePlan()}
                            disabled={loading || aiWeeklyLoading || isPastDate}
                            className={`btn-secondary whitespace-nowrap inline-flex items-center gap-1.5 py-2 px-3.5 text-xs sm:text-sm ${isPastDate ? 'opacity-60 cursor-not-allowed' : ''}`}
                            title={isPastDate ? 'Cannot generate meal plans for past dates' : 'Generate single day meal plan'}
                        >
                            {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-600" /> : isPastDate ? <Lock className="w-3.5 h-3.5 text-slate-400" /> : <RefreshCw className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                            <span>{loading ? 'Generating...' : isPastDate ? 'Read Only' : 'Re-generate'}</span>
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                    {weekDays.map((d) => {
                        const isSelected = d.dateStr === date
                        return (
                            <button
                                key={d.dateStr}
                                onClick={() => !d.isOutOfRange && setDate(d.dateStr)}
                                disabled={d.isOutOfRange}
                                className={`py-2 px-1 rounded-xl text-center transition-all duration-150 flex flex-col items-center justify-center border ${d.isOutOfRange
                                    ? 'opacity-30 cursor-not-allowed bg-slate-100 dark:bg-white/5 border-transparent text-slate-400'
                                    : isSelected
                                        ? 'option-active font-bold'
                                        : 'bg-slate-50/80 hover:bg-slate-100 text-slate-700 border-slate-200/60 dark:bg-white/[0.04] dark:hover:bg-white/10 dark:text-white/80 dark:border-white/10'
                                    }`}
                            >
                                <span className={`text-[10px] uppercase tracking-wider font-semibold ${isSelected ? 'text-emerald-100 dark:text-emerald-200/90' : 'text-slate-400 dark:text-white/40'}`}>
                                    {d.dayName}
                                </span>
                                <span className="text-sm sm:text-base font-bold leading-tight mt-0.5 tabular-nums">
                                    {d.dayNum}
                                </span>
                                {d.isToday && (
                                    <span className={`w-1.5 h-1.5 rounded-full mt-1 ${isSelected ? 'bg-white dark:bg-emerald-400' : 'bg-emerald-500'}`} />
                                )}
                            </button>
                        )
                    })}
                </div>
            </div>

            {/* Unified Daily Targets & Micronutrients Card */}
            {(plan?.summary || plan?.micronutrients?.nutrients?.length > 0) && (
                <div className="card p-4 sm:p-5 space-y-3.5">
                    {plan?.summary && (
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-4">
                            {[
                                { val: `${Math.round(plan.summary.calories_target)} kcal`, lbl: 'Daily Target', accent: true },
                                { val: `${Math.round(plan.summary.protein_g)}g`, lbl: 'Protein' },
                                { val: `${Math.round(plan.summary.carbs_g)}g`, lbl: 'Carbs' },
                                { val: `${Math.round(plan.summary.fat_g)}g`, lbl: 'Healthy Fats' },
                                { val: `${plan.summary.water_intake_liters}L`, lbl: 'Hydration' },
                            ].map((m, idx) => (
                                <div
                                    key={m.lbl}
                                    className={`${
                                        idx === 0
                                            ? 'col-span-2 sm:col-span-1 flex items-center justify-between sm:block'
                                            : ''
                                    } rounded-xl bg-[#EEF5F1] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] px-3.5 py-2.5 sm:p-0 sm:bg-transparent sm:dark:bg-transparent sm:border-0 sm:rounded-none sm:border-r sm:last:border-r-0 sm:border-[#DCE8E1] sm:dark:border-[#1B332A] sm:pr-3 sm:last:pr-0`}
                                >
                                    <div className={`text-base sm:text-lg font-extrabold tabular-nums leading-tight ${m.accent ? 'text-[#047857] dark:text-[#34D399]' : 'text-[#0B1F17] dark:text-[#ECF7F1]'}`}>
                                        {m.val}
                                    </div>
                                    <div className="text-[11px] font-medium text-[#647D71] dark:text-[#678578] sm:mt-0.5">
                                        {m.lbl}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {plan?.micronutrients?.nutrients?.length > 0 && (
                        <div className={`${plan?.summary ? 'pt-3 border-t border-[#DCE8E1] dark:border-[#1B332A]' : ''} flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs`}>
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
                                {plan.micronutrients.deficient_nutrients?.length > 0 ? (
                                    <>
                                        <span className="self-start px-2.5 py-1 rounded-md font-semibold bg-[#FEF3C7] text-[#B45309] dark:bg-[#32280E] dark:text-[#FBBF24] border border-[#B45309]/25 dark:border-[#FBBF24]/30 shrink-0">
                                            Low: {plan.micronutrients.nutrients.filter(n => n.status !== 'optimal').map(n => n.label).join(', ')}
                                        </span>
                                        {plan.micronutrients.alerts?.[0]?.message && (
                                            <span className="text-[#4B6358] dark:text-[#93AFA2] leading-relaxed">
                                                {plan.micronutrients.alerts[0].message}
                                            </span>
                                        )}
                                    </>
                                ) : (
                                    <span className="inline-flex items-center gap-1.5 text-[#047857] dark:text-[#34D399] font-semibold">
                                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                        <span>Daily protein, fiber, iron, calcium &amp; B12 balanced</span>
                                    </span>
                                )}
                            </div>

                            {!isPastDate && plan.micronutrients.deficient_nutrients?.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => generatePlan(plan.micronutrients.deficient_nutrients)}
                                    disabled={loading}
                                    className="self-start sm:self-auto text-xs font-semibold text-[#047857] dark:text-[#34D399] hover:underline transition-colors inline-flex items-center gap-1 shrink-0 py-1"
                                >
                                    <span>{loading ? 'Balancing...' : 'Rebalance'}</span>
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* Meals */}
            {fetching ? (
                <div className="grid md:grid-cols-2 gap-4 animate-pulse">
                    {[1, 2, 3, 4].map(i => (
                        <div key={i} className="card">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-white/10"></div>
                                <div className="h-5 bg-gray-200 dark:bg-white/10 rounded w-24"></div>
                                <div className="ml-auto w-16 h-5 rounded-full bg-gray-100 dark:bg-white/10"></div>
                            </div>
                            <div className="space-y-2">
                                <div className="h-[68px] bg-slate-100 dark:bg-white/5 rounded-2xl"></div>
                                <div className="h-[68px] bg-slate-100 dark:bg-white/5 rounded-2xl"></div>
                            </div>
                        </div>
                    ))}
                </div>
            ) : plan?.meals ? (
                <div className="grid md:grid-cols-2 gap-5">
                    {['breakfast', 'lunch', 'snack', 'dinner'].map(type => {
                        const items = plan.meals[type] ?? []
                        const totalCalories = items.reduce((s, i) => s + Number(i.calories), 0)
                        return (
                            <div key={type} className="card flex flex-col justify-between hover:border-emerald-300/60 dark:hover:border-emerald-500/40 transition-all shadow-sm">
                                <div>
                                    <div className="flex items-center justify-between gap-2 mb-3 pb-3 border-b border-slate-100 dark:border-white/10">
                                        <div className="flex items-center gap-2.5">
                                            <span className="p-2 rounded-lg bg-slate-100 dark:bg-white/5 border border-transparent dark:border-white/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                                                {(() => { const MealIcon = mealIcons[type] || Sun; return <MealIcon className="w-5 h-5" /> })()}
                                            </span>
                                            <h3 className="font-bold text-slate-900 dark:text-white leading-tight">{mealLabels[type]}</h3>
                                        </div>
                                        {items.length > 0 && (
                                            <span className="badge badge-green text-xs font-bold shrink-0">
                                                {Math.round(totalCalories)} kcal
                                            </span>
                                        )}
                                    </div>
                                    {items.length > 0 ? (
                                        <div className="space-y-2.5">
                                            {items.map((item, idx) => {
                                                const isConsumed = Boolean(item.is_consumed);
                                                return (
                                                    <div
                                                        key={item.id || idx}
                                                        onClick={() => {
                                                            if (isPastDate) {
                                                                toast('Past meal records are locked and read-only.', { icon: '🔒', id: 'past-lock' });
                                                            } else {
                                                                toggleConsumed(item.id);
                                                            }
                                                        }}
                                                        className={`flex items-center justify-between p-3 rounded-xl group transition-all border select-none ${isPastDate ? 'cursor-default' : 'cursor-pointer hover:shadow-sm'
                                                            } ${isConsumed
                                                                ? 'bg-emerald-50/90 border-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-700/60 shadow-xs'
                                                                : 'bg-slate-50/80 border-slate-200/60 hover:border-emerald-300 dark:bg-white/5 dark:border-white/10 dark:hover:border-white/20'
                                                            }`}
                                                    >
                                                        <div className="flex items-center gap-3 flex-1 min-w-0">
                                                            <button
                                                                type="button"
                                                                disabled={isPastDate}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    if (isPastDate) {
                                                                        toast('Past meal records are locked and read-only.', { icon: '🔒', id: 'past-lock' });
                                                                    } else {
                                                                        toggleConsumed(item.id);
                                                                    }
                                                                }}
                                                                aria-checked={isConsumed}
                                                                role="checkbox"
                                                                className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all shrink-0 border ${isPastDate
                                                                    ? isConsumed
                                                                        ? 'bg-emerald-600/80 border-emerald-600/80 text-white cursor-not-allowed'
                                                                        : 'border-slate-300/60 dark:border-white/10 bg-slate-100 dark:bg-white/5 text-slate-400 cursor-not-allowed'
                                                                    : isConsumed
                                                                        ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs shadow-emerald-700/30'
                                                                        : 'border-slate-300 dark:border-white/20 bg-white dark:bg-white/5 hover:border-emerald-500'
                                                                    }`}
                                                                title={isPastDate ? 'Past date — read-only history' : (isConsumed ? 'Mark as not consumed' : 'Mark as consumed')}
                                                            >
                                                                {isConsumed ? (
                                                                    <Check className="w-4 h-4 stroke-[3] text-white" />
                                                                ) : isPastDate ? (
                                                                    <Lock className="w-3 h-3 text-slate-400 dark:text-white/40" />
                                                                ) : null}
                                                            </button>
                                                            <div className="min-w-0">
                                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                                    <p className={`text-sm font-semibold transition-all ${isConsumed ? 'line-through text-slate-400 dark:text-white/40' : 'text-slate-800 dark:text-white/90'}`}>
                                                                        {item.recipe ? item.recipe.name : item.food?.name}
                                                                    </p>
                                                                    {item.recipe && <span className="text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 px-1.5 py-0.5 rounded-md font-bold uppercase tracking-tighter">Recipe</span>}
                                                                    {isPastDate && (
                                                                        <span className="text-[9px] bg-slate-200/80 text-slate-600 dark:bg-white/10 dark:text-slate-300 px-1.5 py-0.2 rounded font-medium">
                                                                            {isConsumed ? 'Consumed' : 'Skipped'}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <p className="text-xs text-slate-400 dark:text-white/40 mt-0.5 font-medium">
                                                                    {item.recipe ? '1 serving' : `${item.quantity}${item.unit}`} &nbsp;·&nbsp;
                                                                    P:{Math.round(item.protein)}g C:{Math.round(item.carbs)}g F:{Math.round(item.fat)}g
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-2.5 shrink-0">
                                                            {!item.is_consumed && !isPastDate && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        swapItem(item.id);
                                                                    }}
                                                                    className="p-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white hover:bg-slate-100 dark:bg-black/40 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 hover:border-emerald-300 dark:hover:border-emerald-500/40 transition-all shadow-xs flex items-center justify-center shrink-0 active:scale-95"
                                                                    title="Swap with another item in this category"
                                                                    aria-label="Swap food item"
                                                                >
                                                                    <RefreshCw className="w-3.5 h-3.5" />
                                                                </button>
                                                            )}
                                                            <span className={`text-sm font-bold ${item.is_consumed ? 'text-emerald-600' : 'text-emerald-700 dark:text-emerald-400'}`}>{item.calories} kcal</span>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <p className="text-sm text-slate-400 dark:text-white/40 italic py-4 text-center">No items added to this meal slot</p>
                                    )}
                                </div>
                            </div>
                        )
                    })}
                </div>
            ) : (
                <div className="card flex flex-col items-center py-12 gap-3 text-center">
                    <span className="text-5xl">{isPastDate ? '📜' : '🍽️'}</span>
                    <p className="font-bold text-lg text-slate-800 dark:text-slate-200">
                        {isPastDate ? `No historical diet log for ${date}` : `No meal plan for ${date}`}
                    </p>
                    <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md">
                        {isPastDate
                            ? 'Past dates are read-only. Switch to today or a future date to generate a plan.'
                            : 'Generate a single-day plan or a full 7-day AI weekly schedule.'}
                    </p>
                    {isPastDate ? (
                        <button
                            onClick={() => setDate(todayStr)}
                            className="btn-primary mt-2 flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-bold"
                        >
                            <Calendar className="w-4 h-4" />
                            <span>Go to Today</span>
                        </button>
                    ) : (
                        <button
                            onClick={() => generatePlan()}
                            disabled={loading || aiWeeklyLoading}
                            className="btn-primary mt-2"
                        >
                            {loading ? '⏳ Generating...' : '✨ Generate Single Day Plan'}
                        </button>
                    )}
                </div>
            )}

            {/* AI Weekly Generation Modal */}
            {showAiWeeklyModal && (
                <div className="fixed inset-0 min-h-screen z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4 overflow-y-auto animate-fade-in">
                    <div className="bg-white dark:bg-[#071f15] rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col my-auto relative border border-slate-200 dark:border-white/20">
                        <div className="bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 p-6 text-white text-center relative">
                            <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-sm flex items-center justify-center mx-auto mb-3 text-2xl shadow-inner border border-white/20">
                                🥗
                            </div>
                            <h3 className="text-xl font-black">7-Day AI Weekly Meal Planner</h3>
                            <p className="text-emerald-100 text-xs mt-1">Powered by MetriBot Clinical Intelligence</p>
                            <button
                                onClick={() => setShowAiWeeklyModal(false)}
                                className="absolute top-4 right-4 text-white/80 hover:text-white text-xl p-1 font-bold"
                            >
                                &times;
                            </button>
                        </div>

                        <div className="p-6 space-y-4">
                            {/* Profile Metrics Snapshot */}
                            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-sm space-y-2">
                                <div className="flex justify-between items-center text-xs text-slate-500 dark:text-white/50">
                                    <span>YOUR ACTIVE HEALTH METRICS</span>
                                    <span className="font-bold text-emerald-600 dark:text-emerald-400">✓ Calibrated</span>
                                </div>
                                <div className="grid grid-cols-2 gap-2 pt-1">
                                    <div>
                                        <p className="text-xs text-slate-400">Target Calories</p>
                                        <p className="font-bold text-slate-800 dark:text-white">{profileData?.calories_target ?? plan?.summary?.calories_target ?? 2000} kcal/day</p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-400">Dietary Preference</p>
                                        <p className="font-bold text-slate-800 dark:text-white capitalize">{profileData?.food_preference ?? 'Vegetarian'}</p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-400">Primary Goal</p>
                                        <p className="font-bold text-slate-800 dark:text-white capitalize">{profileData?.goal ?? 'Maintain Weight'}</p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-400">Medical Safeguards</p>
                                        <p className="font-bold text-slate-800 dark:text-white">
                                            {profileData?.diseases?.length ? profileData.diseases.join(', ') : 'General Wellness'}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="input-label text-xs">Start Date for 7-Day Plan</label>
                                <input
                                    type="date"
                                    min={todayStr}
                                    max={maxDate}
                                    value={date < todayStr ? todayStr : date}
                                    onChange={e => setDate(e.target.value)}
                                    className="input-field"
                                />
                            </div>

                            <div className="space-y-1.5 text-xs text-slate-500 dark:text-gray-400 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 rounded-xl border border-emerald-100 dark:border-emerald-900/30">
                                <p className="font-semibold text-emerald-800 dark:text-emerald-300">What MetriBot will create:</p>
                                <p>• 7 distinct days with authentic Indian regional meal variety</p>
                                <p>• Strict Indian slot compliance (Poha/Chilla/Idli/Eggs for Breakfast, Makhana/Sprouts for Snacks, Thalis for Lunch &amp; Dinner)</p>
                                <p>• Immediate synchronization with your 7-Day Indian Grocery List</p>
                            </div>

                            <div className="pt-2 flex gap-3">
                                <button
                                    type="button"
                                    onClick={() => setShowAiWeeklyModal(false)}
                                    className="btn-secondary flex-1"
                                    disabled={aiWeeklyLoading}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={generateAiWeeklyPlan}
                                    disabled={aiWeeklyLoading}
                                    className="btn-primary flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold"
                                >
                                    {aiWeeklyLoading ? (
                                        <>
                                            <RefreshCw className="w-4 h-4 animate-spin" />
                                            <span>Building 7 Days...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Sparkles className="w-4 h-4" />
                                            <span>Generate 7-Day Plan</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Custom Food Modal */}
            {showCustomFoodModal && (
                <div className="fixed inset-0 min-h-screen z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
                    <div className="bg-white dark:bg-[#0E1B16] rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col my-auto relative border border-slate-200 dark:border-white/10">
                        <div className="p-5 border-b border-slate-200 dark:border-white/10 flex justify-between items-center bg-slate-50 dark:bg-white/5">
                            <div>
                                <h3 className="text-lg font-bold text-slate-800 dark:text-white/90">🍎 Add Custom Food</h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">Add to your personal database for AI planning.</p>
                            </div>
                            <button onClick={() => setShowCustomFoodModal(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white font-bold p-2 text-xl">&times;</button>
                        </div>
                        <form onSubmit={handleAddCustomFood}>
                            {!isPremium && (
                                <div className="mx-6 mt-4 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 rounded-xl flex items-start gap-2 text-sm">
                                    <span className="text-amber-500 mt-0.5">⭐</span>
                                    <div>
                                        <p className="font-semibold text-amber-800 dark:text-amber-300">Premium Feature</p>
                                        <p className="text-amber-700 dark:text-amber-400/90 text-xs mt-0.5">Adding custom foods requires a Premium plan. <button type="button" onClick={() => { setShowCustomFoodModal(false); navigate('/subscription') }} className="underline font-bold hover:text-amber-900 dark:hover:text-amber-200">Upgrade now →</button></p>
                                    </div>
                                </div>
                            )}
                            <div className="p-6 space-y-4">
                                <div>
                                    <label className="input-label">Food Name</label>
                                    <input type="text" value={customFoodForm.name} onChange={e => setCustomFoodForm({ ...customFoodForm, name: e.target.value })}
                                        className="input-field" placeholder="e.g. Paneer Bhurji / Oats Smoothie (200g)" required />
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="input-label">Calories (kcal)</label>
                                        <input type="number" value={customFoodForm.calories} onChange={e => setCustomFoodForm({ ...customFoodForm, calories: e.target.value })}
                                            className="input-field" placeholder="e.g. 250 kcal" required />
                                    </div>
                                    <div>
                                        <label className="input-label">Protein (g)</label>
                                        <input type="number" value={customFoodForm.protein} onChange={e => setCustomFoodForm({ ...customFoodForm, protein: e.target.value })}
                                            className="input-field" placeholder="e.g. 18g" required />
                                    </div>
                                    <div>
                                        <label className="input-label">Carbs (g)</label>
                                        <input type="number" value={customFoodForm.carbs} onChange={e => setCustomFoodForm({ ...customFoodForm, carbs: e.target.value })}
                                            className="input-field" placeholder="e.g. 30g" required />
                                    </div>
                                    <div>
                                        <label className="input-label">Fat (g)</label>
                                        <input type="number" value={customFoodForm.fat} onChange={e => setCustomFoodForm({ ...customFoodForm, fat: e.target.value })}
                                            className="input-field" placeholder="e.g. 8g" required />
                                    </div>
                                </div>
                                <div className="flex gap-4 pt-2">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input type="checkbox" checked={customFoodForm.is_veg} onChange={e => setCustomFoodForm({ ...customFoodForm, is_veg: e.target.checked })} className="accent-emerald-600" />
                                        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Vegetarian</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input type="checkbox" checked={customFoodForm.is_vegan} onChange={e => setCustomFoodForm({ ...customFoodForm, is_vegan: e.target.checked })} className="accent-emerald-600" />
                                        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Vegan</span>
                                    </label>
                                </div>
                            </div>
                            <div className="p-4 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 flex justify-end gap-3">
                                <button type="button" onClick={() => setShowCustomFoodModal(false)} className="btn-secondary">Cancel</button>
                                <button type="submit" disabled={loading} className="btn-primary">
                                    {loading ? 'Adding...' : 'Add Food 🍎'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <BarcodeScanner
                isOpen={isScannerOpen}
                onClose={() => setIsScannerOpen(false)}
                onDetected={handleScannerDetected}
            />
        </div>
    )
}

