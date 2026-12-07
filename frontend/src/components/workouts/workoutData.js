// ─── Native Web Audio Tone Generator (Reused context for mobile stability) ──
export function playTimerBeep(freq = 520, duration = 0.12, type = 'sine') {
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

// ─── Hands-Free Web Speech Voice Coach (Female & Male) ────────────────────
const COACH_VOICE_KEY = 'metrivita_coach_voice_gender';

export function getCoachVoiceGender() {
    try {
        const saved = localStorage.getItem(COACH_VOICE_KEY);
        return saved === 'male' ? 'male' : 'female';
    } catch {
        return 'female';
    }
}

export function setCoachVoiceGender(gender) {
    const normalized = gender === 'male' ? 'male' : 'female';
    try {
        localStorage.setItem(COACH_VOICE_KEY, normalized);
    } catch (_) { }
    return normalized;
}

let cachedVoices = [];
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const refreshVoices = () => {
        const list = window.speechSynthesis.getVoices?.() || [];
        if (list.length > 0) cachedVoices = list;
    };
    refreshVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
}

export function warmCoachVoices() {
    try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            const list = window.speechSynthesis.getVoices?.() || [];
            if (list.length > 0) cachedVoices = list;
        }
    } catch (_) { }
}

function pickSpeechVoice(voices, gender) {
    if (!Array.isArray(voices) || voices.length === 0) return null;

    const femaleHints = [
        'female', 'zira', 'samantha', 'victoria', 'karen', 'moira', 'tessa',
        'veena', 'neerja', 'heera', 'priya', 'aditi', 'raveena', 'kalpana',
        'aria', 'jenny', 'sonia', 'libby', 'hazel', 'susan', 'natasha',
        'fiona', 'ellen', 'monica', 'lekha', 'google uk english female',
        'google us english', '-ena', '-enc', '-gba', '-gbc', '-sfg', '-tpf', '-aua', '-auc'
    ];
    const maleHints = [
        'male', 'david', 'mark', 'george', 'daniel', 'rishi', 'prabhat',
        'ravi', 'hemant', 'ryan', 'guy', 'christopher', 'eric', 'alex',
        'fred', 'oliver', 'arthur', 'aaron', 'thomas', 'james', 'william',
        'google uk english male', '-ene', '-end', '-gbb', '-gbd', '-iom', '-iol', '-tpd', '-aub', '-aud'
    ];

    const isFemale = (v) => {
        const hay = `${v.name || ''} ${v.voiceURI || ''}`.toLowerCase();
        return femaleHints.some((h) => hay.includes(h));
    };
    const isMale = (v) => {
        const hay = `${v.name || ''} ${v.voiceURI || ''}`.toLowerCase();
        return maleHints.some((h) => hay.includes(h));
    };

    const englishVoices = voices.filter((v) => (v.lang || '').toLowerCase().startsWith('en'));
    const pool = englishVoices.length > 0 ? englishVoices : voices;

    if (gender === 'male') {
        // 1. Prefer Indian English male voice if installed
        const inMale = pool.find((v) => (v.lang || '').toLowerCase().includes('in') && isMale(v) && !isFemale(v));
        if (inMale) return inMale;

        // 2. Otherwise pick ANY English explicit male voice (e.g. Google UK English Male, David, Daniel)
        const anyMale = pool.find((v) => isMale(v) && !isFemale(v));
        if (anyMale) return anyMale;

        // 3. Never fall back to a generic en-IN/en-US default voice (which is usually female);
        //    if multiple voices exist, pick one from the opposite end of the female pick.
        if (pool.length > 1) {
            const reversed = [...pool].reverse();
            const alt = reversed.find((v) => !isFemale(v));
            if (alt) return alt;
        }
        return pool[0] || null;
    }

    const inFemale = pool.find((v) => (v.lang || '').toLowerCase().includes('in') && isFemale(v) && !isMale(v));
    if (inFemale) return inFemale;

    const anyFemale = pool.find((v) => isFemale(v) && !isMale(v));
    if (anyFemale) return anyFemale;

    return pool[0] || null;
}

