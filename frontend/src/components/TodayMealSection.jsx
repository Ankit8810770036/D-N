import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../services/api'
import toast from 'react-hot-toast'
import { syncMealPlanChange } from '../utils/realtimeSync'
import { getMealWindowState } from '../utils/mealWindows'
import { Clock, UtensilsCrossed, ChevronRight, ArrowRight, Zap, Flame, Sparkles, Check, CheckCircle2, Sunrise, Sun, Coffee, Moon } from 'lucide-react'

const MEAL_SCHEDULE = {
    breakfast: {
        label: 'Breakfast',
        Icon: Sunrise,
        timeWindow: '5:00 AM – 11:30 AM',
        tagline: 'Morning energizing nutrition',
    },
    lunch: {
        label: 'Lunch',
        Icon: Sun,
        timeWindow: '11:30 AM – 4:30 PM',
        tagline: 'Midday balanced nutrition',
    },
    snack: {
        label: 'Evening Snack',
        Icon: Coffee,
        timeWindow: '4:30 PM – 7:30 PM',
        tagline: 'Afternoon healthy refreshment',
    },
    dinner: {
        label: 'Dinner',
        Icon: Moon,
        timeWindow: '7:30 PM – 11:59 PM',
        tagline: 'Nutritious dinner to end your day',
    },
}

function getActiveMealKey() {
    const now = new Date()
    const decimalHour = now.getHours() + now.getMinutes() / 60

    if (decimalHour >= 5.0 && decimalHour < 11.5) return 'breakfast'
    if (decimalHour >= 11.5 && decimalHour < 16.5) return 'lunch'
    if (decimalHour >= 16.5 && decimalHour < 19.5) return 'snack'
    // 7:30 PM to 4:59 AM is Dinner / Late evening
    return 'dinner'
}

