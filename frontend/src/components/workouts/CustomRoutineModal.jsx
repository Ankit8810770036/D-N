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
export default function CustomRoutineModal({ isOpen, onClose, onSave, editRoutine = null }) {
    useBodyScrollLock(isOpen);

    const [title, setTitle] = useState(editRoutine?.title || '');
    const [category, setCategory] = useState(editRoutine?.category || 'Strength');
    const [level, setLevel] = useState(editRoutine?.level || 'All Levels');
    const [description, setDescription] = useState(editRoutine?.description || '');
    const [exercises, setExercises] = useState(editRoutine?.exercises || []);

    // Form states for adding an exercise
    const [addMode, setAddMode] = useState('library'); // 'library' | 'manual'
    const [selectedLibraryName, setSelectedLibraryName] = useState(EXERCISE_LIBRARY[0]?.name || '');
    const [manualName, setManualName] = useState('');
    const [manualSets, setManualSets] = useState('3 sets');
    const [manualTarget, setManualTarget] = useState('12 reps');
    const [manualMuscle, setManualMuscle] = useState('Full Body');
    const [manualTip, setManualTip] = useState('');

    useEffect(() => {
        if (editRoutine) {
            setTitle(editRoutine.title || '');
            setCategory(editRoutine.category || 'Strength');
            setLevel(editRoutine.level || 'All Levels');
            setDescription(editRoutine.description || '');
            setExercises(editRoutine.exercises || []);
        } else {
            setTitle('');
            setCategory('Strength');
            setLevel('All Levels');
            setDescription('');
            setExercises([]);
        }
    }, [editRoutine, isOpen]);

    if (!isOpen) return null;

    const handleAddFromLibrary = () => {
        const item = EXERCISE_LIBRARY.find(e => e.name === selectedLibraryName);
        if (!item) return;
        const newEx = {
            name: item.name,
            sets: '3 sets',
            target: item.category === 'Yoga' ? '45 secs' : (item.category === 'Core' ? '30 secs' : '12 reps'),
            muscle: item.muscle,
            image: item.image,
            tip: item.tip
        };
        setExercises([...exercises, newEx]);
    };

    const handleAddManual = (e) => {
        e.preventDefault();
        if (!manualName.trim()) {
            toast.error('Please enter an exercise name');
            return;
        }
        const newEx = {
            name: manualName.trim(),
            sets: manualSets.trim() || '3 sets',
            target: manualTarget.trim() || '12 reps',
            muscle: manualMuscle.trim() || 'Custom Movement',
            image: '',
            tip: manualTip.trim() || 'Focus on smooth, controlled form.'
        };
        setExercises([...exercises, newEx]);
        setManualName('');
        setManualTip('');
    };

    const handleRemoveExercise = (idx) => {
        setExercises(exercises.filter((_, i) => i !== idx));
    };

    const handleMoveExercise = (fromIdx, toIdx) => {
        if (toIdx < 0 || toIdx >= exercises.length) return;
        const updated = [...exercises];
        const [moved] = updated.splice(fromIdx, 1);
        updated.splice(toIdx, 0, moved);
        setExercises(updated);
    };

    // Calculate estimated duration & calories
    const estMinutes = Math.max(5, Math.round(exercises.reduce((acc, ex) => acc + parseSeconds(ex.target) + 15, 0) / 60));
    const estCalories = Math.round(estMinutes * 8.5);

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!title.trim()) {
            toast.error('Please provide a workout title');
            return;
        }
        if (exercises.length === 0) {
            toast.error('Please add at least 1 exercise to this workout');
            return;
        }

        const coverImage = exercises[0]?.image || `${CDN_WORKOUTS}/jumping_jacks.jpg`;

        const routineData = {
            id: editRoutine?.id || `custom-${Date.now()}`,
            title: title.trim(),
            category,
            level,
            duration: `${estMinutes} mins`,
            calories: estCalories,
            coverImage,
            badge: 'Custom Routine',
            icon: category === 'Yoga' ? '🧘' : (category === 'Fat Loss' ? '🔥' : (category === 'Core' ? '⚡' : '💪')),
            description: description.trim() || `Personalized ${category} routine tailored for your daily fitness plan.`,
            isCustom: true,
            exercises
        };

        onSave(routineData);
    };

    return createPortal(
        <div
            className="fixed inset-0 z-[100] flex sm:items-center sm:justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-150 overflow-hidden"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="bg-white dark:bg-[#0E1B16] max-w-xl w-full h-[100dvh] sm:h-auto p-0 overflow-hidden flex flex-col sm:max-h-[92vh] border-0 sm:border sm:border-[#DCE8E1] dark:sm:border-[#1B332A] shadow-2xl rounded-none sm:rounded-2xl my-0 sm:my-auto">

                {/* Header */}
                <div className="px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between border-b border-[#DCE8E1] dark:border-[#1B332A] bg-[#EEF5F1] dark:bg-[#14271F]">
                    <div className="flex items-center gap-2 min-w-0 pr-2">
                        <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-green-400 flex items-center justify-center shrink-0">
                            <SlidersHorizontal className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                                {editRoutine ? 'Edit Custom Workout' : 'Build Custom Workout'}
                            </h3>
                            <p className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                                Add exercises according to your daily energy and equipment
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-rose-500 transition-colors shrink-0"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Form Body */}
                <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-5 overscroll-contain">

                    {/* Basic details */}
                    <div className="space-y-3">
                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                Workout Routine Title *
                            </label>
                            <input
                                type="text"
                                placeholder="e.g. My Morning Core & Mobility"
                                className="input-field w-full text-xs"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                required
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                    Category
                                </label>
                                <select
                                    value={category}
                                    onChange={(e) => setCategory(e.target.value)}
                                    className="input-field w-full text-xs"
                                >
                                    <option value="Fat Loss">Fat Loss</option>
                                    <option value="Strength">Muscle Strength</option>
                                    <option value="Core">Core & Abs</option>
                                    <option value="Yoga">Yoga & Mobility</option>
                                    <option value="Recovery">Joint Care</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                    Difficulty Level
                                </label>
                                <select
                                    value={level}
                                    onChange={(e) => setLevel(e.target.value)}
                                    className="input-field w-full text-xs"
                                >
                                    <option value="Beginner Friendly">Beginner Friendly</option>
                                    <option value="All Levels">All Levels</option>
                                    <option value="Intermediate">Intermediate</option>
                                    <option value="Advanced">Advanced</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                Short Description / Goal (Optional)
                            </label>
                            <input
                                type="text"
                                placeholder="e.g. 15-minute quick burn after work"
                                className="input-field w-full text-xs"
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                            />
                        </div>
                    </div>

                    {/* Live Routine Stats Banner */}
                    <div className="p-3 sm:p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-around text-center text-xs">
                        <div>
                            <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-green-400 block">Movements</span>
                            <span className="font-bold text-slate-900 dark:text-white">{exercises.length}</span>
                        </div>
                        <div className="h-6 w-px bg-emerald-500/20" />
                        <div>
                            <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-green-400 block">Est. Time</span>
                            <span className="font-bold text-slate-900 dark:text-white">~{estMinutes} mins</span>
                        </div>
                        <div className="h-6 w-px bg-emerald-500/20" />
                        <div>
                            <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-green-400 block">Est. Burn</span>
                            <span className="font-bold text-emerald-600 dark:text-green-400">~{estCalories} kcal</span>
                        </div>
                    </div>

                    {/* Exercises in Routine List */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                                Exercises in this Workout ({exercises.length})
                            </label>
                            {exercises.length > 0 && (
                                <span className="text-[10px] sm:text-[11px] text-slate-400">
                                    Click arrows to reorder
                                </span>
                            )}
                        </div>

                        {exercises.length === 0 ? (
                            <div className="p-5 sm:p-6 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-dashed border-slate-200 dark:border-white/10 text-center space-y-1">
                                <Layers className="w-7 h-7 sm:w-8 sm:h-8 text-slate-400 mx-auto" />
                                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                    No exercises added yet
                                </p>
                                <p className="text-[11px] text-slate-400">
                                    Select from the library or create a custom movement below.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-2 max-h-48 sm:max-h-56 overflow-y-auto pr-1">
                                {exercises.map((ex, idx) => (
                                    <div
                                        key={idx}
                                        className="flex items-center justify-between p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-100 dark:border-white/10 text-xs"
                                    >
                                        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 pr-2">
                                            <span className="w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-green-400 font-bold text-[10px] flex items-center justify-center shrink-0">
                                                {idx + 1}
                                            </span>
                                            <div className="min-w-0">
                                                <h5 className="font-bold text-slate-900 dark:text-white truncate">
                                                    {ex.name}
                                                </h5>
                                                <p className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                                                    {ex.sets} · {ex.target} · {ex.muscle}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => handleMoveExercise(idx, idx - 1)}
                                                disabled={idx === 0}
                                                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                                                title="Move up"
                                            >
                                                ▲
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleMoveExercise(idx, idx + 1)}
                                                disabled={idx === exercises.length - 1}
                                                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                                                title="Move down"
                                            >
                                                ▼
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveExercise(idx)}
                                                className="p-1.5 rounded-lg text-rose-400 hover:text-rose-600 hover:bg-rose-500/10 transition-colors ml-0.5 sm:ml-1"
                                                title="Remove exercise"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Add Exercise Selector / Creator */}
                    <div className="p-3.5 sm:p-4 rounded-2xl bg-[#F6FAF7] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                                ➕ Add Exercise
                            </span>
                            <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-200 dark:bg-white/10 text-[10px] sm:text-[11px] font-bold">
                                <button
                                    type="button"
                                    onClick={() => setAddMode('library')}
                                    className={`px-2.5 py-1 rounded-lg transition-all ${addMode === 'library'
                                        ? 'bg-white dark:bg-emerald-600 text-slate-900 dark:text-white shadow-xs'
                                        : 'text-slate-500 dark:text-slate-400'
                                        }`}
                                >
                                    From Library
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setAddMode('manual')}
                                    className={`px-2.5 py-1 rounded-lg transition-all ${addMode === 'manual'
                                        ? 'bg-white dark:bg-emerald-600 text-slate-900 dark:text-white shadow-xs'
                                        : 'text-slate-500 dark:text-slate-400'
                                        }`}
                                >
                                    Custom Exercise
                                </button>
                            </div>
                        </div>

                        {addMode === 'library' ? (
                            <div className="flex items-center gap-2">
                                <select
                                    value={selectedLibraryName}
                                    onChange={(e) => setSelectedLibraryName(e.target.value)}
                                    className="input-field flex-1 text-xs"
                                >
                                    {EXERCISE_LIBRARY.map((ex) => (
                                        <option key={ex.name} value={ex.name}>
                                            {ex.name} ({ex.category} · {ex.muscle})
                                        </option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    onClick={handleAddFromLibrary}
                                    className="btn-primary py-2.5 px-3.5 sm:px-4 text-xs font-bold shrink-0"
                                >
                                    Add
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-2.5 pt-1">
                                <input
                                    type="text"
                                    placeholder="Exercise Name (e.g. Kettlebell Swings, Wall Sit)"
                                    className="input-field w-full text-xs"
                                    value={manualName}
                                    onChange={(e) => setManualName(e.target.value)}
                                />
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <input
                                        type="text"
                                        placeholder="Sets (e.g. 3 sets)"
                                        className="input-field w-full text-xs"
                                        value={manualSets}
                                        onChange={(e) => setManualSets(e.target.value)}
                                    />
                                    <input
                                        type="text"
                                        placeholder="Target (e.g. 15 reps, 45 secs)"
                                        className="input-field w-full text-xs"
                                        value={manualTarget}
                                        onChange={(e) => setManualTarget(e.target.value)}
                                    />
                                    <input
                                        type="text"
                                        placeholder="Target Muscle"
                                        className="input-field w-full text-xs"
                                        value={manualMuscle}
                                        onChange={(e) => setManualMuscle(e.target.value)}
                                    />
                                </div>
                                <input
                                    type="text"
                                    placeholder="Form coaching tip (Optional)"
                                    className="input-field w-full text-xs"
                                    value={manualTip}
                                    onChange={(e) => setManualTip(e.target.value)}
                                />
                                <button
                                    type="button"
                                    onClick={handleAddManual}
                                    className="btn-secondary w-full py-2 text-xs font-bold"
                                >
                                    + Add Custom Movement to Workout
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-2.5 sm:gap-3 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="btn-secondary w-1/3 py-2.5 sm:py-3 text-xs font-bold"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="btn-primary flex-1 py-2.5 sm:py-3 text-xs font-bold shadow-lg shadow-emerald-500/20"
                        >
                            {editRoutine ? 'Save Changes' : 'Create Custom Workout'}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
}

// ─── Exercise Detail Modal ──────────────────────────────────────────────────