export function speakCoachCue(text, rate = 1.05, genderOverride = null) {
    try {
        if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
        const gender = genderOverride || getCoachVoiceGender();
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'en-IN';
        utterance.rate = gender === 'male' ? rate * 0.92 : rate;
        utterance.volume = 0.95;

        const liveVoices = window.speechSynthesis.getVoices?.() || [];
        const voices = liveVoices.length > 0 ? liveVoices : cachedVoices;
        const chosenVoice = pickSpeechVoice(voices, gender);
        if (chosenVoice) {
            utterance.voice = chosenVoice;
            if (chosenVoice.lang) utterance.lang = chosenVoice.lang;
        }

        // Strong pitch contrast so Male sounds noticeably deeper even if OS only has 1 voice
        utterance.pitch = gender === 'male' ? 0.45 : 1.18;
        window.speechSynthesis.speak(utterance);
    } catch (_) { }
}

export function stopCoachSpeech() {
    try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            window.speechSynthesis.cancel();
        }
    } catch (_) { }
}

// ─── Cloudinary CDN Asset Base ───────────────────────────────────────────────
export const CDN_WORKOUTS = 'https://res.cloudinary.com/dtmny71xd/image/upload/f_auto,q_auto/diet-planner/workouts';

// ─── Master Workout Routines ────────────────────────────────────────────────
export const ROUTINES = [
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
            { name: 'Cat-Cow Spine Mobility', sets: '1 set', target: '45 secs', muscle: 'Thoracic Spine', image: '/images/workouts/cat_cow.webp', tip: 'Inhale as belly drops, exhale as you round your upper back.' },
            { name: 'Jumping Jacks', sets: '2 sets', target: '40 secs', muscle: 'Cardio Warmup', image: `${CDN_WORKOUTS}/jumping_jacks.jpg`, tip: 'Soft knees, rhythmic nasal-to-mouth breathing.' },
            { name: 'Sumo Squats', sets: '2 sets', target: '15 reps', muscle: 'Inner Thighs & Glutes', image: '/images/workouts/sumo_squats.webp', tip: 'Point toes out 45° and drive knees outward as you descend.' },
            { name: 'High Plank Shoulder Taps', sets: '2 sets', target: '30 secs', muscle: 'Anti-Rotation Core', image: '/images/workouts/shoulder_taps.webp', tip: 'Widen feet slightly and keep hips completely still.' },
            { name: 'Skater Steps (Low Impact)', sets: '2 sets', target: '40 secs', muscle: 'Agility & Glute Medius', image: '/images/workouts/skater_steps.webp', tip: 'Load your outside hip cleanly without letting the knee cave in.' }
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
        icon: 'ðŸ‹ï¸',
        description: 'Correct desk posture and build athletic hip-hinge strength across glutes, hamstrings, and upper back.',
        exercises: [
            { name: 'Reverse Lunges', sets: '3 sets', target: '12 reps/leg', muscle: 'Glutes & Quads', image: `${CDN_WORKOUTS}/walking_lunges.jpg`, tip: 'Step straight back, keep 80% weight on the front heel.' },
            { name: 'Single-Leg Glute Bridge', sets: '3 sets', target: '12 reps/side', muscle: 'Glutes & Hamstrings', image: `${CDN_WORKOUTS}/glute_bridge.jpg`, tip: 'Lock pelvis level and squeeze glute for 1 full second at top.' },
            { name: 'Dumbbell / Backpack Rows', sets: '3 sets', target: '12 reps', muscle: 'Upper Back & Lats', image: `${CDN_WORKOUTS}/dumbbell_rows.jpg`, tip: 'Pull elbows toward back pockets; avoid shrugging traps.' },
            { name: 'Superman Back Extensions', sets: '3 sets', target: '12 reps', muscle: 'Erector Spinae', image: '/images/workouts/superman_hold.webp', tip: 'Lift chest and thighs smoothly while looking down at the mat.' },
            { name: 'Hollow Body Hold', sets: '2 sets', target: '30 secs', muscle: 'Deep Core Bracing', image: `${CDN_WORKOUTS}/dead_bug.jpg`, tip: 'Glue lower back to the floor; bend knees slightly if back arches.' }
        ]
    }
];

