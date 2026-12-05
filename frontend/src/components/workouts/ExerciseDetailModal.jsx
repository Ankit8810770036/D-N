import React, { useState, useMemo, useEffect, useRef } from 'react';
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
    formatClock
} from './workoutData';
export default function ExerciseDetailModal({ exercise, onClose, onStartQuickWorkout }) {
    useBodyScrollLock(Boolean(exercise));
    const [imgError, setImgError] = useState(false);

    if (!exercise) return null;

    return createPortal(
        <div
            className="fixed inset-0 z-[100] flex sm:items-center sm:justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-150 overflow-hidden"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="w-full h-[100dvh] sm:h-auto sm:max-h-[94dvh] sm:max-w-xl bg-white dark:bg-[#0E1B16] border-0 sm:border sm:border-slate-200/80 dark:sm:border-white/10 shadow-2xl rounded-none sm:rounded-3xl overflow-hidden my-0 sm:my-auto flex flex-col">
                <div className="relative h-64 sm:h-80 md:h-[340px] w-full overflow-hidden border-b border-slate-100 dark:border-white/10 bg-slate-950 shrink-0">
                    {exercise.image && !imgError ? (
                        <img
                            src={exercise.image}
                            alt={exercise.name}
                            className="w-full h-full object-cover object-center select-none"
                            onError={() => setImgError(true)}
                        />
                    ) : (
                        <div className="w-full h-full bg-gradient-to-br from-slate-900 to-emerald-950 flex flex-col items-center justify-center gap-2 text-slate-400 p-4">
                            <Dumbbell className="w-12 h-12 text-emerald-400/80 animate-pulse" />
                            <span className="text-xs font-bold text-white uppercase">{exercise.muscle || 'Exercise'}</span>
                        </div>
                    )}
                    <button
                        type="button"
                        onClick={onClose}
                        className="absolute top-3 right-3 p-2 rounded-full bg-black/70 text-white hover:bg-black transition-colors"
                        title="Close"
                    >
                        <X className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>
                    <div className="absolute bottom-2.5 left-3">
                        <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-black/75 text-emerald-300 border border-white/20 backdrop-blur-xs">
                            🎯 {exercise.category}
                        </span>
                    </div>
                </div>

                <div className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1 min-h-0 overscroll-contain">
                    <div className="flex items-start justify-between gap-2">
                        <div>
                            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                                {exercise.name}
                            </h3>
                            <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                                <span>Focus: <strong className="text-emerald-600 dark:text-emerald-400">{exercise.muscle}</strong></span>
                                <span>·</span>
                                <span>🔥 {exercise.burnRate}</span>
                            </div>
                        </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/10">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Execution Guide</p>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                            {exercise.instructions}
                        </p>
                    </div>

                    {exercise.tip && (
                        <p className="text-[11px] sm:text-xs text-slate-700 dark:text-slate-300 bg-emerald-50/60 dark:bg-emerald-950/40 p-2.5 sm:p-3 rounded-xl border border-emerald-200/60 dark:border-emerald-800/40 leading-relaxed font-medium">
                            💡 <strong>Form Cue:</strong> {exercise.tip}
                        </p>
                    )}

                    <div className="pt-2 flex flex-col sm:flex-row items-center gap-2">
                        {onStartQuickWorkout && (
                            <button
                                type="button"
                                onClick={() => onStartQuickWorkout(exercise)}
                                className="btn-primary w-full sm:flex-1 py-2.5 sm:py-3 text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20"
                            >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>Start Quick Session ⚡</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className="btn-secondary w-full sm:w-auto py-2.5 sm:py-3 px-4 text-xs font-bold"
                        >
                            Close
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}