export default function TodayMealSection({ plan, localToday, profile }) {
    const queryClient = useQueryClient()
    const [currentTime, setCurrentTime] = useState(new Date())
    const [selectedSlot, setSelectedSlot] = useState(null)

    // Update live clock every 30 seconds
    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 30000)
        return () => clearInterval(timer)
    }, [])

    const liveActiveKey = useMemo(() => getActiveMealKey(), [currentTime])
    const currentViewKey = selectedSlot || liveActiveKey
    const activeMeal = MEAL_SCHEDULE[currentViewKey] || MEAL_SCHEDULE.breakfast
    const windowState = useMemo(
        () => getMealWindowState(currentViewKey, localToday, currentTime),
        [currentViewKey, localToday, currentTime]
    )
    const isSlotLocked = !windowState.allowed
    const items = plan?.meals?.[currentViewKey] ?? []

    // Calculate calories & eaten stats for the current active meal
    const totalCalories = useMemo(() => {
        return items.reduce((sum, item) => {
            return sum + Number(item.calories || item.food?.calories || item.recipe?.calories || 0)
        }, 0)
    }, [items])

    const { eatenCount, eatenCalories } = useMemo(() => {
        return items.reduce((acc, item) => {
            if (item.is_consumed) {
                acc.eatenCount += 1
                acc.eatenCalories += Number(item.calories || item.food?.calories || item.recipe?.calories || 0)
            }
            return acc
        }, { eatenCount: 0, eatenCalories: 0 })
    }, [items])

    // Toggle consumption with instant optimistic UI update (0ms lag)
    const toggleMutation = useMutation({
        mutationFn: async (itemId) => {
            const res = await api.put(`/meal-item/${itemId}/consume`)
            return res.data
        },
        onMutate: async (itemId) => {
            await queryClient.cancelQueries({ queryKey: ['mealPlan'] })
            await queryClient.cancelQueries({ queryKey: ['profile'] })

            const previousPlans = queryClient.getQueriesData({ queryKey: ['mealPlan'] })
            const previousProfiles = queryClient.getQueriesData({ queryKey: ['profile'] })

            let calorieDelta = 0
            let deltaCaptured = false

            queryClient.setQueriesData({ queryKey: ['mealPlan'] }, (old) => {
                if (!old || !old.meals) return old
                const newMeals = {}
                for (const slot in old.meals) {
                    newMeals[slot] = old.meals[slot].map((item) => {
                        if (String(item.id) === String(itemId)) {
                            const nextConsumed = !item.is_consumed
                            if (!deltaCaptured) {
                                const cal = Number(item.calories || item.food?.calories || item.recipe?.calories || 0)
                                calorieDelta = nextConsumed ? cal : -cal
                                deltaCaptured = true
                            }
                            return { ...item, is_consumed: nextConsumed }
                        }
                        return item
                    })
                }
                return { ...old, meals: newMeals }
            })

            if (calorieDelta !== 0) {
                queryClient.setQueriesData({ queryKey: ['profile'] }, (old) => {
                    if (!old || !old.metrics) return old
                    const current = Number(old.metrics.calories_consumed || 0)
                    return {
                        ...old,
                        metrics: {
                            ...old.metrics,
                            calories_consumed: Math.max(0, Math.round(current + calorieDelta)),
                        },
                    }
                })
            }

            return { previousPlans, previousProfiles }
        },
        onSuccess: (data) => {
            toast.success(data.message || 'Meal updated! ✅', { id: 'meal-toggle-toast', duration: 1500 })
        },
        onError: (err, itemId, context) => {
            if (context?.previousPlans) {
                context.previousPlans.forEach(([key, data]) => {
                    queryClient.setQueryData(key, data)
                })
            }
            if (context?.previousProfiles) {
                context.previousProfiles.forEach(([key, data]) => {
                    queryClient.setQueryData(key, data)
                })
            }
            toast.error(err.response?.data?.message || 'Failed to update meal status.', { id: 'meal-toggle-toast' })
        },
        onSettled: () => {
            syncMealPlanChange(queryClient)
        },
    })

    // 1-Click meal plan generation if missing
    const generateMutation = useMutation({
        mutationFn: async () => {
            const res = await api.post('/generate-plan', { date: localToday })
            return res.data
        },
        onSuccess: () => {
            toast.success("Today's AI meal plan generated successfully! 🥗")
            syncMealPlanChange(queryClient)
        },
        onError: (err) => {
            toast.error(err.response?.data?.message || 'Failed to generate meal plan. Please check your health profile.')
        }
    })

    // If no plan exists for today
    if (!plan) {
        return (
            <div className="w-full h-full flex-1 min-w-0 flex flex-col justify-between rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[#DDF5E8] dark:bg-[#11382B] text-[#047857] dark:text-[#34D399] flex items-center justify-center text-sm font-bold">
                            <UtensilsCrossed className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] text-base">Current Meal Slot</h2>
                            <p className="text-[11px] text-[#647D71] dark:text-[#678578] font-medium">Based on your local time</p>
                        </div>
                    </div>
                    <span className="text-xs px-3 py-1 rounded-lg bg-[#EEF5F1] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] text-[#4B6358] dark:text-[#93AFA2] font-semibold flex items-center gap-1.5 tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-[#047857] dark:text-[#34D399]" />
                        {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                </div>

                <div className="flex-1 py-6 flex flex-col items-center justify-center text-center space-y-3">
                    <div className="w-14 h-14 rounded-xl bg-[#DDF5E8] dark:bg-[#11382B] border border-[#047857]/25 dark:border-[#34D399]/30 flex items-center justify-center text-[#047857] dark:text-[#34D399]">
                        <activeMeal.Icon className="w-6 h-6" />
                    </div>
                    <div className="space-y-1 max-w-sm">
                        <p className="text-xs font-bold text-[#047857] dark:text-[#34D399] uppercase tracking-wider">
                            {activeMeal.label} ({activeMeal.timeWindow})
                        </p>
                        <h3 className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] text-base">
                            No Meal Plan Generated for Today
                        </h3>
                        <p className="text-xs text-[#647D71] dark:text-[#678578] leading-relaxed">
                            Generate your personalized meals for today based on your health metrics.
                        </p>
                    </div>

                    <div className="pt-2 flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                        <button
                            onClick={() => generateMutation.mutate()}
                            disabled={generateMutation.isPending}
                            className="btn-primary w-full sm:w-auto"
                        >
                            {generateMutation.isPending ? (
                                <>
                                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                                    <span>Generating Plan...</span>
                                </>
                            ) : (
                                <>
                                    <Zap className="w-4 h-4 fill-current" />
                                    <span>Generate Today&apos;s Plan</span>
                                </>
                            )}
                        </button>
                        <Link
                            to="/planner"
                            className="btn-secondary w-full sm:w-auto"
                        >
                            <span>Open Planner</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="w-full h-full flex-1 min-w-0 flex flex-col justify-between rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] p-5 sm:p-6 space-y-4">
            {/* Top Bar: Current meal + Active now + Clock */}
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                    <h2 className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] text-base leading-none whitespace-nowrap">
                        Current meal
                    </h2>
                    {currentViewKey === liveActiveKey && (
                        <span className="inline-flex items-center gap-1.5 text-[11px] bg-[#DDF5E8] text-[#047857] dark:bg-[#11382B] dark:text-[#34D399] border border-[#047857]/25 dark:border-[#34D399]/30 font-semibold px-2.5 py-0.5 rounded-full leading-tight shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#047857] dark:bg-[#34D399]" />
                            Active now
                        </span>
                    )}
                </div>

                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium bg-[#EEF5F1] dark:bg-[#14271F] text-[#4B6358] dark:text-[#93AFA2] border border-[#DCE8E1] dark:border-[#1B332A] shrink-0 tabular-nums leading-none">
                    <Clock className="w-3.5 h-3.5 text-[#647D71] dark:text-[#678578]" />
                    {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
            </div>

            {/* Meal Slot Switcher Tabs */}
            <div className="grid grid-cols-4 gap-1 p-1 bg-[#EEF5F1] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] rounded-xl">
                {Object.entries(MEAL_SCHEDULE).map(([key, config]) => {
                    const isSelected = key === currentViewKey
                    return (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setSelectedSlot(key)}
                            className={`min-h-[40px] py-2 px-1 sm:px-2 rounded-lg text-[11px] sm:text-xs transition-all duration-150 flex items-center justify-center truncate ${isSelected
                                ? 'bg-[#047857] text-white dark:bg-[#34D399] dark:text-[#04130D] font-bold shadow-sm'
                                : 'text-[#4B6358] dark:text-[#93AFA2] hover:text-[#0B1F17] dark:hover:text-[#ECF7F1] font-medium'
                                }`}
                        >
                            <span className="truncate">{config.label.split(' ')[0]}</span>
                        </button>
                    )
                })}
            </div>

            {/* Meal Header */}
            <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] text-base truncate">
                        {activeMeal.label}
                    </h3>
                    <p className="text-xs text-[#647D71] dark:text-[#678578] truncate mt-0.5">
                        {activeMeal.timeWindow} · {activeMeal.tagline}
                    </p>
                </div>

                <span className="px-3 py-1 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#B45309]/25 dark:bg-[#32280E] dark:border-[#FBBF24]/30 dark:text-[#FBBF24] inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 tabular-nums">
                    <Flame className="w-3.5 h-3.5" />
                    <span>{Math.round(totalCalories)} kcal</span>
                </span>
            </div>

            {/* Items List */}
            {items.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#647D71] dark:text-[#678578] italic rounded-xl bg-[#EEF5F1] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A]">
                    No food items planned for {activeMeal.label.toLowerCase()} yet.
                </div>
            ) : (
                <div className="space-y-2.5">
                    {items.map((item, idx) => {
                        const name = item.recipe ? item.recipe.name : item.food?.name
                        const calories = Math.round(Number(item.calories || item.food?.calories || item.recipe?.calories || 0))
                        const serving = item.serving_size_g ? `${item.serving_size_g}g` : (item.quantity ? `${item.quantity} ${item.unit || 'serving'}` : '')
                        const isConsumed = !!item.is_consumed

                        return (
                            <div
                                key={item.id || idx}
                                onClick={() => {
                                    if (!item.id) return
                                    if (isSlotLocked) {
                                        toast(windowState.reason, { icon: '🔒', id: 'meal-window-lock' })
                                        return
                                    }
                                    toggleMutation.mutate(item.id)
                                }}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                    if ((e.key === 'Enter' || e.key === ' ') && item.id) {
                                        e.preventDefault()
                                        if (isSlotLocked) {
                                            toast(windowState.reason, { icon: '🔒', id: 'meal-window-lock' })
                                            return
                                        }
                                        toggleMutation.mutate(item.id)
                                    }
                                }}
                                className={`min-h-[48px] flex items-center justify-between gap-2.5 sm:gap-3 px-3 sm:px-4 py-3 rounded-xl border transition-colors duration-150 ${isSlotLocked ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'} ${isConsumed
                                    ? 'bg-[#DDF5E8]/60 border-[#047857]/30 dark:bg-[#11382B]/70 dark:border-[#34D399]/35'
                                    : 'bg-[#EEF5F1] border-[#DCE8E1] dark:bg-[#14271F] dark:border-[#1B332A] hover:border-[#047857]/40 dark:hover:border-[#34D399]/40'
                                    }`}
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <span
                                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-all ${isConsumed
                                            ? 'bg-[#047857] text-white dark:bg-[#34D399] dark:text-[#04130D]'
                                            : 'border border-[#647D71]/50 dark:border-[#678578]/60 bg-transparent'
                                            }`}
                                    >
                                        {isConsumed && <Check className="w-3 h-3 stroke-[3]" />}
                                    </span>
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium text-[#0B1F17] dark:text-[#ECF7F1] truncate">
                                            {name}
                                        </p>
                                        {serving && (
                                            <p className="text-[11px] text-[#647D71] dark:text-[#678578] mt-0.5">
                                                Portion: {serving}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <span
                                    className={`text-xs shrink-0 px-3 py-1 rounded-full tabular-nums ${isConsumed
                                        ? 'bg-[#047857] text-white dark:bg-[#34D399] dark:text-[#04130D] font-bold'
                                        : 'bg-white text-[#4B6358] border border-[#DCE8E1] dark:bg-[#0E1B16] dark:text-[#93AFA2] dark:border-[#1B332A] font-semibold'
                                        }`}
                                >
                                    {calories} kcal
                                </span>
                            </div>
                        )
                    })}
                </div>
            )}

            {/* Footer Action */}
            <div className="pt-1 flex items-center justify-between gap-2 text-xs">
                <span className="text-[#647D71] dark:text-[#678578] font-medium tabular-nums">
                    {eatenCount} of {items.length} eaten · {Math.round(eatenCalories)} / {Math.round(totalCalories)} kcal
                </span>
                <Link
                    to="/planner"
                    className="font-semibold text-[#047857] dark:text-[#34D399] hover:underline inline-flex items-center gap-1 shrink-0 group"
                >
                    <span>View full 7-day plan</span>
                    <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </Link>
            </div>
        </div>
    )
}