// ─── Master Exercise Encyclopedia Library ───────────────────────────────────
export const EXERCISE_LIBRARY = [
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
    { name: 'Burpees', category: 'Cardio', muscle: 'Full Body Conditioning', burnRate: '11–14 kcal/min', image: '/images/workouts/burpees.webp', instructions: 'Squat down, plant palms on the mat, jump or step feet back into a crisp plank, return feet to hands, and stand tall.', tip: 'Brace your core before kicking back so your lower back never sags.' },
    { name: 'Sumo Squats', category: 'Legs', muscle: 'Inner Thighs & Glutes', burnRate: '7–9 kcal/min', image: '/images/workouts/sumo_squats.webp', instructions: 'Take a wide stance with toes angled 45° outward, lower hips straight down while keeping chest upright, then drive up.', tip: 'Push knees outward in line with your middle toes and squeeze glutes at the top.' },
    { name: 'Diamond Push-Ups', category: 'Chest', muscle: 'Triceps & Inner Chest', burnRate: '7–9 kcal/min', image: '/images/workouts/diamond_push_ups.webp', instructions: 'Form a diamond under your chest with thumbs and index fingers, lower with elbows tucked close to ribs, and press up.', tip: 'Keep glutes and quads tight so your body moves as one solid plank.' },
    { name: 'Superman Back Extensions', category: 'Back', muscle: 'Lower Back & Postural Chain', burnRate: '4–5 kcal/min', image: '/images/workouts/superman_hold.webp', instructions: 'Lie face down with arms overhead, lift chest, arms, and straight legs 2–3 inches off the mat, pause 2 seconds, and lower.', tip: 'Keep your neck neutral by looking straight down at the mat.' },
    { name: 'High Plank Shoulder Taps', category: 'Core', muscle: 'Anti-Rotation Core', burnRate: '5–7 kcal/min', image: '/images/workouts/shoulder_taps.webp', instructions: 'In a high plank with feet shoulder-width apart, slowly tap one shoulder with the opposite hand without swaying hips.', tip: 'Widen your stance slightly to lock your hips parallel to the floor.' },
    { name: 'Flutter Kicks', category: 'Core', muscle: 'Lower Abs & Hip Flexors', burnRate: '6–8 kcal/min', image: '/images/workouts/flutter_kicks.webp', instructions: 'Lie flat on your back with hands beside hips, lift straight legs 6 inches off the mat, and alternate crisp controlled kicks.', tip: 'Press your lower back into the mat; raise legs slightly higher if your back arches.' },
    { name: 'Cat-Cow Spine Mobility', category: 'Yoga', muscle: 'Thoracic & Lumbar Spine', burnRate: '3–4 kcal/min', image: '/images/workouts/cat_cow.webp', instructions: 'On hands and knees, inhale to arch chest forward (Cow), then exhale to tuck tailbone and round spine upward (Cat).', tip: 'Move slowly with your breath—aim for 5 to 6 seconds per full cycle.' },
    { name: 'Skater Steps', category: 'Cardio', muscle: 'Agility & Glute Medius', burnRate: '8–10 kcal/min', image: '/images/workouts/skater_steps.webp', instructions: 'Step or bound laterally from one foot to the other, sweeping the trailing leg diagonally behind while swinging arms.', tip: 'Stick each landing softly for half a second to build ankle and knee stability.' },
    { name: 'Standing Calf Raises', category: 'Legs', muscle: 'Calves & Ankle Stability', burnRate: '4–5 kcal/min', image: '/images/workouts/calf_raises.webp', instructions: 'Stand tall with feet hip-width apart, press through the balls of both feet to lift heels high, pause 1 second, and lower.', tip: 'Control the lowering phase for 2 seconds to strengthen Achilles tendons.' },
    { name: 'Chair Pose (Utkatasana)', category: 'Yoga', muscle: 'Quads, Glutes & Posture', burnRate: '5–7 kcal/min', image: '/images/workouts/chair_pose.webp', instructions: 'Stand with feet hip-width apart, sit hips back into an imaginary chair, and reach arms straight overhead beside your ears.', tip: 'Keep your weight in your heels and draw shoulders away from your ears.' }
];

export const DEFAULT_CUSTOM_ROUTINES = [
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
export function parseSeconds(target) {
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

export function formatClock(seconds) {
    const safe = Math.max(0, seconds);
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}
