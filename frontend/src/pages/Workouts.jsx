import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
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

// ─── Native Web Audio Tone Generator (Reused context for mobile stability) ──
function playTimerBeep(freq = 520, duration = 0.12, type = 'sine') {
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        if (!window._workoutAudioCtx || window._workoutAudioCtx.state === 'closed') {
            window._workoutAudioCtx = new AudioContext();
        }
        const ctx = window._workoutAudioCtx;
        if (ctx.state === 'suspended') {
            ctx.resume().catch(() => { });
        }
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + duration);
    } catch (_) { }
}

// ─── Hands-Free Web Speech Voice Coach ──────────────────────────────────────
function speakCoachCue(text, rate = 1.05) {
    try {
        if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'en-IN';
        utterance.rate = rate;
        utterance.pitch = 1.0;
        utterance.volume = 0.95;
        window.speechSynthesis.speak(utterance);
    } catch (_) { }
}

function stopCoachSpeech() {
    try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            window.speechSynthesis.cancel();
        }
    } catch (_) { }
}

// ─── Cloudinary CDN Asset Base ───────────────────────────────────────────────
const CDN_WORKOUTS = 'https://res.cloudinary.com/dtmny71xd/image/upload/f_auto,q_auto/diet-planner/workouts';

// ─── Master Workout Routines ────────────────────────────────────────────────
const ROUTINES = [
    {
        id: 'hiit-fat-burn',
        title: 'High-Intensity Home Fat Burner',
        category: 'Fat Loss',
        level: 'Intermediate',
        duration: '22 mins',
        calories: 230,
        coverImage: `${CDN_WORKOUTS}/jumping_jacks.jpg`,
        goalMatch: 'lose',
        badge: 'Fat Loss',
        icon: '🔥',
        description: 'High-metabolic bodyweight circuit designed to maximize calorie expenditure, elevate heart rate, and build endurance.',
        exercises: [
            { name: 'Jumping Jacks', sets: '3 sets', target: '45 secs', muscle: 'Full Body Cardio', image: `${CDN_WORKOUTS}/jumping_jacks.jpg`, tip: 'Keep a steady cadence and land softly on the balls of your feet.' },
            { name: 'Bodyweight Squats', sets: '3 sets', target: '15 reps', muscle: 'Quads & Glutes', image: `${CDN_WORKOUTS}/squats.jpg`, tip: 'Keep chest tall, push hips back, and drive through heels.' },
            { name: 'Mountain Climbers', sets: '3 sets', target: '30 secs', muscle: 'Core & Shoulders', image: `${CDN_WORKOUTS}/mountain_climbers.jpg`, tip: 'Maintain a flat back in high plank without letting hips pike.' },
            { name: 'High Knees Sprint', sets: '3 sets', target: '30 secs', muscle: 'Calves & Cardio', image: `${CDN_WORKOUTS}/high_knees.jpg`, tip: 'Drive knees up to hip level with rhythmic arm swings.' },
            { name: 'Elbow Plank Hold', sets: '3 sets', target: '45 secs', muscle: 'Abdominal Wall', image: `${CDN_WORKOUTS}/plank.jpg`, tip: 'Engage glutes and brace core tight throughout the hold.' },
            { name: 'Cobra to Child’s Pose', sets: '1 set', target: '2 mins', muscle: 'Spine Recovery', image: `${CDN_WORKOUTS}/cobra_pose.jpg`, tip: 'Deep belly breathing while gently stretching hamstrings and back.' }
        ]
    },
    {
        id: 'full-body-strength',
        title: 'Full Body Muscle & Strength Split',
        category: 'Strength',
        level: 'All Levels',
        duration: '30 mins',
        calories: 275,
        coverImage: `${CDN_WORKOUTS}/push_ups.jpg`,
        goalMatch: 'gain',
        badge: 'Muscle Building',
        icon: '💪',
        description: 'Balanced compound resistance movements targeting chest, upper back, and legs for tone, strength, and posture.',
        exercises: [
            { name: 'Standard Push-Ups', sets: '3 sets', target: '12 reps', muscle: 'Chest & Triceps', image: `${CDN_WORKOUTS}/push_ups.jpg`, tip: 'Keep elbows tucked at a 45-degree angle to protect shoulders.' },
            { name: 'Dumbbell / Backpack Rows', sets: '3 sets', target: '12 reps', muscle: 'Latissimus & Upper Back', image: `${CDN_WORKOUTS}/dumbbell_rows.jpg`, tip: 'Squeeze shoulder blades together at the peak of each row.' },
            { name: 'Goblet Squats', sets: '3 sets', target: '12 reps', muscle: 'Quads & Glutes', image: `${CDN_WORKOUTS}/squats.jpg`, tip: 'Hold weight at chest level and squat with knees tracking toes.' },
            { name: 'Glute Bridges', sets: '3 sets', target: '15 reps', muscle: 'Glutes & Hamstrings', image: `${CDN_WORKOUTS}/glute_bridge.jpg`, tip: 'Pause and squeeze glutes at top elevation for 2 full seconds.' },
            { name: 'Dead Bug Stability', sets: '3 sets', target: '12 reps/side', muscle: 'Deep Core', image: `${CDN_WORKOUTS}/dead_bug.jpg`, tip: 'Press lower spine firmly into the floor throughout.' }
        ]
    },
    {
        id: 'express-abs',
        title: 'Express 12-Min Core & Abs Shred',
        category: 'Core',
        level: 'All Levels',
        duration: '12 mins',
        calories: 140,
        coverImage: `${CDN_WORKOUTS}/bicycle_crunches.jpg`,
        goalMatch: 'maintain',
        badge: 'Core Shred',
        icon: '⚡',
        description: 'Targeted isometric and rotational abdominal conditioning to sculpt the waistline and support spinal stability.',
        exercises: [
            { name: 'Bicycle Crunches', sets: '3 sets', target: '20 reps', muscle: 'Obliques & Abs', image: `${CDN_WORKOUTS}/bicycle_crunches.jpg`, tip: 'Smooth controlled rotation — touch elbow to opposite knee.' },
            { name: 'Russian Twists', sets: '3 sets', target: '24 twists', muscle: 'Rotational Core', image: `${CDN_WORKOUTS}/russian_twists.jpg`, tip: 'Rotate your entire ribcage side-to-side, not just arms.' },
            { name: 'Reverse Crunches', sets: '3 sets', target: '12 reps', muscle: 'Lower Abdominals', image: `${CDN_WORKOUTS}/reverse_crunch.jpg`, tip: 'Curl pelvis towards ribcage without using momentum.' },
            { name: 'Side Plank Holds', sets: '2 sets/side', target: '30 secs', muscle: 'Lateral Obliques', image: `${CDN_WORKOUTS}/side_plank.jpg`, tip: 'Form a rigid straight line from ankles to shoulders.' },
            { name: 'Elbow Plank Hold', sets: '3 sets', target: '45 secs', muscle: 'Entire Core', image: `${CDN_WORKOUTS}/plank.jpg`, tip: 'Tuck chin and press forearms into mat with tight abs.' }
        ]
    },
    {
        id: 'yoga-mobility',
        title: 'Morning Yoga Flow & Joint Recovery',
        category: 'Yoga',
        level: 'Beginner Friendly',
        duration: '18 mins',
        calories: 115,
        coverImage: `${CDN_WORKOUTS}/surya_namaskar.jpg`,
        goalMatch: 'maintain',
        badge: 'Mobility & Calm',
        icon: '🧘',
        description: 'Mindful stretching sequence to release joint stiffness, open hips, improve posture, and ease lower back tension.',
        exercises: [
            { name: 'Surya Namaskar (Sun Salutations)', sets: '4 rounds', target: '4 mins', muscle: 'Full Body Mobility', image: `${CDN_WORKOUTS}/surya_namaskar.jpg`, tip: 'Inhale on back extensions, exhale on forward folds with slow breath.' },
            { name: 'Downward-Facing Dog', sets: '3 holds', target: '45 secs', muscle: 'Spine & Hamstrings', image: `${CDN_WORKOUTS}/downward_dog.jpg`, tip: 'Push floor away with palms and draw shoulder blades back.' },
            { name: 'Cobra to Child’s Pose', sets: '3 sets', target: '1 min', muscle: 'Lower Back & Hips', image: `${CDN_WORKOUTS}/cobra_pose.jpg`, tip: 'Gentle spinal decompression, never force the arch.' },
            { name: 'Warrior II Pose', sets: '2 sets/side', target: '30 secs', muscle: 'Hips & Quads', image: `${CDN_WORKOUTS}/warrior_pose.jpg`, tip: 'Front knee over ankle, arms parallel to ground, soft gaze.' },
            { name: 'Tree Pose Balance', sets: '2 sets/side', target: '45 secs', muscle: 'Ankles & Balance', image: `${CDN_WORKOUTS}/tree_pose.jpg`, tip: 'Find a steady focal point in front of you and breathe evenly.' }
        ]
    },
    {
        id: 'gentle-joint',
        title: 'Low-Impact Knee & Joint Care',
        category: 'Recovery',
        level: 'Beginner / Seniors',
        duration: '16 mins',
        calories: 105,
        coverImage: `${CDN_WORKOUTS}/bird_dog.jpg`,
        goalMatch: 'maintain',
        badge: 'Gentle & Joint-Safe',
        icon: '🌿',
        description: 'Zero jumping, low-stress cardio and mobility suitable for all body weights, joint protection, and seniors.',
        exercises: [
            { name: 'Bird Dog Extensions', sets: '3 sets', target: '10 reps/side', muscle: 'Lower Back & Core', image: `${CDN_WORKOUTS}/bird_dog.jpg`, tip: 'Extend opposite arm and leg straight out without twisting hips.' },
            { name: 'Glute Bridges', sets: '3 sets', target: '12 reps', muscle: 'Glutes & Pelvic Floor', image: `${CDN_WORKOUTS}/glute_bridge.jpg`, tip: 'Drive through heels, squeeze glutes at the peak.' },
            { name: 'Elbow Plank Hold', sets: '3 sets', target: '30 secs', muscle: 'Core Stability', image: `${CDN_WORKOUTS}/plank.jpg`, tip: 'Maintain a neutral spine from head to heels.' },
            { name: 'Cobra to Child’s Pose', sets: '3 sets', target: '1 min', muscle: 'Spine & Hips', image: `${CDN_WORKOUTS}/cobra_pose.jpg`, tip: 'Gentle spinal decompression, never force the arch.' }
        ]
    },
    {
        id: 'morning-metabolic-primer',
        title: '10-Min Morning Metabolic Primer',
        category: 'Fat Loss',
        level: 'All Levels',
        duration: '10 mins',
        calories: 120,
        coverImage: `${CDN_WORKOUTS}/high_knees.jpg`,
        goalMatch: 'lose',
        badge: 'Quick Burn',
        icon: '⚡',
        description: 'Coach-designed morning activation: dynamic joint warm-up, low-impact cardio burst, and postural reset.',
        exercises: [
            { name: 'Cat-Cow Spine Mobility', sets: '1 set', target: '45 secs', muscle: 'Thoracic Spine', image: '/images/workouts/cat_cow.jpg', tip: 'Inhale as belly drops, exhale as you round your upper back.' },
            { name: 'Jumping Jacks', sets: '2 sets', target: '40 secs', muscle: 'Cardio Warmup', image: `${CDN_WORKOUTS}/jumping_jacks.jpg`, tip: 'Soft knees, rhythmic nasal-to-mouth breathing.' },
            { name: 'Sumo Squats', sets: '2 sets', target: '15 reps', muscle: 'Inner Thighs & Glutes', image: '/images/workouts/sumo_squats.jpg', tip: 'Point toes out 45° and drive knees outward as you descend.' },
            { name: 'High Plank Shoulder Taps', sets: '2 sets', target: '30 secs', muscle: 'Anti-Rotation Core', image: '/images/workouts/shoulder_taps.jpg', tip: 'Widen feet slightly and keep hips completely still.' },
            { name: 'Skater Steps (Low Impact)', sets: '2 sets', target: '40 secs', muscle: 'Agility & Glute Medius', image: '/images/workouts/skater_steps.jpg', tip: 'Load your outside hip cleanly without letting the knee cave in.' }
        ]
    },
    {
        id: 'athletic-posterior-chain',
        title: 'Athletic Posterior Chain & Posture',
        category: 'Muscle Strength',
        level: 'Intermediate',
        duration: '20 mins',
        calories: 185,
        coverImage: `${CDN_WORKOUTS}/glute_bridge.jpg`,
        goalMatch: 'gain',
        badge: 'Posture & Power',
        icon: '🏋️',
        description: 'Correct desk posture and build athletic hip-hinge strength across glutes, hamstrings, and upper back.',
        exercises: [
            { name: 'Reverse Lunges', sets: '3 sets', target: '12 reps/leg', muscle: 'Glutes & Quads', image: `${CDN_WORKOUTS}/walking_lunges.jpg`, tip: 'Step straight back, keep 80% weight on the front heel.' },
            { name: 'Single-Leg Glute Bridge', sets: '3 sets', target: '12 reps/side', muscle: 'Glutes & Hamstrings', image: `${CDN_WORKOUTS}/glute_bridge.jpg`, tip: 'Lock pelvis level and squeeze glute for 1 full second at top.' },
            { name: 'Dumbbell / Backpack Rows', sets: '3 sets', target: '12 reps', muscle: 'Upper Back & Lats', image: `${CDN_WORKOUTS}/dumbbell_rows.jpg`, tip: 'Pull elbows toward back pockets; avoid shrugging traps.' },
            { name: 'Superman Back Extensions', sets: '3 sets', target: '12 reps', muscle: 'Erector Spinae', image: '/images/workouts/superman_hold.jpg', tip: 'Lift chest and thighs smoothly while looking down at the mat.' },
            { name: 'Hollow Body Hold', sets: '2 sets', target: '30 secs', muscle: 'Deep Core Bracing', image: `${CDN_WORKOUTS}/dead_bug.jpg`, tip: 'Glue lower back to the floor; bend knees slightly if back arches.' }
        ]
    }
];

