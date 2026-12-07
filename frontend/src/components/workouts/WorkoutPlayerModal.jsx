import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import CustomSelect from '../CustomSelect';
import {
    Dumbbell, Flame, Clock, Trophy, CheckCircle2,
    Play, Pause, X, Check, Search, ChevronRight, ChevronLeft, Volume2, VolumeX,
    Sparkles, ArrowRight, Activity, BookOpen, BarChart3, Plus,
    RotateCcw, ShieldCheck, HeartPulse, Zap, Trash2, Edit3,
    SlidersHorizontal, Layers, PlusCircle, BookmarkCheck, Mic, MicOff
} from 'lucide-react';
import {
    CDN_WORKOUTS,
    EXERCISE_LIBRARY,
    playTimerBeep,
    speakCoachCue,
    stopCoachSpeech,
    parseSeconds,
    formatClock,
    getCoachVoiceGender,
    setCoachVoiceGender
} from './workoutData';
export default function WorkoutPlayerModal({ routine, onClose, onComplete, isLogging, onViewLogs }) {
    useBodyScrollLock(true);

    const rawExercises = routine?.exercises || [];
    const exercises = rawExercises.length > 0 ? rawExercises : [
        {
            name: routine?.title || 'General Movement',
            sets: '1 set',
            target: '30 secs',
            muscle: 'Full Body',
            tip: 'Focus on slow, steady, controlled breathing.'
        }
    ];

    const [phase, setPhase] = useState('ready'); // 'ready' | 'exercise' | 'rest' | 'finished'
    const [stepIndex, setStepIndex] = useState(0);
    const [exerciseSeconds, setExerciseSeconds] = useState(30);
    const [totalExerciseSeconds, setTotalExerciseSeconds] = useState(30);
    const [restSeconds, setRestSeconds] = useState(15);
    const [isPaused, setIsPaused] = useState(false);
    const [isMuted, setIsMuted] = useState(false);
    const [isVoiceCoach, setIsVoiceCoach] = useState(true);
    const [voiceGender, setVoiceGender] = useState(() => getCoachVoiceGender());
    const [imgErrors, setImgErrors] = useState({});
    const hasCompletedRef = useRef(false);
    const onCompleteRef = useRef(onComplete);

    useEffect(() => {
        onCompleteRef.current = onComplete;
    }, [onComplete]);

    const triggerCompletion = useCallback(() => {
        if (hasCompletedRef.current) return;
        hasCompletedRef.current = true;
        setPhase('finished');
        if (!isMuted) {
            playTimerBeep(880, 0.4, 'triangle');
            if (isVoiceCoach) {
                speakCoachCue('Workout complete! Great job today.', 1.05, voiceGender);
            }
        }
        onCompleteRef.current?.(routine);
    }, [isMuted, isVoiceCoach, voiceGender, routine]);

    useEffect(() => {
        return () => stopCoachSpeech();
    }, []);

    useEffect(() => {
        if (isMuted || !isVoiceCoach) {
            stopCoachSpeech();
        }
    }, [isMuted, isVoiceCoach]);

    const currentEx = exercises[stepIndex] || exercises[0] || {};
    const isLast = stepIndex >= exercises.length - 1;
    const nextEx = stepIndex < exercises.length - 1 ? exercises[stepIndex + 1] : null;

    // Preload next exercise image for instant seamless rendering
    useEffect(() => {
        if (nextEx && nextEx.image) {
            const img = new Image();
            img.src = nextEx.image;
        }
    }, [stepIndex, nextEx]);

    // Jump directly to any exercise
    const goToExercise = (idx) => {
        if (idx < 0 || idx >= exercises.length) return;
        const targetEx = exercises[idx];
        const dur = parseSeconds(targetEx?.target);
        setStepIndex(idx);
        setExerciseSeconds(dur);
        setTotalExerciseSeconds(dur);
        setIsPaused(false);
        setPhase('exercise');
        if (!isMuted) {
            playTimerBeep(580, 0.15, 'sine');
            if (isVoiceCoach) {
                speakCoachCue(`Next up: ${targetEx?.name}. ${targetEx?.target || ''}.`, 1.05, voiceGender);
            }
        }
    };

    // Start Workout Session from Ready Screen
    const handleStart = () => {
        goToExercise(0);
    };

    // Exercise Countdown Timer (1:1 synced with 3-2-1 voice & beeps)
    useEffect(() => {
        if (phase !== 'exercise' || isPaused || hasCompletedRef.current) return;

        if (exerciseSeconds > 0) {
            if (exerciseSeconds <= 3 && !isMuted) {
                playTimerBeep(520, 0.08, 'sine');
                if (isVoiceCoach) {
                    speakCoachCue(String(exerciseSeconds), 1.25, voiceGender);
                }
            }
            const timer = setTimeout(() => {
                setExerciseSeconds((prev) => Math.max(0, prev - 1));
            }, 1000);
            return () => clearTimeout(timer);
        }

        // Reached 0: transition to Rest or Finished
        if (!isLast) {
            setRestSeconds(15);
            setIsPaused(false);
            setPhase('rest');
            if (!isMuted) {
                playTimerBeep(880, 0.25, 'triangle');
                if (isVoiceCoach) {
                    const upcoming = exercises[stepIndex + 1]?.name;
                    speakCoachCue(upcoming ? `Rest 15 seconds. Next up: ${upcoming}.` : 'Rest 15 seconds.', 1.05, voiceGender);
                }
            }
        } else {
            triggerCompletion();
        }
    }, [phase, isPaused, exerciseSeconds, isLast, isMuted, isVoiceCoach, voiceGender, stepIndex, exercises, triggerCompletion]);

    // Rest Countdown Timer (1:1 synced with 3-2-1 voice & beeps)
    useEffect(() => {
        if (phase !== 'rest' || isPaused) return;

        if (restSeconds > 0) {
            if (restSeconds <= 3 && !isMuted) {
                playTimerBeep(480, 0.08, 'sine');
                if (isVoiceCoach) {
                    speakCoachCue(String(restSeconds), 1.25, voiceGender);
                }
            }
            const timer = setTimeout(() => {
                setRestSeconds((prev) => Math.max(0, prev - 1));
            }, 1000);
            return () => clearTimeout(timer);
        }

        // Reached 0: start next exercise
        const nextIdx = stepIndex + 1;
        if (nextIdx < exercises.length) {
            goToExercise(nextIdx);
        }
    }, [phase, isPaused, restSeconds, stepIndex, exercises, isMuted, isVoiceCoach, voiceGender]);

    // Navigation handlers
    const handlePrevExercise = () => {
        if (stepIndex > 0) {
            goToExercise(stepIndex - 1);
        }
    };

    const handleNextExercise = () => {
        if (isLast) {
            triggerCompletion();
            return;
        }
        goToExercise(stepIndex + 1);
    };

    const handleCompleteMovementWithRest = () => {
        if (isLast) {
            triggerCompletion();
            return;
        }
        setRestSeconds(15);
        setIsPaused(false);
        setPhase('rest');
        if (!isMuted) playTimerBeep(650, 0.18, 'sine');
    };

    const handleSkipRest = () => {
        const nextIdx = stepIndex + 1;
        if (nextIdx < exercises.length) {
            goToExercise(nextIdx);
        }
    };

    const overallProgress = Math.round(((stepIndex + (phase === 'rest' ? 0.5 : (phase === 'finished' ? 1 : 0))) / exercises.length) * 100);
    const exerciseProgress = totalExerciseSeconds > 0
        ? Math.round(((totalExerciseSeconds - exerciseSeconds) / totalExerciseSeconds) * 100)
        : 0;

    return createPortal(
        <div
            className="fixed inset-0 z-[100] flex sm:items-center sm:justify-center p-0 sm:p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-200 overflow-hidden"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="w-full h-[100dvh] sm:h-auto sm:max-h-[94vh] sm:max-w-2xl md:max-w-3xl bg-white dark:bg-[#0E1B16] border-0 sm:border sm:border-slate-200/80 dark:sm:border-white/10 shadow-2xl rounded-none sm:rounded-3xl flex flex-col overflow-hidden my-0 sm:my-auto transition-all duration-200">

                {/* ── Modal Header ── */}
                <div className="px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between border-b border-slate-100 dark:border-white/10 bg-slate-50/90 dark:bg-emerald-950/50 shrink-0">
                    <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-1.5 sm:gap-2">
                            <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-emerald-600 dark:text-green-400 truncate">
                                {routine.title}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 shrink-0">
                                {routine.level || 'All Levels'}
                            </span>
                        </div>
                        <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                            {phase === 'ready' && `${exercises.length} Movements · ~${routine.duration || '20 mins'}`}
                            {phase === 'exercise' && `Exercise ${stepIndex + 1} of ${exercises.length}`}
                            {phase === 'rest' && `Rest Interval (${restSeconds}s)`}
                            {phase === 'finished' && `Workout Completed! 🎉`}
                        </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            onClick={() => setIsVoiceCoach(!isVoiceCoach)}
                            className={`px-2 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${isVoiceCoach && !isMuted
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'text-slate-400 hover:text-slate-700 dark:hover:text-white'
                                }`}
                            title={isVoiceCoach ? 'Disable Voice Coach' : 'Enable Voice Coach'}
                        >
                            {isVoiceCoach && !isMuted ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                            <span className="hidden sm:inline">Coach</span>
                        </button>
                        {isVoiceCoach && !isMuted && (
                            <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-white/5 p-0.5 border border-slate-200 dark:border-white/10" role="group" aria-label="Coach voice gender">
                                {[
                                    { id: 'female', short: 'F', label: 'Female' },
                                    { id: 'male', short: 'M', label: 'Male' },
                                ].map((opt) => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => {
                                            const next = setCoachVoiceGender(opt.id);
                                            setVoiceGender(next);
                                            speakCoachCue(`${opt.label} coach voice active.`, 1.05, next);
                                        }}
                                        className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                                            voiceGender === opt.id
                                                ? 'bg-emerald-600 text-white shadow-sm'
                                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                        }`}
                                        title={`Use ${opt.label} Coach Voice`}
                                    >
                                        <span className="sm:hidden">{opt.short}</span>
                                        <span className="hidden sm:inline">{opt.label}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                        <button
                            type="button"
                            onClick={() => setIsMuted(!isMuted)}
                            className="p-1.5 sm:p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white transition-colors"
                            title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
                        >
                            {isMuted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-emerald-600 dark:text-green-400" />}
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                            title="Close"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* ── Interactive Movement Step Stepper Bar (Active in exercise & rest phases) ── */}
                {phase !== 'ready' && phase !== 'finished' && (
                    <div className="flex items-center gap-1.5 overflow-x-auto px-3 py-2 bg-slate-100/70 dark:bg-black/30 border-b border-slate-200/60 dark:border-white/5 shrink-0 scrollbar-none">
                        {exercises.map((ex, idx) => {
                            const isActive = idx === stepIndex;
                            const isCompleted = idx < stepIndex;
                            return (
                                <button
                                    key={idx}
                                    type="button"
                                    onClick={() => goToExercise(idx)}
                                    className={`px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-bold whitespace-nowrap transition-all flex items-center gap-1 shrink-0 cursor-pointer ${isActive
                                        ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-500/40'
                                        : isCompleted
                                            ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-700/60'
                                            : 'bg-white dark:bg-white/5 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-200/60 dark:border-white/10'
                                        }`}
                                >
                                    <span className="opacity-90">{isCompleted ? '✓' : `${idx + 1}.`}</span>
                                    <span className="truncate max-w-[110px] sm:max-w-[150px]">{ex.name}</span>
                                </button>
                            );
                        })}
                    </div>
                )}

                {/* ── Overall Progress Bar ── */}
                <div className="w-full bg-slate-100 dark:bg-white/10 h-1.5 shrink-0">
                    <div
                        className="bg-emerald-500 h-full transition-all duration-300"
                        style={{ width: `${phase === 'finished' ? 100 : overallProgress}%` }}
                    />
                </div>

                {/* ── Modal Scrollable Body ── */}
                <div className="p-3.5 sm:p-5 overflow-y-auto flex-1 min-h-0 overscroll-contain">

                    {/* 1. START SCREEN */}
                    {phase === 'ready' && (
                        <div className="space-y-4 sm:space-y-5 text-center py-2">
                            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl bg-emerald-500/10 border border-emerald-500/20 text-3xl sm:text-4xl flex items-center justify-center mx-auto shadow-sm">
                                {routine.icon || '🏋️'}
                            </div>
                            <div className="space-y-1">
                                <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                                    {routine.title}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                                    {routine.description || 'Guided personalized fitness routine designed for optimal health and stamina.'}
                                </p>
                            </div>

                            {/* Summary Metrics */}
                            <div className="grid grid-cols-3 gap-2 p-2.5 sm:p-3.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/10 text-center">
                                <div>
                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Movements</span>
                                    <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-white">{exercises.length}</span>
                                </div>
                                <div>
                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Est. Time</span>
                                    <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-white">{routine.duration || '20 mins'}</span>
                                </div>
                                <div>
                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Est. Burn</span>
                                    <span className="text-xs sm:text-sm font-bold text-emerald-600 dark:text-green-400">~{routine.calories || 200} kcal</span>
                                </div>
                            </div>

                            {/* Exercises sequence list */}
                            <div className="text-left space-y-1.5">
                                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                                    Workout Lineup ({exercises.length} Exercises):
                                </p>
                                <div className="space-y-1.5 max-h-48 sm:max-h-56 overflow-y-auto pr-1">
                                    {exercises.map((ex, idx) => (
                                        <div
                                            key={idx}
                                            onClick={() => goToExercise(idx)}
                                            className="flex items-center justify-between p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-100 dark:border-white/10 text-xs text-slate-700 dark:text-slate-300 font-medium hover:border-emerald-500/40 transition-colors cursor-pointer"
                                        >
                                            <div className="flex items-center gap-2 sm:gap-3 min-w-0 pr-2">
                                                <span className="w-5 h-5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-green-400 font-bold text-[10px] flex items-center justify-center shrink-0">
                                                    {idx + 1}
                                                </span>
                                                <span className="font-semibold truncate">{ex.name}</span>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <span className="text-slate-400 text-[11px] font-bold">{ex.target}</span>
                                                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={handleStart}
                                className="btn-primary w-full text-xs sm:text-sm py-3 sm:py-3.5 shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 font-bold"
                            >
                                <Play className="w-4 h-4 fill-current" />
                                <span>Start Workout Now</span>
                            </button>
                        </div>
                    )}

                    {/* 2. ACTIVE EXERCISE SCREEN */}
                    {phase === 'exercise' && (
                        <div className="space-y-3.5 sm:space-y-4">

                            {/* Exercise Visual / Media Banner with Enriched High-Res Visibility */}
                            <div className="w-full h-72 sm:h-96 md:h-[400px] rounded-2xl sm:rounded-3xl overflow-hidden relative shadow-lg bg-slate-950 border border-slate-200/20 dark:border-white/10 shrink-0">
                                {currentEx.image && !imgErrors[currentEx.name] ? (
                                    <img
                                        key={currentEx.name || stepIndex}
                                        src={currentEx.image}
                                        alt={currentEx.name}
                                        className="w-full h-full object-cover object-center select-none animate-in fade-in duration-200"
                                        onError={() => {
                                            setImgErrors(prev => ({ ...prev, [currentEx.name]: true }));
                                        }}
                                    />
                                ) : (
                                    <div className="w-full h-full bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 flex flex-col items-center justify-center text-slate-400 gap-3 p-6 select-none">
                                        <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                                            <Dumbbell className="w-10 h-10 text-emerald-400 animate-pulse" />
                                        </div>
                                        <span className="text-sm font-bold text-white tracking-wide uppercase">{currentEx.muscle || 'Full Body Movement'}</span>
                                        <span className="text-xs text-slate-400">{currentEx.sets || 'Active Set'}</span>
                                    </div>
                                )}

                                {/* Gradient vignette overlay for contrast */}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20 pointer-events-none" />

                                {/* Target badge overlay on top right */}
                                <div className="absolute top-3 right-3 z-10">
                                    <span className="text-xs sm:text-sm font-bold px-3 py-1 rounded-full bg-black/80 backdrop-blur-md text-emerald-300 border border-white/20 shadow-md">
                                        🎯 {currentEx.target || 'Active Set'}
                                    </span>
                                </div>

                                {/* Step badge overlay on top left */}
                                <div className="absolute top-3 left-3 z-10">
                                    <span className="text-xs sm:text-sm font-bold px-3 py-1 rounded-full bg-emerald-600 text-white shadow-md">
                                        Move {stepIndex + 1}/{exercises.length}
                                    </span>
                                </div>

                                {isPaused && (
                                    <div className="absolute inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center z-20 animate-in fade-in duration-150">
                                        <span className="px-5 py-2.5 rounded-full bg-amber-500 text-white text-xs sm:text-sm font-black uppercase tracking-wider shadow-xl flex items-center gap-2">
                                            <Pause className="w-4 h-4 fill-current" />
                                            <span>Workout Paused</span>
                                        </span>
                                    </div>
                                )}
                            </div>

                            {/* Exercise Name & Muscle focus */}
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                    <h3 className="text-base sm:text-xl font-black text-slate-900 dark:text-white truncate">
                                        {currentEx.name}
                                    </h3>
                                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                                        {currentEx.sets || '1 set'} · Focus: <strong className="text-emerald-600 dark:text-emerald-400">{currentEx.muscle || 'Full Body'}</strong>
                                    </p>
                                </div>
                            </div>

                            {/* Timer Display Box */}
                            <div className="p-3 sm:p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/10 space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                        Interval Countdown
                                    </span>
                                    <span className="text-3xl sm:text-4xl font-black font-mono text-emerald-600 dark:text-green-400 tracking-tight">
                                        {formatClock(exerciseSeconds)}
                                    </span>
                                </div>

                                <div className="w-full bg-slate-200 dark:bg-white/10 h-2.5 rounded-full overflow-hidden">
                                    <div
                                        className="bg-emerald-500 h-full transition-all duration-1000 ease-linear rounded-full"
                                        style={{ width: `${exerciseProgress}%` }}
                                    />
                                </div>

                                <div className="flex items-center justify-between pt-1 gap-2">
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setExerciseSeconds(p => Math.max(5, p - 10));
                                                setTotalExerciseSeconds(p => Math.max(5, p - 10));
                                            }}
                                            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-white/10 hover:border-emerald-500 transition-colors active:scale-95"
                                        >
                                            -10s
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setExerciseSeconds(p => p + 10);
                                                setTotalExerciseSeconds(p => p + 10);
                                            }}
                                            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-white/10 hover:border-emerald-500 transition-colors active:scale-95"
                                        >
                                            +10s
                                        </button>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setIsPaused(!isPaused)}
                                        className={`px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 ${isPaused
                                            ? 'bg-emerald-600 text-white shadow-sm'
                                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25'
                                            }`}
                                    >
                                        {isPaused ? (
                                            <>
                                                <Play className="w-3.5 h-3.5 fill-current" />
                                                <span>Resume</span>
                                            </>
                                        ) : (
                                            <>
                                                <Pause className="w-3.5 h-3.5 fill-current" />
                                                <span>Pause</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>

                            {/* Form Cue Callout */}
                            {currentEx.tip && (
                                <p className="text-[11px] sm:text-xs text-slate-700 dark:text-slate-300 bg-emerald-50/50 dark:bg-emerald-950/30 p-2.5 sm:p-3 rounded-xl sm:rounded-2xl border border-emerald-200/50 dark:border-emerald-800/40 leading-relaxed font-medium">
                                    💡 <strong>Form Cue:</strong> {currentEx.tip}
                                </p>
                            )}

                            {/* Bottom Navigation Control Bar */}
                            <div className="flex items-center gap-2 pt-1">
                                {stepIndex > 0 && (
                                    <button
                                        type="button"
                                        onClick={handlePrevExercise}
                                        className="btn-secondary py-3 px-3.5 text-xs font-bold flex items-center justify-center gap-1.5 shrink-0"
                                        title="Previous Exercise"
                                    >
                                        <ChevronLeft className="w-4 h-4" />
                                        <span className="hidden sm:inline">Prev</span>
                                    </button>
                                )}

                                <button
                                    type="button"
                                    onClick={handleCompleteMovementWithRest}
                                    className="btn-primary flex-1 py-3 text-xs font-bold flex items-center justify-center gap-2 shadow-md shadow-emerald-500/15"
                                >
                                    {isLast ? (
                                        <>
                                            <Trophy className="w-4 h-4 text-amber-300" />
                                            <span>Finish Workout (+15 🪙)</span>
                                        </>
                                    ) : (
                                        <>
                                            <Check className="w-4 h-4" />
                                            <span>Next (15s Rest) →</span>
                                        </>
                                    )}
                                </button>

                                {!isLast && (
                                    <button
                                        type="button"
                                        onClick={handleNextExercise}
                                        className="btn-secondary py-3 px-3 sm:px-4 text-xs font-bold flex items-center justify-center gap-1 shrink-0 text-slate-600 dark:text-slate-300 hover:text-emerald-600"
                                        title="Skip directly to next movement without rest"
                                    >
                                        <span>Skip</span>
                                        <ChevronRight className="w-4 h-4" />
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {/* 3. REST BREAK SCREEN */}
                    {phase === 'rest' && (
                        <div className="py-4 flex flex-col items-center text-center space-y-4">
                            <div className="w-20 h-20 rounded-full bg-amber-500/10 border-2 border-amber-500/40 flex items-center justify-center animate-pulse shadow-sm">
                                <span className="text-2xl sm:text-3xl font-black font-mono text-amber-600 dark:text-amber-400">
                                    {restSeconds}s
                                </span>
                            </div>

                            <div>
                                <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 block">
                                    Rest Interval
                                </span>
                                <p className="text-xs text-slate-400 mt-0.5">
                                    Deep breath and hydrate before your next movement!
                                </p>
                            </div>

                            {nextEx && (
                                <div className="w-full p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/10 flex items-center gap-3 text-left">
                                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden shrink-0 bg-slate-900">
                                        {nextEx.image && !imgErrors[nextEx.name] ? (
                                            <img
                                                key={nextEx.name}
                                                src={nextEx.image}
                                                alt={nextEx.name}
                                                className="w-full h-full object-cover object-center"
                                                onError={() => setImgErrors(prev => ({ ...prev, [nextEx.name]: true }))}
                                            />
                                        ) : (
                                            <div className="w-full h-full bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                                                <Dumbbell className="w-6 h-6" />
                                            </div>
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <span className="text-[10px] uppercase font-bold text-emerald-600 dark:text-green-400 block">
                                            Up Next · Step {stepIndex + 2} of {exercises.length}
                                        </span>
                                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                                            {nextEx.name}
                                        </h4>
                                        <p className="text-[11px] text-slate-400 truncate">
                                            {nextEx.target} · {nextEx.muscle}
                                        </p>
                                    </div>
                                </div>
                            )}

                            <div className="flex items-center gap-2 pt-2 w-full">
                                <button
                                    type="button"
                                    onClick={() => setIsPaused(!isPaused)}
                                    className="btn-secondary py-2.5 sm:py-3 px-4 text-xs font-bold shrink-0"
                                >
                                    {isPaused ? 'Resume' : 'Pause'}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSkipRest}
                                    className="btn-primary flex-1 py-2.5 sm:py-3 px-5 text-xs font-bold flex items-center justify-center gap-2 shadow-md shadow-emerald-500/15"
                                >
                                    <span>Start Next Movement Now →</span>
                                </button>
                            </div>
                        </div>
                    )}

                    {/* 4. WORKOUT COMPLETE SCREEN */}
                    {phase === 'finished' && (
                        <div className="py-4 text-center space-y-4">
                            <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-green-400 flex items-center justify-center mx-auto shadow-md animate-bounce">
                                <Trophy className="w-8 h-8 text-amber-400" />
                            </div>

                            <div className="space-y-1">
                                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                                    Workout Completed! 🎉
                                </h3>
                                <p className="text-xs text-slate-400 max-w-xs mx-auto">
                                    Outstanding consistency! You completed the <strong>{routine.title}</strong> routine.
                                </p>
                            </div>

                            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-around text-center">
                                <div>
                                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 uppercase block">Movements</span>
                                    <span className="text-sm font-bold text-slate-900 dark:text-white">{exercises.length}</span>
                                </div>
                                <div className="h-6 w-px bg-emerald-200 dark:bg-emerald-800" />
                                <div>
                                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 uppercase block">Burned</span>
                                    <span className="text-sm font-bold text-slate-900 dark:text-white">~{routine.calories || 200} kcal</span>
                                </div>
                                <div className="h-6 w-px bg-emerald-200 dark:bg-emerald-800" />
                                <div>
                                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 uppercase block">Reward</span>
                                    <span className="text-sm font-bold text-amber-500">+15 🪙</span>
                                </div>
                            </div>

                            {/* Status Pill */}
                            <div className="py-1">
                                {isLogging ? (
                                    <span className="text-amber-500 font-bold text-xs inline-flex items-center gap-1.5 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
                                        <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                                        <span>Saving workout log & HealthCoins...</span>
                                    </span>
                                ) : (
                                    <span className="text-emerald-600 dark:text-green-400 font-bold text-xs inline-flex items-center gap-1.5 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
                                        <CheckCircle2 className="w-4 h-4" />
                                        <span>Logged to Activity & +15 Coins Awarded!</span>
                                    </span>
                                )}
                            </div>

                            {/* Action Buttons */}
                            <div className="flex flex-col sm:flex-row gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() => {
                                        onClose();
                                        if (onViewLogs) onViewLogs();
                                    }}
                                    className="btn-primary flex-1 text-xs py-3.5 shadow-md shadow-emerald-500/10 font-bold flex items-center justify-center gap-2"
                                >
                                    <BarChart3 className="w-4 h-4" />
                                    <span>View in My Activity Logs →</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="btn-secondary sm:w-auto px-5 text-xs py-3.5 font-bold"
                                >
                                    Done
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
}

// ─── Custom Routine Builder & Editor Modal ──────────────────────────────────
