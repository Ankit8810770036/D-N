import React, { useState, useMemo, useEffect, useRef, useCallback, Suspense, lazy } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import CustomSelect from '../components/CustomSelect';
import {
    Dumbbell, Flame, Clock, Trophy, CheckCircle2,
    Play, Pause, X, Check, Search, ChevronRight, ChevronLeft, Volume2, VolumeX,
    Sparkles, ArrowRight, Activity, BookOpen, BarChart3, Plus,
    RotateCcw, ShieldCheck, HeartPulse, Zap, Trash2, Edit3,
    SlidersHorizontal, Layers, PlusCircle, BookmarkCheck, Mic, MicOff
} from 'lucide-react';
import useDebounce from '../hooks/useDebounce';
import { syncWorkoutChange } from '../utils/realtimeSync';
import {
    ROUTINES,
    EXERCISE_LIBRARY,
    DEFAULT_CUSTOM_ROUTINES
} from '../components/workouts/workoutData';

const WorkoutPlayerModal = lazy(() => import('../components/workouts/WorkoutPlayerModal'));
const CustomRoutineModal = lazy(() => import('../components/workouts/CustomRoutineModal'));
const ExerciseDetailModal = lazy(() => import('../components/workouts/ExerciseDetailModal'));

// ─── Main Workouts Page Component (Polished, Minimal, State of the Art) ──────
export default function Workouts() {
    const { user } = useAuth();
    const queryClient = useQueryClient();

    const [activeTab, setActiveTab] = useState('routines'); // 'routines' | 'library' | 'custom' | 'activity'
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('all');
    const debouncedSearch = useDebounce(searchTerm, 250);

    const [activeWorkout, setActiveWorkout] = useState(null);
    const [selectedExercise, setSelectedExercise] = useState(null);

    const customWorkoutsKey = user?.id ? `user_custom_workouts_${user.id}` : 'user_custom_workouts_guest';
    const workoutHistoryKey = user?.id ? `user_workout_history_${user.id}` : 'user_workout_history_guest';

    // Custom routines state loaded from user-isolated localStorage
    const [customRoutines, setCustomRoutines] = useState(() => {
        try {
            const saved = localStorage.getItem(customWorkoutsKey);
            return saved ? JSON.parse(saved) : DEFAULT_CUSTOM_ROUTINES;
        } catch {
            return DEFAULT_CUSTOM_ROUTINES;
        }
    });

    // Workout session history loaded from user-isolated localStorage
    const [workoutHistory, setWorkoutHistory] = useState(() => {
        try {
            const saved = localStorage.getItem(workoutHistoryKey);
            return saved ? JSON.parse(saved) : [];
        } catch {
            return [];
        }
    });

    // Reload user-isolated workout data whenever active user changes
    useEffect(() => {
        try {
            const savedCustom = localStorage.getItem(customWorkoutsKey);
            setCustomRoutines(savedCustom ? JSON.parse(savedCustom) : DEFAULT_CUSTOM_ROUTINES);
        } catch {
            setCustomRoutines(DEFAULT_CUSTOM_ROUTINES);
        }
        try {
            const savedHist = localStorage.getItem(workoutHistoryKey);
            setWorkoutHistory(savedHist ? JSON.parse(savedHist) : []);
        } catch {
            setWorkoutHistory([]);
        }
    }, [customWorkoutsKey, workoutHistoryKey]);

    // Custom routine modal state
    const [isBuilderOpen, setIsBuilderOpen] = useState(false);
    const [editingRoutine, setEditingRoutine] = useState(null);
    const LOGS_PER_PAGE = 5;
    const [logsPage, setLogsPage] = useState(1);
    const totalLogPages = Math.max(1, Math.ceil(workoutHistory.length / LOGS_PER_PAGE));

    useEffect(() => {
        if (logsPage > totalLogPages) {
            setLogsPage(totalLogPages);
        }
    }, [logsPage, totalLogPages]);

    const paginatedWorkoutHistory = useMemo(() => {
        const start = (logsPage - 1) * LOGS_PER_PAGE;
        return workoutHistory.slice(start, start + LOGS_PER_PAGE);
    }, [workoutHistory, logsPage]);

    // Lock body and html scroll whenever ANY modal or form is active
    const isAnyModalOpen = Boolean(activeWorkout || isBuilderOpen || selectedExercise);
    useBodyScrollLock(isAnyModalOpen);

    // Persist custom routines to user-isolated localStorage
    const saveCustomRoutines = (newList) => {
        setCustomRoutines(newList);
        try {
            localStorage.setItem(customWorkoutsKey, JSON.stringify(newList));
        } catch (e) {
            console.error('Failed to persist custom workouts to localStorage', e);
        }
    };

    const handleSaveRoutine = (routineData) => {
        if (editingRoutine) {
            const updated = customRoutines.map(r => r.id === routineData.id ? routineData : r);
            saveCustomRoutines(updated);
            toast.success('Custom workout updated! ✨');
        } else {
            if (customRoutines.length >= 15) {
                toast.error('Maximum 15 custom routines allowed. Delete an older routine first.');
                return;
            }
            saveCustomRoutines([routineData, ...customRoutines]);
            toast.success('Custom workout created! 🎉');
        }
        setIsBuilderOpen(false);
        setEditingRoutine(null);
    };

    const handleDeleteRoutine = (routineId) => {
        if (window.confirm('Are you sure you want to delete this custom workout?')) {
            const updated = customRoutines.filter(r => r.id !== routineId);
            saveCustomRoutines(updated);
            toast.success('Workout deleted');
        }
    };

    // Local today string
    const todayStr = useMemo(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0], []);
    const userGoal = user?.profile?.goal || 'maintain';

    // Fetch Today's Progress from backend
    const { data: summary } = useQuery({
        queryKey: ['summary', user?.id],
        enabled: !!user?.id,
        queryFn: () => api.get(`/report/summary?date=${todayStr}`).then(res => res.data).catch(() => null),
        staleTime: 30 * 1000,
    });

    const isTodayWorkoutDone = Boolean(
        (summary?.stats?.workout_days > 0 && summary?.stats?.latest_log_date === todayStr) ||
        workoutHistory.some(w => w.date === todayStr)
    );

    // Weekly Consistency Strip (Monday -> Sunday of current local week)
    const weeklyStats = useMemo(() => {
        const now = new Date();
        const dayOfWeek = (now.getDay() + 6) % 7; // Mon=0 .. Sun=6
        const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek);
        const dayLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

        const days = dayLabels.map((label, idx) => {
            const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
            const iso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().split('T')[0];
            const isToday = iso === todayStr;
            const isFuture = iso > todayStr;
            const completed = workoutHistory.some(w => w.date === iso) || (isToday && isTodayWorkoutDone);
            return { label, iso, isToday, isFuture, completed };
        });

        const weekDateSet = new Set(days.map(d => d.iso));
        const weekLogs = workoutHistory.filter(w => w.date && weekDateSet.has(w.date));
        const daysCompleted = days.filter(d => d.completed).length;

        return {
            days,
            daysCompleted,
            workoutsCount: Math.max(weekLogs.length, daysCompleted),
            totalKcal: weekLogs.reduce((acc, w) => acc + (Number(w.calories) || 0), 0),
            totalMinutes: weekLogs.reduce((acc, w) => acc + (parseInt(w.duration, 10) || 0), 0),
        };
    }, [workoutHistory, todayStr, isTodayWorkoutDone]);

    // Helper to record workout session in history
    const recordWorkoutSession = (routine) => {
        if (!routine) return;
        try {
            const existing = JSON.parse(localStorage.getItem(workoutHistoryKey) || '[]');
            const newEntry = {
                id: `session-${Date.now()}`,
                routineId: routine.id || `routine-${Date.now()}`,
                title: routine.title || 'Personalized Workout',
                category: routine.category || 'General Fitness',
                calories: routine.calories || 200,
                duration: routine.duration || '20 mins',
                exercisesCount: routine.exercises?.length || 1,
                completedAt: new Date().toISOString(),
                date: todayStr,
                time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                coinsEarned: 15
            };
            const updated = [newEntry, ...existing.slice(0, 49)];
            localStorage.setItem(workoutHistoryKey, JSON.stringify(updated));
            setWorkoutHistory(updated);
        } catch (e) {
            console.error('Failed to save workout history', e);
        }
    };

    // Helper to check if a specific routine was done today
    const isRoutineDoneToday = (routineIdOrTitle) => {
        if (!routineIdOrTitle) return false;
        return workoutHistory.some(w => w.date === todayStr && (w.routineId === routineIdOrTitle || w.title === routineIdOrTitle));
    };

    const handleDeleteHistoryItem = (sessionId) => {
        const updated = workoutHistory.filter(item => item.id !== sessionId);
        setWorkoutHistory(updated);
        try {
            localStorage.setItem(workoutHistoryKey, JSON.stringify(updated));
            toast.success('Workout log removed');
        } catch (_) { }
    };

    const handleClearHistory = () => {
        if (window.confirm('Clear all recorded workout history logs?')) {
            setWorkoutHistory([]);
            try {
                localStorage.removeItem(workoutHistoryKey);
                toast.success('Workout logs cleared');
            } catch (_) { }
        }
    };

    // Log workout mutation
    const logWorkoutMutation = useMutation({
        mutationFn: async (routine) => {
            const res = await api.post('/log-progress', {
                date: todayStr,
                workout_done: true,
                notes: `Completed: ${routine.title} (~${routine.calories || 200} kcal burned)`
            });
            return { data: res.data, routine };
        },
        onSuccess: ({ routine }) => {
            recordWorkoutSession(routine);
            toast.success('🎉 Workout logged! +15 HealthCoins awarded! 🪙', { duration: 3000 });
            syncWorkoutChange(queryClient);
        },
        onError: (err, routine) => {
            recordWorkoutSession(routine);
            toast.error(err.response?.data?.message || 'Logged workout locally.');
        }
    });

    // Workout Category Dropdown Options as requested
    const WORKOUT_CATEGORIES = [
        { value: 'all', label: 'All Categories', description: 'Show all workout routines & exercises' },
        { value: 'fat_loss', label: 'Fat Loss', description: 'High metabolic burn & cardio circuits' },
        { value: 'muscle_strength', label: 'Muscle Strength', description: 'Compound resistance & muscle split' },
        { value: 'core_abs', label: 'Core & Abs', description: 'Midsection, oblique & core conditioning' },
        { value: 'yoga_mobility', label: 'Yoga & Mobility', description: 'Mindful flow & joint mobility' },
        { value: 'joint_care', label: 'Joint Care', description: 'Low-impact knee & joint protection' },
    ];

    const isCategoryMatch = (itemCategory, filterId) => {
        if (!filterId || filterId === 'all') return true;
        if (!itemCategory) return false;
        const cat = String(itemCategory).toLowerCase();

        switch (filterId) {
            case 'fat_loss':
            case 'fat loss':
                return cat.includes('fat') || cat.includes('loss') || cat.includes('cardio') || cat.includes('hiit');
            case 'muscle_strength':
            case 'strength':
                return cat.includes('strength') || cat.includes('muscle') || cat.includes('chest') || cat.includes('legs') || cat.includes('back');
            case 'core_abs':
            case 'core':
                return cat.includes('core') || cat.includes('abs') || cat.includes('waist');
            case 'yoga_mobility':
            case 'yoga':
                return cat.includes('yoga') || cat.includes('mobility') || cat.includes('flow') || cat.includes('stretch');
            case 'joint_care':
            case 'recovery':
                return cat.includes('joint') || cat.includes('recovery') || cat.includes('rehab') || cat.includes('gentle') || cat.includes('care');
            default:
                return cat === String(filterId).toLowerCase();
        }
    };

    // Filter routines based on search & category
    const filteredRoutines = useMemo(() => {
        return ROUTINES.filter((routine) => {
            const matchesSearch = !debouncedSearch ||
                routine.title.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
                routine.description.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
                routine.exercises.some(e => e.name.toLowerCase().includes(debouncedSearch.toLowerCase()));
            const matchesCategory = isCategoryMatch(routine.category, selectedCategory);
            return matchesSearch && matchesCategory;
        });
    }, [debouncedSearch, selectedCategory]);

    // Filter custom routines
    const filteredCustomRoutines = useMemo(() => {
        return customRoutines.filter((routine) => {
            const matchesSearch = !debouncedSearch ||
                routine.title.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
                routine.description.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
                routine.exercises.some(e => e.name.toLowerCase().includes(debouncedSearch.toLowerCase()));
            const matchesCategory = isCategoryMatch(routine.category, selectedCategory);
            return matchesSearch && matchesCategory;
        });
    }, [customRoutines, debouncedSearch, selectedCategory]);

    // Filter exercise library
    const filteredExercises = useMemo(() => {
        return EXERCISE_LIBRARY.filter((ex) => {
            const matchesSearch = !debouncedSearch ||
                ex.name.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
                ex.muscle.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
                ex.category.toLowerCase().includes(debouncedSearch.toLowerCase());
            const matchesCategory = isCategoryMatch(ex.category, selectedCategory);
            return matchesSearch && matchesCategory;
        });
    }, [debouncedSearch, selectedCategory]);

    // Recommended routine based on profile goal
    const recommendedRoutine = useMemo(() => {
        return ROUTINES.find(r => r.goalMatch === userGoal) || ROUTINES[0];
    }, [userGoal]);

    return (
        <div className="space-y-5 sm:space-y-6 pb-20 animate-fade-in w-full min-w-0 font-outfit">

            {/* Active Workout Player Modal with isolated key for safe switching */}
            {activeWorkout && (
                <Suspense fallback={null}>
                    <WorkoutPlayerModal
                        key={activeWorkout.id || activeWorkout.title || 'active-workout-player'}
                        routine={activeWorkout}
                        onClose={() => setActiveWorkout(null)}
                        onComplete={(r) => logWorkoutMutation.mutate(r)}
                        isLogging={logWorkoutMutation.isPending}
                        onViewLogs={() => setActiveTab('activity')}
                    />
                </Suspense>
            )}

            {/* Custom Routine Builder Modal */}
            {isBuilderOpen && (
                <Suspense fallback={null}>
                    <CustomRoutineModal
                        isOpen={isBuilderOpen}
                        onClose={() => {
                            setIsBuilderOpen(false);
                            setEditingRoutine(null);
                        }}
                        onSave={handleSaveRoutine}
                        editRoutine={editingRoutine}
                    />
                </Suspense>
            )}

            {/* Exercise Detail Modal */}
            {selectedExercise && (
                <Suspense fallback={null}>
                    <ExerciseDetailModal
                        exercise={selectedExercise}
                        onClose={() => setSelectedExercise(null)}
                        onStartQuickWorkout={(ex) => {
                            const singleRoutine = {
                                id: `quick-${Date.now()}`,
                                title: ex.name,
                                category: ex.category || 'Fitness',
                                level: 'Single Movement',
                                duration: '1–2 mins',
                                calories: 25,
                                coverImage: ex.image,
                                badge: 'Quick Exercise',
                                icon: '⚡',
                                description: `Focused exercise session: ${ex.instructions || ex.name}`,
                                isQuick: true,
                                exercises: [
                                    {
                                        name: ex.name,
                                        sets: '1 set',
                                        target: ex.category === 'Yoga' ? '45 secs' : (ex.category === 'Core' ? '30 secs' : '15 reps'),
                                        muscle: ex.muscle,
                                        image: ex.image,
                                        tip: ex.tip
                                    }
                                ]
                            };
                            setSelectedExercise(null);
                            setActiveWorkout(singleRoutine);
                        }}
                    />
                </Suspense>
            )}

            {/* Top Page Header */}
            <div className="space-y-4">
                <div className="page-header mb-0 flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-[#DDF5E8] dark:bg-[#11382B] border border-[#047857]/25 dark:border-[#34D399]/30 flex items-center justify-center text-[#047857] dark:text-[#34D399] shrink-0">
                        <Dumbbell className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="page-title">Personalized workouts</h1>
                        <p className="page-subtitle">
                            Guided routines, exercise library, and custom workouts
                        </p>
                    </div>
                </div>

                {/* Weekly Consistency Strip */}
                <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] py-5 px-5 sm:px-6 min-h-[78px] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
                        <div className="flex items-center justify-between sm:justify-start gap-2.5 shrink-0">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#647D71] dark:text-[#678578] leading-none">
                                This week
                            </span>
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold leading-none bg-[#EEF5F1] dark:bg-[#14271F] text-[#0B1F17] dark:text-[#ECF7F1] border border-[#DCE8E1] dark:border-[#1B332A] tabular-nums">
                                {weeklyStats.daysCompleted} / 7 days
                            </span>
                        </div>

                        <div className="flex items-center justify-between sm:justify-start gap-1.5 sm:gap-2" role="list" aria-label="Weekly workout check-ins">
                            {weeklyStats.days.map((day) => (
                                <div
                                    key={day.iso}
                                    role="listitem"
                                    title={`${day.iso}${day.completed ? ' — Completed' : day.isToday ? ' — Today' : ''}`}
                                    className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold leading-none transition-all shrink-0 ${day.completed
                                        ? 'bg-[#047857] dark:bg-[#34D399] text-white dark:text-[#04130D]'
                                        : day.isToday
                                            ? 'ring-2 ring-[#047857] dark:ring-[#34D399] bg-[#DDF5E8] dark:bg-[#11382B] text-[#047857] dark:text-[#34D399]'
                                            : day.isFuture
                                                ? 'bg-[#EEF5F1] dark:bg-[#14271F]/60 text-[#647D71]/70 dark:text-[#678578] border border-[#DCE8E1] dark:border-[#1B332A]'
                                                : 'bg-[#EEF5F1] dark:bg-[#14271F] text-[#647D71] dark:text-[#678578] border border-[#DCE8E1] dark:border-[#1B332A]'
                                        }`}
                                >
                                    {day.completed ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : day.label}
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#DCE8E1] dark:border-[#1B332A] lg:pt-0 lg:border-t-0 lg:flex lg:items-center lg:gap-6">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-[#DDF5E8] dark:bg-[#11382B] text-[#047857] dark:text-[#34D399] flex items-center justify-center shrink-0">
                                <Dumbbell className="w-4 h-4" />
                            </div>
                            <div className="flex flex-col justify-center min-w-0">
                                <span className="text-sm font-bold text-[#0B1F17] dark:text-[#ECF7F1] leading-tight tabular-nums">{weeklyStats.workoutsCount}</span>
                                <span className="text-[11px] font-medium text-[#647D71] dark:text-[#678578] leading-tight truncate">Workouts</span>
                            </div>
                        </div>

                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-[#FEF3C7] dark:bg-[#32280E] text-[#B45309] dark:text-[#FBBF24] flex items-center justify-center shrink-0">
                                <Flame className="w-4 h-4" />
                            </div>
                            <div className="flex flex-col justify-center min-w-0">
                                <span className="text-sm font-bold text-[#0B1F17] dark:text-[#ECF7F1] leading-tight tabular-nums">{weeklyStats.totalKcal}</span>
                                <span className="text-[11px] font-medium text-[#647D71] dark:text-[#678578] leading-tight truncate">kcal burned</span>
                            </div>
                        </div>

                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-[#10263b] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                                <Clock className="w-4 h-4" />
                            </div>
                            <div className="flex flex-col justify-center min-w-0">
                                <span className="text-sm font-bold text-[#0B1F17] dark:text-[#ECF7F1] leading-tight tabular-nums">{weeklyStats.totalMinutes}m</span>
                                <span className="text-[11px] font-medium text-[#647D71] dark:text-[#678578] leading-tight truncate">Active mins</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Responsive Tab Bar for all 4 Tabs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 bg-[#EEF5F1] dark:bg-[#0E1B16] rounded-2xl border border-[#DCE8E1] dark:border-[#1B332A] w-full">
                    {[
                        { key: 'routines', label: 'Routines' },
                        { key: 'library', label: 'Exercises' },
                        { key: 'custom', label: 'Custom builder' },
                        { key: 'activity', label: `My logs${workoutHistory.length > 0 ? ` (${workoutHistory.length})` : ''}` },
                    ].map(tab => {
                        const isActive = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setActiveTab(tab.key)}
                                className={`min-h-[48px] px-4 py-3 rounded-xl text-xs sm:text-sm transition-all flex items-center justify-center truncate ${
                                    isActive
                                        ? 'bg-[#047857] text-white dark:bg-[#34D399] dark:text-[#04130D] font-bold shadow-sm'
                                        : 'text-[#4B6358] dark:text-[#93AFA2] hover:text-[#0B1F17] dark:hover:text-[#ECF7F1] font-medium'
                                }`}
                            >
                                <span className="truncate">{tab.label}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* TAB 1: GUIDED ROUTINES */}
            {activeTab === 'routines' && (
                <div className="space-y-5 sm:space-y-6">
                    {/* Search */}
                    <div className="flex justify-end">
                        <div className="relative w-full sm:w-72">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#647D71] dark:text-[#678578] w-3.5 h-3.5" />
                            <input
                                type="text"
                                placeholder="Search routines"
                                className="input-field pl-9 py-2 text-xs w-full"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                    </div>

                    {/* Today's Recommended Routine Spotlight */}
                    {recommendedRoutine && !debouncedSearch && (
                        <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] overflow-hidden grid grid-cols-1 md:grid-cols-12">
                            <div className="md:col-span-8 p-5 sm:p-7 space-y-4">
                                <div className="flex flex-wrap items-center gap-2">
                                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DDF5E8] dark:bg-[#11382B] border border-[#047857]/25 dark:border-[#34D399]/30 text-[#047857] dark:text-[#34D399] text-xs font-semibold">
                                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                                        <span>Recommended for your goal: <span className="capitalize">{userGoal}</span></span>
                                    </div>
                                    {isRoutineDoneToday(recommendedRoutine.id) && (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#047857] dark:bg-[#34D399] text-white dark:text-[#04130D] text-[11px] font-bold">
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            <span>Done Today</span>
                                        </span>
                                    )}
                                </div>

                                <h2 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-[#0B1F17] dark:text-[#ECF7F1]">
                                    {recommendedRoutine.title}
                                </h2>
                                <p className="text-xs sm:text-sm text-[#4B6358] dark:text-[#93AFA2] leading-relaxed max-w-xl">
                                    {recommendedRoutine.description}
                                </p>

                                <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs font-semibold pt-1">
                                    <span className="flex items-center gap-1.5 text-[#B45309] dark:text-[#FBBF24]">
                                        <Flame className="w-3.5 h-3.5" /> ~{recommendedRoutine.calories} kcal
                                    </span>
                                    <span className="flex items-center gap-1.5 text-[#2563EB] dark:text-[#60A5FA]">
                                        <Clock className="w-3.5 h-3.5" /> {recommendedRoutine.duration}
                                    </span>
                                    <span className="flex items-center gap-1.5 text-[#047857] dark:text-[#34D399]">
                                        <Activity className="w-3.5 h-3.5" /> {recommendedRoutine.exercises.length} moves
                                    </span>
                                    <span className="px-2.5 py-0.5 rounded-full bg-[#EEF5F1] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] text-[#0B1F17] dark:text-[#ECF7F1] text-[11px]">
                                        {recommendedRoutine.level}
                                    </span>
                                </div>

                                <div className="pt-2">
                                    <button
                                        type="button"
                                        onClick={() => setActiveWorkout(recommendedRoutine)}
                                        className="btn-primary w-full sm:w-auto px-5"
                                    >
                                        <Play className="w-4 h-4" />
                                        <span>{isRoutineDoneToday(recommendedRoutine.id) ? 'Replay workout' : 'Start workout'}</span>
                                        <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] dark:bg-[#32280E] dark:text-[#FBBF24] text-[11px] font-bold">
                                            +15 coins
                                        </span>
                                    </button>
                                </div>
                            </div>

                            {/* Hero Cover Image Panel */}
                            <div className="hidden md:block md:col-span-4 relative overflow-hidden border-l border-[#DCE8E1] dark:border-[#1B332A]">
                                <img
                                    src={recommendedRoutine.coverImage}
                                    alt={recommendedRoutine.title}
                                    className="w-full h-full object-cover object-center"
                                />
                                <div className="absolute inset-0 bg-gradient-to-r from-white/80 via-white/20 to-transparent dark:from-[#0E1B16] dark:via-[#0E1B16]/45 dark:to-transparent pointer-events-none" />
                            </div>
                        </div>
                    )}

                    {/* Workout Routines Grid */}
                    <div>
                        <div className="flex items-center justify-between mb-3 sm:mb-4">
                            <h3 className="text-base font-bold text-[#0B1F17] dark:text-[#ECF7F1]">
                                All available sessions
                            </h3>
                            <span className="text-xs text-[#647D71] dark:text-[#678578] font-medium">
                                {filteredRoutines.length} routine{filteredRoutines.length !== 1 ? 's' : ''}
                            </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                            {filteredRoutines.map((routine) => {
                                const isDone = isRoutineDoneToday(routine.id);
                                const badgeTone = routine.category === 'fat-loss'
                                    ? {
                                        grad: 'from-[#FEF3C7]/80 via-[#EEF5F1]/40 to-transparent dark:from-[#32280E]/70 dark:via-[#0E1B16]/50 dark:to-transparent',
                                        pill: 'bg-[#FEF3C7] text-[#B45309] dark:bg-[#FBBF24] dark:text-[#04130D]',
                                    }
                                    : routine.category === 'muscle'
                                        ? {
                                            grad: 'from-blue-100/70 via-[#EEF5F1]/40 to-transparent dark:from-[#10263b]/80 dark:via-[#0E1B16]/50 dark:to-transparent',
                                            pill: 'bg-blue-100 text-[#2563EB] dark:bg-[#60A5FA] dark:text-[#04130D]',
                                        }
                                        : {
                                            grad: 'from-[#DDF5E8]/80 via-[#EEF5F1]/40 to-transparent dark:from-[#11382B]/70 dark:via-[#0E1B16]/50 dark:to-transparent',
                                            pill: 'bg-[#DDF5E8] text-[#047857] dark:bg-[#34D399] dark:text-[#04130D]',
                                        };

                                return (
                                    <div
                                        key={routine.id}
                                        className={`rounded-2xl bg-white dark:bg-[#0E1B16] border overflow-hidden flex flex-col justify-between transition-all ${
                                            isDone
                                                ? 'border-[#047857]/60 dark:border-[#34D399]/60'
                                                : 'border-[#DCE8E1] dark:border-[#1B332A] hover:border-[#047857]/40 dark:hover:border-[#34D399]/40'
                                        }`}
                                    >
                                        {/* Cover Image Header */}
                                        <div className="relative h-44 sm:h-48 overflow-hidden w-full">
                                            <img
                                                src={routine.coverImage}
                                                alt={routine.title}
                                                loading="lazy"
                                                className="w-full h-full object-cover object-center select-none"
                                            />
                                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent pointer-events-none" />

                                            <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10">
                                                {isDone && (
                                                    <span className="bg-[#047857] dark:bg-[#34D399] text-white dark:text-[#04130D] font-bold px-2.5 py-0.5 rounded-full text-[10px] inline-flex items-center gap-1 shadow-sm">
                                                        <Check className="w-3 h-3 stroke-[3]" /> Done today
                                                    </span>
                                                )}
                                                <span className="bg-black/65 backdrop-blur-sm text-white px-2.5 py-0.5 rounded-full text-[11px] font-semibold border border-white/15">
                                                    {routine.level}
                                                </span>
                                            </div>

                                            <div className="absolute bottom-3 left-4 z-10">
                                                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-sm ${badgeTone.pill}`}>
                                                    {routine.badge}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="p-4 pt-3 space-y-3.5 flex-1 flex flex-col justify-between">
                                            <div className="space-y-2">
                                                <h4 className="text-base font-bold text-[#0B1F17] dark:text-[#ECF7F1] leading-snug">
                                                    {routine.title}
                                                </h4>
                                                <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#4B6358] dark:text-[#93AFA2]">
                                                    <span className="flex items-center gap-1 text-[#B45309] dark:text-[#FBBF24]">
                                                        <Flame className="w-3.5 h-3.5" /> ~{routine.calories} kcal
                                                    </span>
                                                    <span className="flex items-center gap-1 text-[#2563EB] dark:text-[#60A5FA]">
                                                        <Clock className="w-3.5 h-3.5" /> {routine.duration}
                                                    </span>
                                                    <span className="flex items-center gap-1 text-[#047857] dark:text-[#34D399]">
                                                        <Activity className="w-3.5 h-3.5" /> {routine.exercises.length} moves
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="space-y-2 bg-[#EEF5F1] dark:bg-[#14271F] p-3 rounded-xl border border-[#DCE8E1] dark:border-[#1B332A]">
                                                {routine.exercises.slice(0, 3).map((ex, idx) => (
                                                    <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                                                        <span className="truncate font-medium text-[#0B1F17] dark:text-[#ECF7F1]">{ex.name}</span>
                                                        <span className="text-[11px] text-[#647D71] dark:text-[#678578] tabular-nums shrink-0">{ex.target}</span>
                                                    </div>
                                                ))}
                                                {routine.exercises.length > 3 && (
                                                    <p className="text-[11px] font-semibold text-[#047857] dark:text-[#34D399] pt-0.5">
                                                        +{routine.exercises.length - 3} more moves
                                                    </p>
                                                )}
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => setActiveWorkout(routine)}
                                                className="w-full min-h-[42px] text-xs py-2.5 rounded-xl flex items-center justify-center gap-2 font-semibold transition-colors bg-[#DDF5E8]/70 hover:bg-[#DDF5E8] border border-[#047857]/30 text-[#047857] dark:bg-[#11382B]/80 dark:hover:bg-[#11382B] dark:border-[#34D399]/35 dark:text-[#34D399]"
                                            >
                                                <Play className="w-3.5 h-3.5" />
                                                <span>{isDone ? 'Replay workout (Done)' : 'Start workout'}</span>
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 2: EXERCISE LIBRARY with Edge-to-Edge Filled Images */}
            {activeTab === 'library' && (
                <div className="space-y-5">
                    {/* Search */}
                    <div className="flex justify-end">
                        <div className="relative w-full sm:w-72">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/30 w-3.5 h-3.5" />
                            <input
                                type="text"
                                placeholder="Search exercises..."
                                className="input-field pl-9 py-2 text-xs w-full"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 sm:gap-4">
                        {filteredExercises.map((ex, idx) => (
                            <div
                                key={idx}
                                onClick={() => setSelectedExercise(ex)}
                                className="card card-hover p-0 overflow-hidden rounded-2xl cursor-pointer group border border-slate-200/50 dark:border-white/10 dark:bg-[#0E1B16]/90"
                            >
                                <div className="h-32 sm:h-44 w-full relative overflow-hidden">
                                    <img
                                        src={ex.image}
                                        alt={ex.name}
                                        loading="lazy"
                                        className="w-full h-full object-cover object-center select-none"
                                    />
                                    <span className="absolute top-2 left-2 text-[9px] font-bold bg-black/70 text-white px-2 py-0.5 rounded-lg backdrop-blur-xs border border-white/10">
                                        {ex.category}
                                    </span>
                                </div>
                                <div className="p-2.5 sm:p-3 space-y-0.5">
                                    <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-emerald-600 transition-colors">
                                        {ex.name}
                                    </h4>
                                    <p className="text-[10px] text-slate-400 truncate">
                                        {ex.muscle}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* TAB 3: CUSTOMIZE ACTIVITY & WORKOUT BUILDER */}
            {activeTab === 'custom' && (
                <div className="space-y-5 sm:space-y-6">
                    {/* Header Banner & CTA */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 sm:p-6 rounded-2xl sm:rounded-3xl bg-gradient-to-r from-emerald-950/80 via-slate-900 to-slate-900 border border-emerald-500/30 text-white shadow-xl">
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] sm:text-xs font-bold">
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Personalized Daily Workouts</span>
                            </div>
                            <h3 className="text-lg sm:text-xl font-bold tracking-tight">
                                Customize Activity & Exercise Routines
                            </h3>
                            <p className="text-xs text-slate-300 max-w-lg leading-relaxed">
                                Build your own workout sessions matching your schedule, available equipment, and target muscles. Run them anytime with guided timers!
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setEditingRoutine(null);
                                setIsBuilderOpen(true);
                            }}
                            className="btn-primary py-2.5 sm:py-3 px-4 sm:px-5 text-xs font-bold whitespace-nowrap flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 shrink-0 w-full sm:w-auto"
                        >
                            <PlusCircle className="w-4 h-4" />
                            <span>Create Custom Routine</span>
                        </button>
                    </div>

                    {/* Custom Routines Grid */}
                    <div>
                        <div className="flex items-center justify-between mb-3 sm:mb-4">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                                My Custom Workouts ({filteredCustomRoutines.length})
                            </h4>
                            <span className="text-xs text-slate-400">
                                Stored on your device
                            </span>
                        </div>

                        {filteredCustomRoutines.length === 0 ? (
                            <div className="card p-8 sm:p-10 rounded-2xl sm:rounded-3xl border border-dashed border-slate-300 dark:border-white/10 text-center space-y-3 dark:bg-[#0E1B16]/40">
                                <SlidersHorizontal className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400 mx-auto" />
                                <div className="space-y-1">
                                    <h4 className="text-sm font-bold text-slate-800 dark:text-white">
                                        No custom workouts yet
                                    </h4>
                                    <p className="text-xs text-slate-400 max-w-sm mx-auto">
                                        Click below to craft your very first personalized exercise sequence with custom timers and form cues.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditingRoutine(null);
                                        setIsBuilderOpen(true);
                                    }}
                                    className="btn-primary py-2.5 px-5 text-xs font-bold inline-flex items-center gap-2"
                                >
                                    <Plus className="w-4 h-4" />
                                    <span>Build Routine</span>
                                </button>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                                {filteredCustomRoutines.map((routine) => {
                                    const isDone = isRoutineDoneToday(routine.id);
                                    return (
                                        <div
                                            key={routine.id}
                                            className={`card card-hover p-0 overflow-hidden rounded-2xl sm:rounded-3xl flex flex-col justify-between group border ${isDone ? 'border-teal-500/60 dark:border-teal-500/40 ring-1 ring-teal-500/30' : 'border-slate-200/50 dark:border-white/10'} dark:bg-[#0E1B16]/90`}
                                        >
                                            <div className="relative h-44 sm:h-56 overflow-hidden w-full">
                                                <img
                                                    src={routine.coverImage}
                                                    alt={routine.title}
                                                    loading="lazy"
                                                    className="w-full h-full object-cover object-center select-none"
                                                />
                                                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent pointer-events-none" />

                                                <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                                                    {isDone && (
                                                        <span className="bg-teal-500 text-slate-950 font-black px-2 py-0.5 rounded-full text-[10px] shadow-sm flex items-center gap-1">
                                                            <Check className="w-3 h-3 stroke-[3]" /> Done Today
                                                        </span>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setEditingRoutine(routine);
                                                            setIsBuilderOpen(true);
                                                        }}
                                                        className="p-1.5 rounded-lg bg-black/60 text-white hover:bg-emerald-600 transition-colors"
                                                        title="Edit Routine"
                                                    >
                                                        <Edit3 className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteRoutine(routine.id)}
                                                        className="p-1.5 rounded-lg bg-black/60 text-rose-300 hover:bg-rose-600 hover:text-white transition-colors"
                                                        title="Delete Routine"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>

                                                <div className="absolute bottom-2.5 left-3.5 right-3.5">
                                                    <span className="text-[9px] sm:text-[10px] font-bold bg-teal-600 text-white px-2 py-0.5 rounded-lg uppercase tracking-wider">
                                                        {routine.badge || 'Custom'}
                                                    </span>
                                                    <h4 className="text-sm font-bold text-white mt-1 line-clamp-1">
                                                        {routine.title}
                                                    </h4>
                                                </div>
                                            </div>

                                            <div className="p-3.5 sm:p-4 space-y-3 flex-1 flex flex-col justify-between">
                                                <div className="flex items-center justify-between text-[11px] sm:text-xs font-bold text-slate-400 dark:text-white/40">
                                                    <span className="flex items-center gap-1 text-orange-500">
                                                        <Flame className="w-3.5 h-3.5" /> ~{routine.calories} kcal
                                                    </span>
                                                    <span className="flex items-center gap-1 text-emerald-600 dark:text-green-400">
                                                        <Clock className="w-3.5 h-3.5" /> {routine.duration}
                                                    </span>
                                                    <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                                                        <Activity className="w-3.5 h-3.5" /> {routine.exercises?.length || 0} moves
                                                    </span>
                                                </div>

                                                <div className="space-y-1 bg-slate-50 dark:bg-black/40 p-2.5 rounded-xl sm:rounded-2xl border border-slate-100 dark:border-white/10">
                                                    {routine.exercises?.slice(0, 3).map((ex, idx) => (
                                                        <div key={idx} className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                                                            <span className="truncate font-medium">· {ex.name}</span>
                                                            <span className="text-[10px] sm:text-[11px] font-bold text-slate-400">{ex.target}</span>
                                                        </div>
                                                    ))}
                                                    {(routine.exercises?.length || 0) > 3 && (
                                                        <p className="text-[10px] text-slate-400 italic pt-0.5">
                                                            + {routine.exercises.length - 3} more movements
                                                        </p>
                                                    )}
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={() => setActiveWorkout(routine)}
                                                    className={`w-full text-xs py-2.5 rounded-xl flex items-center justify-center gap-2 font-bold transition-all ${isDone ? 'bg-teal-500/15 hover:bg-teal-500/25 text-teal-600 dark:text-teal-400 border border-teal-500/30' : 'btn-primary'}`}
                                                >
                                                    <Play className="w-3.5 h-3.5 fill-current" />
                                                    <span>{isDone ? 'Re-start Routine (Done ✓)' : 'Start Routine (+15 🪙)'}</span>
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* TAB 4: ACTIVITY & HEALTHCOINS */}
            {activeTab === 'activity' && (
                <div className="space-y-5 sm:space-y-6">
                    {/* Metric Cards Row */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4 w-full">
                        <div className="metric-card w-full p-3.5 sm:p-5">
                            <div className="metric-val text-amber-500 font-bold text-base sm:text-xl">
                                {isTodayWorkoutDone ? 'Done ✅' : 'Pending'}
                            </div>
                            <div className="metric-lbl text-[10px] sm:text-xs">Today's Session</div>
                            <span className="text-[10px] sm:text-xs text-slate-400 font-medium">{isTodayWorkoutDone ? '+15 🪙 claimed' : '+15 🪙 available'}</span>
                        </div>
                        <div className="metric-card w-full p-3.5 sm:p-5">
                            <div className="metric-val text-emerald-600 dark:text-green-400 text-base sm:text-xl">
                                {summary?.stats?.workout_days || 0}
                            </div>
                            <div className="metric-lbl text-[10px] sm:text-xs">Total Workouts</div>
                            <span className="text-[10px] sm:text-xs text-slate-400 font-medium">completed days</span>
                        </div>
                        <div className="metric-card w-full p-3.5 sm:p-5">
                            <div className="metric-val text-base sm:text-xl">
                                +{((summary?.stats?.workout_days || 0) * 15)} 🪙
                            </div>
                            <div className="metric-lbl text-[10px] sm:text-xs">Workout Coins</div>
                            <span className="text-[10px] sm:text-xs text-slate-400 font-medium">earned</span>
                        </div>
                        <div className="metric-card w-full p-3.5 sm:p-5">
                            <div className="metric-val text-emerald-600 dark:text-green-400 uppercase text-base sm:text-xl">
                                {userGoal}
                            </div>
                            <div className="metric-lbl text-[10px] sm:text-xs">Target Goal</div>
                            <span className="text-[10px] sm:text-xs text-slate-400 font-medium">tailored plan</span>
                        </div>
                    </div>

                    {/* COMPLETED WORKOUT LOGS FEED */}
                    <div className="card p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200/50 dark:border-white/10 dark:bg-[#0E1B16]/90 space-y-4">
                        <div className="flex items-center justify-between">
                            <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                    <Trophy className="w-4 h-4 text-amber-500" />
                                    <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                                        Completed Workout Logs ({workoutHistory.length})
                                    </h4>
                                </div>
                                <p className="text-[11px] sm:text-xs text-slate-400">
                                    Detailed history of all completed training sessions and logged calories
                                </p>
                            </div>

                            {workoutHistory.length > 0 && (
                                <button
                                    type="button"
                                    onClick={handleClearHistory}
                                    className="text-[11px] font-bold text-slate-400 hover:text-rose-500 transition-colors px-2 py-1 rounded-lg hover:bg-rose-500/10"
                                >
                                    Clear All Logs
                                </button>
                            )}
                        </div>

                        {workoutHistory.length === 0 ? (
                            <div className="p-8 sm:p-10 rounded-2xl border border-dashed border-slate-200 dark:border-white/10 text-center space-y-2 bg-slate-50/50 dark:bg-black/20">
                                <Activity className="w-10 h-10 text-slate-400 mx-auto opacity-60" />
                                <h5 className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                                    No completed workouts recorded yet
                                </h5>
                                <p className="text-[11px] sm:text-xs text-slate-400 max-w-sm mx-auto">
                                    Complete any guided routine from the "Routines" tab or build your own in "Custom Builder". Finished sessions and calories will show up right here!
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('routines')}
                                    className="btn-primary py-2 px-4 text-xs font-bold inline-flex items-center gap-1.5 mt-2"
                                >
                                    <Play className="w-3.5 h-3.5 fill-current" />
                                    <span>Browse Routines</span>
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <div className="space-y-2.5">
                                    {paginatedWorkoutHistory.map((item) => (
                                        <div
                                            key={item.id}
                                            className="p-3.5 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-black/40 border border-slate-200/60 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all hover:border-emerald-500/40"
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center font-bold text-lg shrink-0">
                                                    {item.icon || '💪'}
                                                </div>
                                                <div className="space-y-0.5">
                                                    <div className="flex items-center gap-2">
                                                        <h5 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                                                            {item.title}
                                                        </h5>
                                                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                                            {item.category}
                                                        </span>
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-3 text-[10px] sm:text-[11px] text-slate-400">
                                                        <span>📅 {item.date} at {item.time}</span>
                                                        <span>⏱️ {item.duration}</span>
                                                        <span>🎯 {item.exercisesCount} movement{item.exercisesCount !== 1 ? 's' : ''}</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/50 dark:border-white/5">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs font-black text-orange-500 bg-orange-500/10 px-2 py-1 rounded-lg">
                                                        🔥 {item.calories} kcal
                                                    </span>
                                                    <span className="text-xs font-bold text-amber-500 bg-amber-500/10 px-2 py-1 rounded-lg">
                                                        🪙 +15 Coins
                                                    </span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteHistoryItem(item.id)}
                                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                                                    title="Delete this log entry"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {totalLogPages > 1 && (
                                    <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-2 border-t border-slate-200/60 dark:border-white/10">
                                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                            Showing {(logsPage - 1) * LOGS_PER_PAGE + 1}–{Math.min(logsPage * LOGS_PER_PAGE, workoutHistory.length)} of {workoutHistory.length} logs
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setLogsPage((p) => Math.max(1, p - 1))}
                                                disabled={logsPage === 1}
                                                aria-label="Previous workout logs page"
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-white/10 bg-white dark:bg-black/30 text-slate-700 dark:text-slate-200 hover:border-emerald-500/40 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                                            >
                                                <ChevronLeft className="w-3.5 h-3.5" />
                                                <span>Prev</span>
                                            </button>
                                            <span className="px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                                                {logsPage} / {totalLogPages}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setLogsPage((p) => Math.min(totalLogPages, p + 1))}
                                                disabled={logsPage === totalLogPages}
                                                aria-label="Next workout logs page"
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-white/10 bg-white dark:bg-black/30 text-slate-700 dark:text-slate-200 hover:border-emerald-500/40 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                                            >
                                                <span>Next</span>
                                                <ChevronRight className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* How rewards work card */}
                    <div className="card p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200/50 dark:border-white/10 dark:bg-[#0E1B16]/90 space-y-3">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center font-bold text-base sm:text-lg shrink-0">
                                🪙
                            </div>
                            <div>
                                <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                                    How Daily Workout Rewards Work
                                </h4>
                                <p className="text-[11px] sm:text-xs text-slate-400">
                                    Consistency is rewarded with HealthCoins you can redeem for premium AI features
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 pt-1 sm:pt-2 text-xs text-slate-600 dark:text-slate-300">
                            <div className="p-3 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-black/40 border border-slate-100 dark:border-white/10 space-y-1">
                                <span className="font-bold text-slate-900 dark:text-white block">1. Pick or Build a Routine</span>
                                <p className="text-slate-400 text-[10px] sm:text-[11px]">Select any guided session or custom workout.</p>
                            </div>
                            <div className="p-3 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-black/40 border border-slate-100 dark:border-white/10 space-y-1">
                                <span className="font-bold text-slate-900 dark:text-white block">2. Follow the Timer</span>
                                <p className="text-slate-400 text-[10px] sm:text-[11px]">Execute exercises with 15s rest breaks in between.</p>
                            </div>
                            <div className="p-3 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-black/40 border border-slate-100 dark:border-white/10 space-y-1">
                                <span className="font-bold text-slate-900 dark:text-white block">3. Earn +15 Coins</span>
                                <p className="text-slate-400 text-[10px] sm:text-[11px]">Automatic logging & coin reward on completion.</p>
                            </div>
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
}