// ─── Master Exercise Encyclopedia Library ───────────────────────────────────
const EXERCISE_LIBRARY = [
    { name: 'Jumping Jacks', category: 'Cardio', muscle: 'Cardio & Full Body', burnRate: '8–10 kcal/min', image: `${CDN_WORKOUTS}/jumping_jacks.jpg`, instructions: 'Stand tall with feet together, jump while spreading legs and clapping hands overhead, then return smoothly.', tip: 'Keep a steady rhythm and land softly on the balls of your feet.' },
    { name: 'Bodyweight Squats', category: 'Legs', muscle: 'Quads & Glutes', burnRate: '7–9 kcal/min', image: `${CDN_WORKOUTS}/squats.jpg`, instructions: 'Feet shoulder-width apart, sit hips back as if into a chair until thighs are parallel to ground, push through heels to stand.', tip: 'Keep your chest tall and knees tracking over your toes.' },
    { name: 'Standard Push-Ups', category: 'Chest', muscle: 'Chest & Triceps', burnRate: '6–8 kcal/min', image: `${CDN_WORKOUTS}/push_ups.jpg`, instructions: 'Hands slightly wider than shoulders, lower chest until 2 inches above floor with tight core, press back up.', tip: 'Keep elbows at a 45-degree angle to protect your shoulders.' },
    { name: 'Mountain Climbers', category: 'Core', muscle: 'Abdominals & Cardio', burnRate: '9–11 kcal/min', image: `${CDN_WORKOUTS}/mountain_climbers.jpg`, instructions: 'Start in top push-up plank, rapidly alternate driving knees towards chest in a running motion without piking hips.', tip: 'Maintain a flat plank back without letting hips pike up.' },
    { name: 'Elbow Plank Hold', category: 'Core', muscle: 'Core & Abdominals', burnRate: '4–5 kcal/min', image: `${CDN_WORKOUTS}/plank.jpg`, instructions: 'Rest on forearms and toes, keep body in a rigid straight line from crown of head to heels without sagging.', tip: 'Engage glutes and brace your abs like preparing for a punch.' },
    { name: 'Glute Bridges', category: 'Legs', muscle: 'Glutes & Hamstrings', burnRate: '5–6 kcal/min', image: `${CDN_WORKOUTS}/glute_bridge.jpg`, instructions: 'Lie on back with knees bent and feet flat, lift hips toward ceiling by squeezing glutes, hold at top for 2 seconds.', tip: 'Drive through heels and avoid arching your lower back.' },
    { name: 'Bicycle Crunches', category: 'Core', muscle: 'Obliques & Upper Abs', burnRate: '6–8 kcal/min', image: `${CDN_WORKOUTS}/bicycle_crunches.jpg`, instructions: 'Lie back, alternate touching opposite elbow to knee while extending other leg out straight at 45 degrees.', tip: 'Slow and controlled rotation — elbow to opposite knee.' },
    { name: 'Dumbbell Rows', category: 'Back', muscle: 'Latissimus & Upper Back', burnRate: '6–8 kcal/min', image: `${CDN_WORKOUTS}/dumbbell_rows.jpg`, instructions: 'Hinge at hips with flat back, pull weights toward hip creases while squeezing upper back muscles.', tip: 'Squeeze shoulder blades together at the top of each pull.' },
    { name: 'Russian Twists', category: 'Core', muscle: 'Rotational Core', burnRate: '6–7 kcal/min', image: `${CDN_WORKOUTS}/russian_twists.jpg`, instructions: 'Sit leaning back slightly with feet lifted or resting lightly on heels, rotate torso side-to-side.', tip: 'Rotate your entire ribcage, not just your arms.' },
    { name: 'Walking Lunges', category: 'Legs', muscle: 'Glutes & Quads', burnRate: '7–9 kcal/min', image: `${CDN_WORKOUTS}/walking_lunges.jpg`, instructions: 'Step forward and lower back knee toward floor, push through front heel to step directly into next lunge.', tip: 'Keep front knee stacked directly over ankle.' },
    { name: 'High Knees Sprint', category: 'Cardio', muscle: 'Calves & Hip Flexors', burnRate: '10–12 kcal/min', image: `${CDN_WORKOUTS}/high_knees.jpg`, instructions: 'Jog in place driving knees up to hip level with rapid cadence and energetic arm swings.', tip: 'Drive knees up to waist height with energetic arm swings.' },
    { name: 'Bird Dog Extensions', category: 'Back', muscle: 'Lower Back & Core', burnRate: '3–4 kcal/min', image: `${CDN_WORKOUTS}/bird_dog.jpg`, instructions: 'On hands and knees, reach right arm forward and left leg back simultaneously, hold 2 seconds, switch sides.', tip: 'Extend opposite arm and leg straight out without twisting hips.' },
    { name: 'Side Plank Holds', category: 'Core', muscle: 'Obliques & Lateral Chain', burnRate: '5–6 kcal/min', image: `${CDN_WORKOUTS}/side_plank.jpg`, instructions: 'Lie on side, prop up on forearm, elevate hips forming a straight line from shoulder to ankles.', tip: 'Stack shoulders and hips vertically without rotating forward.' },
    { name: 'Reverse Crunches', category: 'Core', muscle: 'Lower Abdominals', burnRate: '5–6 kcal/min', image: `${CDN_WORKOUTS}/reverse_crunch.jpg`, instructions: 'Lie on back, curl hips and knees toward chest lifting tailbone slightly off floor, lower with control.', tip: 'Initiate the movement from your pelvic tuck, not momentum.' },
    { name: 'Dead Bug Stability', category: 'Core', muscle: 'Deep Transverse Core', burnRate: '4–5 kcal/min', image: `${CDN_WORKOUTS}/dead_bug.jpg`, instructions: 'On back, extend opposite arm and leg straight out while pressing lower spine firmly into floor.', tip: 'Press your lower back firmly into the floor throughout.' },
    { name: 'Surya Namaskar Flow', category: 'Yoga', muscle: 'Full Body Mobility', burnRate: '6–8 kcal/min', image: `${CDN_WORKOUTS}/surya_namaskar.jpg`, instructions: 'Classic 12-step flowing sequence synchronizing breath with gentle back extensions, lunges, and forward folds.', tip: 'Inhale on back extensions, exhale on forward folds with rhythmic breathing.' },
    { name: 'Downward-Facing Dog', category: 'Yoga', muscle: 'Spine & Hamstrings', burnRate: '4–5 kcal/min', image: `${CDN_WORKOUTS}/downward_dog.jpg`, instructions: 'Form an inverted V-shape, pressing palms into floor, extending spine, and reaching heels toward the mat.', tip: 'Push floor away with hands and draw shoulder blades back.' },
    { name: 'Cobra to Child’s Pose', category: 'Yoga', muscle: 'Spine & Hip Flexors', burnRate: '4–5 kcal/min', image: `${CDN_WORKOUTS}/cobra_pose.jpg`, instructions: 'Lie prone, gently lift chest into cobra, then shift hips back onto heels into child’s pose.', tip: 'Gentle spinal decompression, never force the arch.' },
    { name: 'Warrior II Pose', category: 'Yoga', muscle: 'Hips & Balance', burnRate: '5–6 kcal/min', image: `${CDN_WORKOUTS}/warrior_pose.jpg`, instructions: 'Deep lunge with front knee over ankle, arms extended parallel to floor, gaze over front fingertips.', tip: 'Front knee directly over ankle, gaze softly over front fingertips.' },
    { name: 'Tree Pose Balance', category: 'Yoga', muscle: 'Ankles & Focus', burnRate: '3–4 kcal/min', image: `${CDN_WORKOUTS}/tree_pose.jpg`, instructions: 'Stand on one leg, place sole of other foot against inner calf or thigh, bring hands into prayer.', tip: 'Find a steady focal point in front of you and breathe evenly.' },
    { name: 'Burpees', category: 'Cardio', muscle: 'Full Body Conditioning', burnRate: '11–14 kcal/min', image: '/images/workouts/burpees.jpg', instructions: 'Squat down, plant palms on the mat, jump or step feet back into a crisp plank, return feet to hands, and stand tall.', tip: 'Brace your core before kicking back so your lower back never sags.' },
    { name: 'Sumo Squats', category: 'Legs', muscle: 'Inner Thighs & Glutes', burnRate: '7–9 kcal/min', image: '/images/workouts/sumo_squats.jpg', instructions: 'Take a wide stance with toes angled 45° outward, lower hips straight down while keeping chest upright, then drive up.', tip: 'Push knees outward in line with your middle toes and squeeze glutes at the top.' },
    { name: 'Diamond Push-Ups', category: 'Chest', muscle: 'Triceps & Inner Chest', burnRate: '7–9 kcal/min', image: '/images/workouts/diamond_push_ups.jpg', instructions: 'Form a diamond under your chest with thumbs and index fingers, lower with elbows tucked close to ribs, and press up.', tip: 'Keep glutes and quads tight so your body moves as one solid plank.' },
    { name: 'Superman Back Extensions', category: 'Back', muscle: 'Lower Back & Postural Chain', burnRate: '4–5 kcal/min', image: '/images/workouts/superman_hold.jpg', instructions: 'Lie face down with arms overhead, lift chest, arms, and straight legs 2–3 inches off the mat, pause 2 seconds, and lower.', tip: 'Keep your neck neutral by looking straight down at the mat.' },
    { name: 'High Plank Shoulder Taps', category: 'Core', muscle: 'Anti-Rotation Core', burnRate: '5–7 kcal/min', image: '/images/workouts/shoulder_taps.jpg', instructions: 'In a high plank with feet shoulder-width apart, slowly tap one shoulder with the opposite hand without swaying hips.', tip: 'Widen your stance slightly to lock your hips parallel to the floor.' },
    { name: 'Flutter Kicks', category: 'Core', muscle: 'Lower Abs & Hip Flexors', burnRate: '6–8 kcal/min', image: '/images/workouts/flutter_kicks.jpg', instructions: 'Lie flat on your back with hands beside hips, lift straight legs 6 inches off the mat, and alternate crisp controlled kicks.', tip: 'Press your lower back into the mat; raise legs slightly higher if your back arches.' },
    { name: 'Cat-Cow Spine Mobility', category: 'Yoga', muscle: 'Thoracic & Lumbar Spine', burnRate: '3–4 kcal/min', image: '/images/workouts/cat_cow.jpg', instructions: 'On hands and knees, inhale to arch chest forward (Cow), then exhale to tuck tailbone and round spine upward (Cat).', tip: 'Move slowly with your breath—aim for 5 to 6 seconds per full cycle.' },
    { name: 'Skater Steps', category: 'Cardio', muscle: 'Agility & Glute Medius', burnRate: '8–10 kcal/min', image: '/images/workouts/skater_steps.jpg', instructions: 'Step or bound laterally from one foot to the other, sweeping the trailing leg diagonally behind while swinging arms.', tip: 'Stick each landing softly for half a second to build ankle and knee stability.' },
    { name: 'Standing Calf Raises', category: 'Legs', muscle: 'Calves & Ankle Stability', burnRate: '4–5 kcal/min', image: '/images/workouts/calf_raises.jpg', instructions: 'Stand tall with feet hip-width apart, press through the balls of both feet to lift heels high, pause 1 second, and lower.', tip: 'Control the lowering phase for 2 seconds to strengthen Achilles tendons.' },
    { name: 'Chair Pose (Utkatasana)', category: 'Yoga', muscle: 'Quads, Glutes & Posture', burnRate: '5–7 kcal/min', image: '/images/workouts/chair_pose.jpg', instructions: 'Stand with feet hip-width apart, sit hips back into an imaginary chair, and reach arms straight overhead beside your ears.', tip: 'Keep your weight in your heels and draw shoulders away from your ears.' }
];

const DEFAULT_CUSTOM_ROUTINES = [
    {
        id: 'custom-daily-core',
        title: 'My Daily Core & Mobility Booster',
        category: 'Core',
        level: 'Personalized',
        duration: '14 mins',
        calories: 150,
        coverImage: `${CDN_WORKOUTS}/plank.jpg`,
        badge: 'Custom Routine',
        icon: '⚡',
        description: 'A customized quick circuit for core stamina, spinal decompression, and everyday posture support.',
        isCustom: true,
        exercises: [
            { name: 'Jumping Jacks', sets: '2 sets', target: '30 secs', muscle: 'Cardio Warmup', image: `${CDN_WORKOUTS}/jumping_jacks.jpg`, tip: 'Light, springy jumps to warm up the joints.' },
            { name: 'Bodyweight Squats', sets: '3 sets', target: '12 reps', muscle: 'Quads & Glutes', image: `${CDN_WORKOUTS}/squats.jpg`, tip: 'Keep chest high and heels pinned to the floor.' },
            { name: 'Elbow Plank Hold', sets: '3 sets', target: '40 secs', muscle: 'Core Stability', image: `${CDN_WORKOUTS}/plank.jpg`, tip: 'Brace abdominals firmly and breathe steadily.' },
            { name: 'Cobra to Child’s Pose', sets: '2 sets', target: '1 min', muscle: 'Spine Relief', image: `${CDN_WORKOUTS}/cobra_pose.jpg`, tip: 'Relax your lower back and decompress your spine.' }
        ]
    }
];

// ─── Target Duration Parser & Timer Formatter ───────────────────────────────
function parseSeconds(target) {
    if (!target) return 30;
    const s = String(target).toLowerCase();
    if (s.includes('min')) {
        const m = s.match(/(\d+)\s*min/);
        if (m) return parseInt(m[1], 10) * 60;
    }
    if (s.includes('sec')) {
        const m = s.match(/(\d+)\s*sec/);
        if (m) return parseInt(m[1], 10);
    }
    if (s.includes('rep') || s.includes('twist') || s.includes('hold') || s.includes('round')) {
        const m = s.match(/(\d+)/);
        if (m) {
            const v = parseInt(m[1], 10);
            return Math.min(Math.max(Math.round(v * 2.5), 25), 60);
        }
    }
    return 30;
}

function formatClock(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.max(0, seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

// ─── Interactive Guided Workout Player Modal ────────────────────────────────
function WorkoutPlayerModal({ routine, onClose, onComplete, isLogging, onViewLogs }) {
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
                speakCoachCue('Workout complete! Great job today.');
            }
        }
        onCompleteRef.current?.(routine);
    }, [isMuted, isVoiceCoach, routine]);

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
                speakCoachCue(`Next up: ${targetEx?.name}. ${targetEx?.target || ''}.`);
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
                    speakCoachCue(String(exerciseSeconds), 1.25);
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
                    speakCoachCue(upcoming ? `Rest 15 seconds. Next up: ${upcoming}.` : 'Rest 15 seconds.');
                }
            }
        } else {
            triggerCompletion();
        }
    }, [phase, isPaused, exerciseSeconds, isLast, isMuted, isVoiceCoach, stepIndex, exercises, triggerCompletion]);

    // Rest Countdown Timer (1:1 synced with 3-2-1 voice & beeps)
    useEffect(() => {
        if (phase !== 'rest' || isPaused) return;

        if (restSeconds > 0) {
            if (restSeconds <= 3 && !isMuted) {
                playTimerBeep(480, 0.08, 'sine');
                if (isVoiceCoach) {
                    speakCoachCue(String(restSeconds), 1.25);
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
    }, [phase, isPaused, restSeconds, stepIndex, exercises, isMuted, isVoiceCoach]);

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
function CustomRoutineModal({ isOpen, onClose, onSave, editRoutine = null }) {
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
            <div className="bg-white dark:bg-[#0d2118] max-w-xl w-full h-[100dvh] sm:h-auto p-0 overflow-hidden flex flex-col sm:max-h-[92vh] border-0 sm:border sm:border-slate-200/50 dark:sm:border-white/10 shadow-2xl rounded-none sm:rounded-3xl my-0 sm:my-auto">

                {/* Header */}
                <div className="px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between border-b border-slate-100 dark:border-white/10 bg-slate-50/70 dark:bg-emerald-950/40">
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
                    <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 space-y-3">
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
function ExerciseDetailModal({ exercise, onClose, onStartQuickWorkout }) {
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
        queryKey: ['summary'],
        queryFn: () => api.get('/report/summary').then(res => res.data).catch(() => null),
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
            queryClient.invalidateQueries({ queryKey: ['summary'] });
            queryClient.invalidateQueries({ queryKey: ['tokens'] });
            queryClient.invalidateQueries({ queryKey: ['profile'] });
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
                <WorkoutPlayerModal
                    key={activeWorkout.id || activeWorkout.title || 'active-workout-player'}
                    routine={activeWorkout}
                    onClose={() => setActiveWorkout(null)}
                    onComplete={(r) => logWorkoutMutation.mutate(r)}
                    isLogging={logWorkoutMutation.isPending}
                    onViewLogs={() => setActiveTab('activity')}
                />
            )}

            {/* Custom Routine Builder Modal */}
            <CustomRoutineModal
                isOpen={isBuilderOpen}
                onClose={() => {
                    setIsBuilderOpen(false);
                    setEditingRoutine(null);
                }}
                onSave={handleSaveRoutine}
                editRoutine={editingRoutine}
            />

            {/* Exercise Detail Modal */}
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
                <div className="rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] py-3.5 px-4 sm:px-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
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
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 bg-[#EEF5F1] dark:bg-[#0E1B16] rounded-2xl border border-[#DCE8E1] dark:border-[#1B332A] w-full">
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
                                className={`min-h-[40px] px-3 py-2 rounded-xl text-xs transition-all flex items-center justify-center truncate ${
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
                    {/* Category Filter Dropdown & Search */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="w-full sm:w-56">
                            <CustomSelect
                                value={selectedCategory}
                                onChange={(val) => setSelectedCategory(val)}
                                options={WORKOUT_CATEGORIES}
                                size="sm"
                                placeholder="All categories"
                            />
                        </div>

                        <div className="relative w-full sm:w-64">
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
                    {recommendedRoutine && selectedCategory === 'all' && !debouncedSearch && (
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
                    {/* Search and Category filters */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="w-full sm:w-72">
                            <CustomSelect
                                value={selectedCategory}
                                onChange={(val) => setSelectedCategory(val)}
                                options={WORKOUT_CATEGORIES}
                                size="sm"
                                placeholder="Filter by category..."
                            />
                        </div>

                        <div className="relative w-full sm:w-64">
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
