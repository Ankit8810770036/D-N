import { useEffect, useState, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import api from '../services/api'
import toast from 'react-hot-toast'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../context/AuthContext'
import { Camera, Trash2, User as UserIcon, Lock, Bell, Clock, Download, FileText, ShieldCheck, Eye, EyeOff, X, Check, Plus } from 'lucide-react'
import CustomSelect from '../components/CustomSelect'
import DeveloperBadge from '../components/DeveloperBadge'
import { syncProfileChange } from '../utils/realtimeSync'
import { getPushPermission, isPushSupported, sendTestPush, subscribeToPush, unsubscribeFromPush } from '../utils/pushNotifications'

const activityLevels = [
    { value: 'sedentary', label: 'Sedentary', desc: 'Little or no exercise' },
    { value: 'light', label: 'Light', desc: '1-3 days/week' },
    { value: 'moderate', label: 'Moderate', desc: '3-5 days/week' },
    { value: 'active', label: 'Active', desc: '6-7 days/week' },
    { value: 'very_active', label: 'Very Active', desc: 'Hard daily' },
]

const diseases = ['diabetes', 'hypertension', 'thyroid', 'heart_disease', 'pcod']
const allergyOpts = ['gluten', 'dairy', 'nuts', 'eggs', 'soy', 'shellfish']

export default function Profile() {
    const { user: authUser, setUser, isPremium } = useAuth()
    const queryClient = useQueryClient()
    const navigate = useNavigate()
    const fileInputRef = useRef(null)
    const [form, setForm] = useState({
        age: '', gender: 'male', height_cm: '', weight_kg: '', target_weight_kg: '', waist_cm: '',
        goal: 'maintain', weekly_pace: '0.5', activity_level: 'sedentary', sleep_hours: '',
        diseases: [], allergies: [], disliked_foods: [], food_preference: 'veg',
        meals_per_day: 4, regional_preference: 'all',
    })
    const [heightUnit, setHeightUnit] = useState('cm')
    const [customDisease, setCustomDisease] = useState('')
    const [customAllergy, setCustomAllergy] = useState('')
    const [loading, setLoading] = useState(false)
    const [photoLoading, setPhotoLoading] = useState(false)
    const [imgError, setImgError] = useState(false)

    // Account & Safety Controls state
    const [passwordForm, setPasswordForm] = useState({
        current_password: '',
        password: '',
        password_confirmation: '',
    })
    const [passwordLoading, setPasswordLoading] = useState(false)
    const [showPasswords, setShowPasswords] = useState({ current: false, next: false, confirm: false })
    const [exportingPdf, setExportingPdf] = useState(false)
    const [showSafetyModal, setShowSafetyModal] = useState(false)
    const DEFAULT_REMINDER_SCHEDULE = {
        breakfast_time: '08:30',
        lunch_time: '13:00',
        dinner_time: '20:00',
        workout_time: '18:00',
        hydration_interval_mins: 120,
    }
    const remindersKey = `metrivita_reminders_${authUser?.id || 'guest'}`
    const [reminders, setReminders] = useState(() => {
        try {
            const saved = localStorage.getItem(`metrivita_reminders_${authUser?.id || 'guest'}`)
            if (saved) {
                const parsed = JSON.parse(saved)
                return { meal: Boolean(parsed.meal), hydration: Boolean(parsed.hydration), workout: Boolean(parsed.workout) }
            }
            return { meal: true, hydration: true, workout: false }
        } catch {
            return { meal: true, hydration: true, workout: false }
        }
    })
    const [reminderSchedule, setReminderSchedule] = useState(() => {
        try {
            const saved = localStorage.getItem(`metrivita_reminders_${authUser?.id || 'guest'}`)
            const parsed = saved ? JSON.parse(saved) : null
            return { ...DEFAULT_REMINDER_SCHEDULE, ...(parsed?.schedule || {}) }
        } catch {
            return DEFAULT_REMINDER_SCHEDULE
        }
    })
    const [showScheduleEditor, setShowScheduleEditor] = useState(false)
    const [pushPermission, setPushPermission] = useState(() => getPushPermission())
    const [pushBusy, setPushBusy] = useState(false)

    useEffect(() => {
        const serverPrefs = authUser?.profile?.reminder_preferences
        if (serverPrefs && typeof serverPrefs === 'object') {
            const normalized = {
                meal: Boolean(serverPrefs.meal),
                hydration: Boolean(serverPrefs.hydration),
                workout: Boolean(serverPrefs.workout),
            }
            const nextSchedule = { ...DEFAULT_REMINDER_SCHEDULE, ...(serverPrefs.schedule || {}) }
            setReminders(normalized)
            setReminderSchedule(nextSchedule)
            try {
                localStorage.setItem(remindersKey, JSON.stringify({ ...normalized, schedule: nextSchedule }))
            } catch { /* ignore */ }
        }
    }, [authUser?.profile?.reminder_preferences, remindersKey])

    const toggleReminder = async (key) => {
        const next = { ...reminders, [key]: !reminders[key] }
        setReminders(next)
        try {
            localStorage.setItem(remindersKey, JSON.stringify({ ...next, schedule: reminderSchedule }))
        } catch { /* ignore */ }

        setPushBusy(true)
        try {
            await api.put('/reminders/preferences', { ...next, schedule: reminderSchedule })
            const anyEnabled = next.meal || next.hydration || next.workout

            if (next[key] && isPushSupported()) {
                const subRes = await subscribeToPush()
                setPushPermission(getPushPermission())
                if (subRes.ok) {
                    toast.success('Reminder saved & phone push enabled')
                } else if (subRes.reason === 'denied') {
                    toast.error('Notifications blocked in browser settings')
                } else {
                    toast.success('Reminder preference saved')
                }
            } else if (!anyEnabled && isPushSupported()) {
                await unsubscribeFromPush()
                toast.success('All reminders turned off')
            } else {
                toast.success('Reminder preference saved')
            }
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to update reminder preference')
        } finally {
            setPushBusy(false)
        }
    }

    const handleSaveSchedule = async (e) => {
        e.preventDefault()
        setPushBusy(true)
        const normalizedSchedule = {
            breakfast_time: String(reminderSchedule.breakfast_time || '08:30').slice(0, 5),
            lunch_time: String(reminderSchedule.lunch_time || '13:00').slice(0, 5),
            dinner_time: String(reminderSchedule.dinner_time || '20:00').slice(0, 5),
            workout_time: String(reminderSchedule.workout_time || '18:00').slice(0, 5),
            hydration_interval_mins: Number(reminderSchedule.hydration_interval_mins || 120),
        }
        try {
            await api.put('/reminders/preferences', {
                meal: Boolean(reminders.meal),
                hydration: Boolean(reminders.hydration),
                workout: Boolean(reminders.workout),
                schedule: normalizedSchedule,
            })
            setReminderSchedule(normalizedSchedule)
            try {
                localStorage.setItem(remindersKey, JSON.stringify({ ...reminders, schedule: normalizedSchedule }))
            } catch { /* ignore */ }
            toast.success('Reminder times updated')
            setShowScheduleEditor(false)
        } catch (err) {
            const firstValidationErr = err.response?.data?.errors
                ? Object.values(err.response.data.errors).flat()[0]
                : null
            toast.error(firstValidationErr || err.response?.data?.message || 'Failed to save reminder times')
        } finally {
            setPushBusy(false)
        }
    }

    const handleSendTestReminder = async () => {
        setPushBusy(true)
        try {
            if (isPushSupported()) {
                const subRes = await subscribeToPush()
                setPushPermission(getPushPermission())
                if (!subRes.ok) {
                    toast.error(
                        subRes.reason === 'denied'
                            ? 'Please allow notifications in your browser/phone settings first'
                            : 'Browser push is not supported on this device'
                    )
                    return
                }
            }
            const res = await sendTestPush()
            toast.success(res.message || 'Test push notification sent!')
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to send test notification')
        } finally {
            setPushBusy(false)
        }
    }

    const handleChangePassword = async (e) => {
        e.preventDefault()
        if (passwordForm.password !== passwordForm.password_confirmation) {
            toast.error('New passwords do not match.')
            return
        }
        setPasswordLoading(true)
        try {
            const { data } = await api.post('/change-password', passwordForm)
            toast.success(data?.message || 'Password updated successfully.')
            setPasswordForm({ current_password: '', password: '', password_confirmation: '' })
        } catch (err) {
            const errors = err.response?.data?.errors
            toast.error(errors ? Object.values(errors).flat()[0] : (err.response?.data?.message || 'Could not update password.'))
        } finally {
            setPasswordLoading(false)
        }
    }

    const handleExportJson = () => {
        const payload = {
            exported_at: new Date().toISOString(),
            user: {
                name: authUser?.name,
                email: authUser?.email,
                role: authUser?.role,
            },
            profile: form,
            metrics: liveMetrics || profile?.metrics || null,
            summary: summary?.stats || null,
        }
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `metrivita-health-data-${localToday}.json`
        document.body.appendChild(a)
        a.click()
        a.remove()
        URL.revokeObjectURL(url)
        toast.success('Health data exported as JSON')
    }

    const handleExportPdf = async () => {
        setExportingPdf(true)
        try {
            const res = await api.get(`/report/pdf?date=${localToday}`, { responseType: 'blob' })
            const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
            const a = document.createElement('a')
            a.href = url
            a.download = `health-report-${localToday}.pdf`
            document.body.appendChild(a)
            a.click()
            a.remove()
            URL.revokeObjectURL(url)
            toast.success('PDF health report downloaded')
        } catch {
            toast.error('Could not generate PDF report right now.')
        } finally {
            setExportingPdf(false)
        }
    }

    useEffect(() => {
        if (!showSafetyModal) return
        const prevBodyOverflow = document.body.style.overflow
        const prevHtmlOverflow = document.documentElement.style.overflow
        document.body.style.overflow = 'hidden'
        document.documentElement.style.overflow = 'hidden'
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setShowSafetyModal(false)
        }
        window.addEventListener('keydown', onKeyDown)
        return () => {
            document.body.style.overflow = prevBodyOverflow
            document.documentElement.style.overflow = prevHtmlOverflow
            window.removeEventListener('keydown', onKeyDown)
        }
    }, [showSafetyModal])

    // Resolve full image URL across mobile, local, and deployed endpoints
    const resolvePhotoUrl = (rawUrl) => {
        if (!rawUrl) return null
        if (rawUrl.startsWith('data:image') || rawUrl.includes('ui-avatars.com')) return rawUrl

        // Rewrite any plain http://.../storage/... URL to relative /storage/... so HTTPS proxy serves it
        const storageIdx = rawUrl.indexOf('/storage/')
        if (rawUrl.startsWith('http://') && storageIdx !== -1) {
            return rawUrl.slice(storageIdx)
        }

        // If pointing to localhost/127.0.0.1 on a deployed site or mobile device, point to live API host
        if (rawUrl.startsWith('http://localhost') || rawUrl.startsWith('http://127.0.0.1')) {
            const apiBase = import.meta.env.VITE_API_BASE_URL || '/api'
            const hostOrigin = apiBase === '/api' ? '' : apiBase.replace(/\/api\/?$/, '')
            const relativePath = rawUrl.replace(/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/, '')
            return `${hostOrigin}${relativePath}`
        }

        // If relative /storage path
        if (rawUrl.startsWith('/storage')) {
            const apiBase = import.meta.env.VITE_API_BASE_URL || '/api'
            const hostOrigin = apiBase === '/api' ? '' : apiBase.replace(/\/api\/?$/, '')
            return `${hostOrigin}${rawUrl}`
        }

        return rawUrl
    }

    // Calculate local today's date correctly to prevent timezone drift
    const localToday = useMemo(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0], []);

    // Load existing profile via React Query cache
    const { data: profile } = useQuery({
        queryKey: ['profile', authUser?.id],
        enabled: !!authUser?.id,
        queryFn: async () => {
            const { data } = await api.get(`/profile?date=${localToday}`)
            return data
        },
        staleTime: 60 * 1000,
    })

    const { data: summary } = useQuery({
        queryKey: ['summary', authUser?.id],
        enabled: !!authUser?.id,
        queryFn: async () => {
            const { data } = await api.get(`/report/summary?date=${localToday}`)
            return data
        },
        staleTime: 30 * 1000,
    })

    useEffect(() => {
        if (profile) {
            const p = profile.profile || profile
            setForm({
                age: p.age ?? '',
                gender: p.gender ?? 'male',
                height_cm: p.height_cm ?? '',
                weight_kg: p.weight_kg ?? '',
                target_weight_kg: p.target_weight_kg ?? '',
                waist_cm: p.waist_cm ?? '',
                goal: p.goal ?? 'maintain',
                weekly_pace: p.weekly_pace ?? '0.5',
                activity_level: p.activity_level ?? 'sedentary',
                sleep_hours: p.sleep_hours ?? '',
                diseases: p.diseases ?? [],
                allergies: p.allergies ?? [],
                disliked_foods: p.disliked_foods ?? [],
                food_preference: p.food_preference ?? 'veg',
                meals_per_day: p.meals_per_day ?? 4,
                regional_preference: p.regional_preference ?? 'all',
            })
        }
    }, [profile])

    const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
    const toggle = (key, val) => setForm(f => {
        const exists = f[key].includes(val)
        if (!exists && f[key].length >= 15) {
            toast.error('Maximum 15 entries allowed.')
            return f
        }
        return { ...f, [key]: exists ? f[key].filter(x => x !== val) : [...f[key], val] }
    })

    const addCustomEntry = (key, rawVal, clearFn) => {
        const cleaned = String(rawVal || '').trim().replace(/\s+/g, ' ')
        if (cleaned.length < 2) {
            toast.error('Please enter at least 2 characters.')
            return
        }
        if (form[key].length >= 15) {
            toast.error('Maximum 15 entries allowed.')
            return
        }
        const duplicate = form[key].some(item => item.toLowerCase() === cleaned.toLowerCase())
        if (duplicate) {
            toast('Already added.', { icon: 'ℹ️' })
            clearFn('')
            return
        }
        setForm(f => ({ ...f, [key]: [...f[key], cleaned] }))
        clearFn('')
    }

    const heightFeetInches = useMemo(() => {
        const cm = parseFloat(form.height_cm)
        if (!cm || cm <= 0) return { ft: '', inch: '' }
        const totalInches = Math.round(cm / 2.54)
        return { ft: Math.floor(totalInches / 12), inch: totalInches % 12 }
    }, [form.height_cm])

    const handleFeetInchChange = (nextFt, nextIn) => {
        const ft = parseInt(nextFt || 0, 10)
        const inch = parseInt(nextIn || 0, 10)
        if (!ft && !inch) {
            set('height_cm', '')
            return
        }
        set('height_cm', Math.round(((ft * 12) + inch) * 2.54))
    }

    const liveMetrics = useMemo(() => {
        const age = parseFloat(form.age)
        const h = parseFloat(form.height_cm)
        const w = parseFloat(form.weight_kg)
        if (!age || !h || !w || h < 50 || w < 10) return null

        const hm = h / 100
        const bmi = +(w / (hm * hm)).toFixed(2)
        const bmiLabel = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese'

        const bmrBase = (10 * w) + (6.25 * h) - (5 * age)
        const bmr = +((form.gender === 'female' ? bmrBase - 161 : bmrBase + 5)).toFixed(2)

        const multMap = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9 }
        const tdee = +(bmr * (multMap[form.activity_level] || 1.2)).toFixed(2)

        const floor = form.gender === 'female' ? 1200 : 1500
        let target = Math.round(Math.max(floor, tdee))
        if (form.goal === 'lose') {
            const delta = form.weekly_pace === '0.25' ? 275 : (form.weekly_pace === '0.75' ? 700 : 500)
            target = Math.round(Math.max(floor, tdee - delta))
        } else if (form.goal === 'gain') {
            const delta = form.weekly_pace === '0.25' ? 250 : (form.weekly_pace === '0.75' ? 550 : 400)
            target = Math.round(tdee + delta)
        }

        const water = +(w * 0.033).toFixed(2)
        return { bmi, bmiLabel, bmr, tdee, target, water }
    }, [form.age, form.height_cm, form.weight_kg, form.gender, form.activity_level, form.goal, form.weekly_pace])

    async function handlePhotoUpload(e) {
        const file = e.target.files?.[0]
        if (!file) return

        if (!file.type.startsWith('image/')) {
            toast.error('Please select a valid image file (JPEG, PNG, WebP).')
            return
        }

        if (file.size > 5 * 1024 * 1024) {
            toast.error('Image size must be under 5 MB.')
            return
        }

        const formData = new FormData()
        formData.append('photo', file)

        setPhotoLoading(true)
        setImgError(false)
        try {
            const { data } = await api.post('/profile/photo', formData)
            const updatedUser = data.user || { ...authUser, profile_photo_url: data.profile_photo_url }
            setUser(updatedUser)
            localStorage.setItem('user', JSON.stringify(updatedUser))
            toast.success('Profile photo updated! 📸')
        } catch (err) {
            const errors = err.response?.data?.errors
            const msg = errors ? Object.values(errors).flat()[0] : (err.response?.data?.message || 'Failed to upload profile photo.')
            toast.error(msg)
        } finally {
            setPhotoLoading(false)
            if (fileInputRef.current) fileInputRef.current.value = ''
        }
    }

    async function handlePhotoDelete() {
        setPhotoLoading(true)
        setImgError(false)
        try {
            const { data } = await api.delete('/profile/photo')
            const updatedUser = data.user || { ...authUser, profile_photo_url: data.profile_photo_url, profile_photo_path: null }
            setUser(updatedUser)
            localStorage.setItem('user', JSON.stringify(updatedUser))
            toast.success('Profile photo removed.')
        } catch (err) {
            toast.error('Failed to remove photo.')
        } finally {
            setPhotoLoading(false)
        }
    }

    async function handleSubmit(e) {
        e.preventDefault()
        setLoading(true)
        try {
            await api.put('/profile/update', form)
            syncProfileChange(queryClient)

            // Sync AuthContext so navbar/sidebar reflect any name or role changes immediately
            const { data: freshUser } = await api.get('/me')
            setUser(freshUser)
            localStorage.setItem('user', JSON.stringify(freshUser))

            toast.success('Profile updated! ✅')
        } catch (err) {
            if (err.response?.status === 403 && err.response?.data?.premium_required) {
                toast.error('Keto/Paleo plans require Premium subscription!');
                navigate('/subscription');
            } else {
                const errors = err.response?.data?.errors;
                toast.error(errors ? Object.values(errors).flat()[0] : 'Failed to update.');
            }
        } finally {
            setLoading(false)
        }
    }

    const resolvedPhoto = resolvePhotoUrl(authUser?.profile_photo_url || authUser?.profile_photo_path)
    const hasCustomPhoto = Boolean(authUser?.profile_photo_path || (resolvedPhoto && !resolvedPhoto.includes('ui-avatars.com')))

    useEffect(() => {
        setImgError(false)
    }, [resolvedPhoto])
    const userInitials = (authUser?.name || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map(part => part[0].toUpperCase())
        .slice(0, 2)
        .join('')

    const displayBmi = liveMetrics?.bmi ?? (profile?.bmi ? Number(profile.bmi) : null)
    const displayTarget = liveMetrics?.target ?? (profile?.calories_target ? Math.round(profile.calories_target) : null)
    const bmiStatus = displayBmi === null
        ? { label: 'Pending', pillClass: 'bg-[#EEF5F1] text-[#647D71] border-[#DCE8E1] dark:bg-[#14271F] dark:text-[#678578] dark:border-[#1B332A]' }
        : displayBmi < 18.5
            ? { label: 'Underweight', pillClass: 'bg-blue-50 text-[#2563EB] border-[#2563EB]/25 dark:bg-[#10263b] dark:text-[#60A5FA] dark:border-[#60A5FA]/30' }
            : displayBmi < 25
                ? { label: 'Normal', pillClass: 'bg-[#DDF5E8] text-[#047857] border-[#047857]/25 dark:bg-[#11382B] dark:text-[#34D399] dark:border-[#34D399]/30' }
                : displayBmi < 30
                    ? { label: 'Overweight', pillClass: 'bg-[#FEF3C7] text-[#B45309] border-[#B45309]/25 dark:bg-[#32280E] dark:text-[#FBBF24] dark:border-[#FBBF24]/30' }
                    : { label: 'Obese', pillClass: 'bg-rose-50 text-[#DC2626] border-[#DC2626]/25 dark:bg-[#2c1215] dark:text-[#F87171] dark:border-[#F87171]/30' }
    const getBMIMarkerPct = (bmi) => {
        if (bmi === null || Number.isNaN(bmi)) return 0
        if (bmi < 18.5) return Math.min(24.5, Math.max(4, ((bmi - 12) / 6.5) * 21 + 4))
        if (bmi < 25) return 25 + ((bmi - 18.5) / 6.5) * 25
        if (bmi < 30) return 50 + ((bmi - 25) / 5) * 25
        return Math.min(96, 75 + ((bmi - 30) / 10) * 21)
    }

    const bmiMarkerPct = getBMIMarkerPct(displayBmi)

    const completenessFields = [form.age, form.gender, form.sleep_hours, form.height_cm, form.weight_kg, form.target_weight_kg, form.waist_cm, form.goal, form.food_preference, form.activity_level]
    const completenessPct = Math.round((completenessFields.filter(v => v !== '' && v !== null && v !== undefined).length / completenessFields.length) * 100)

    const goalSummaryLabel = form.goal === 'lose' ? 'Lose weight' : form.goal === 'gain' ? 'Gain muscle' : 'Maintain weight'
    const activitySummaryLabel = activityLevels.find(a => a.value === form.activity_level)?.label || 'Sedentary'

    return (
        <div className="space-y-6 w-full pb-10 animate-fade-in">
            {/* Header */}
            <div className="page-header flex items-center gap-4 sm:gap-5">
                <div className="relative shrink-0">
                    <div className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full overflow-hidden border-2 border-[#047857] dark:border-[#34D399] bg-[#DDF5E8] dark:bg-[#11382B] flex items-center justify-center relative">
                        {resolvedPhoto && !imgError ? (
                            <img
                                src={resolvedPhoto}
                                alt={authUser?.name || 'Profile'}
                                onError={() => setImgError(true)}
                                className="w-full h-full object-cover rounded-full"
                            />
                        ) : (
                            <span className="text-[#047857] dark:text-[#34D399] font-bold text-xl sm:text-2xl font-outfit tracking-tight">
                                {userInitials || <UserIcon className="w-7 h-7" />}
                            </span>
                        )}
                        {photoLoading && (
                            <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px] flex items-center justify-center rounded-full">
                                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            </div>
                        )}
                    </div>

                    <div className="absolute -bottom-1 -right-1 flex items-center gap-1">
                        <label
                            title="Upload new photo"
                            className="w-7 h-7 rounded-full bg-[#047857] dark:bg-[#34D399] text-white dark:text-[#04130D] border-2 border-[#F4F9F6] dark:border-[#060E0B] cursor-pointer hover:scale-110 active:scale-95 transition-all flex items-center justify-center shadow-sm"
                        >
                            <Camera className="w-3.5 h-3.5" />
                            <input
                                ref={fileInputRef}
                                type="file"
                                className="hidden"
                                accept="image/jpeg,image/png,image/webp,image/gif"
                                onChange={handlePhotoUpload}
                                disabled={photoLoading || loading}
                            />
                        </label>

                        {hasCustomPhoto && (
                            <button
                                type="button"
                                onClick={handlePhotoDelete}
                                disabled={photoLoading || loading}
                                title="Remove custom photo"
                                className="w-7 h-7 rounded-full bg-[#DC2626] dark:bg-[#F87171] text-white dark:text-[#04130D] border-2 border-[#F4F9F6] dark:border-[#060E0B] cursor-pointer hover:scale-110 active:scale-95 transition-all flex items-center justify-center shadow-sm"
                            >
                                <Trash2 className="w-3 h-3" />
                            </button>
                        )}
                    </div>
                </div>

                <div>
                    <h1 className="page-title">My Health Profile</h1>
                    <p className="page-subtitle">Body metrics, calorie targets, and food preferences</p>
                </div>
            </div>

            {/* 2-Column Profile Form */}
            <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Column (8 cols) */}
                <div className="lg:col-span-8 space-y-5 min-w-0">
                    {/* Basic Information */}
                    <div className="card space-y-4">
                        <h3 className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] text-base">Basic information</h3>
                        <div className="grid sm:grid-cols-3 gap-4">
                            <div>
                                <label className="input-label normal-case tracking-normal ml-0 font-medium">Age</label>
                                <div className="relative">
                                    <input
                                        type="number"
                                        value={form.age}
                                        onChange={e => set('age', e.target.value)}
                                        className="input-field pr-11 tabular-nums"
                                        placeholder="22"
                                        min="1"
                                        max="120"
                                        required
                                    />
                                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">yrs</span>
                                </div>
                            </div>
                            <div>
                                <CustomSelect
                                    label="Gender"
                                    value={form.gender}
                                    onChange={val => set('gender', val)}
                                    options={[
                                        { value: 'male', label: 'Male' },
                                        { value: 'female', label: 'Female' },
                                        { value: 'other', label: 'Other' },
                                    ]}
                                />
                            </div>
                            <div>
                                <label className="input-label normal-case tracking-normal ml-0 font-medium">Sleep hours (daily)</label>
                                <div className="relative">
                                    <input
                                        type="number"
                                        value={form.sleep_hours}
                                        onChange={e => set('sleep_hours', e.target.value)}
                                        className="input-field pr-11 tabular-nums"
                                        placeholder="7.0"
                                        min="0"
                                        max="24"
                                        step="0.5"
                                        required
                                    />
                                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">hrs</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Body Metrics */}
                    <div className="card space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] text-base">Body metrics</h3>
                            <div className="inline-flex rounded-lg bg-[#EEF5F1] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] p-0.5 text-xs font-semibold">
                                <button
                                    type="button"
                                    onClick={() => setHeightUnit('cm')}
                                    className={`px-3 py-1 rounded-md transition-all ${heightUnit === 'cm' ? 'bg-[#047857] text-white dark:bg-[#34D399] dark:text-[#04130D] font-bold' : 'text-[#4B6358] dark:text-[#93AFA2]'}`}
                                >
                                    Metric
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setHeightUnit('ft')}
                                    className={`px-3 py-1 rounded-md transition-all ${heightUnit === 'ft' ? 'bg-[#047857] text-white dark:bg-[#34D399] dark:text-[#04130D] font-bold' : 'text-[#4B6358] dark:text-[#93AFA2]'}`}
                                >
                                    Imperial
                                </button>
                            </div>
                        </div>

                        <div className="grid sm:grid-cols-2 gap-4">
                            <div>
                                <label className="input-label normal-case tracking-normal ml-0 font-medium">Height</label>
                                {heightUnit === 'cm' ? (
                                    <div className="relative">
                                        <input
                                            type="number"
                                            value={form.height_cm}
                                            onChange={e => set('height_cm', e.target.value)}
                                            className="input-field pr-11 tabular-nums"
                                            placeholder="170.00"
                                            required
                                        />
                                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">cm</span>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-2 gap-2">
                                        <div className="relative">
                                            <input
                                                type="number"
                                                min="2"
                                                max="8"
                                                value={heightFeetInches.ft}
                                                onChange={e => handleFeetInchChange(e.target.value, heightFeetInches.inch)}
                                                className="input-field pr-9 tabular-nums"
                                                placeholder="5"
                                                aria-label="Height feet"
                                            />
                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">ft</span>
                                        </div>
                                        <div className="relative">
                                            <input
                                                type="number"
                                                min="0"
                                                max="11"
                                                value={heightFeetInches.inch}
                                                onChange={e => handleFeetInchChange(heightFeetInches.ft, e.target.value)}
                                                className="input-field pr-9 tabular-nums"
                                                placeholder="7"
                                                aria-label="Height inches"
                                            />
                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">in</span>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div>
                                <label className="input-label normal-case tracking-normal ml-0 font-medium">Current weight</label>
                                <div className="relative">
                                    <input
                                        type="number"
                                        step="0.1"
                                        value={form.weight_kg}
                                        onChange={e => set('weight_kg', e.target.value)}
                                        className="input-field pr-11 tabular-nums"
                                        placeholder="55.00"
                                        required
                                    />
                                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">kg</span>
                                </div>
                            </div>

                            <div>
                                <label className="input-label normal-case tracking-normal ml-0 font-medium">Target weight</label>
                                <div className="relative">
                                    <input
                                        type="number"
                                        step="0.1"
                                        min="20"
                                        max="300"
                                        value={form.target_weight_kg}
                                        onChange={e => set('target_weight_kg', e.target.value)}
                                        className="input-field pr-11 tabular-nums"
                                        placeholder="e.g. 65"
                                    />
                                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">kg</span>
                                </div>
                            </div>

                            <div>
                                <label className="input-label normal-case tracking-normal ml-0 font-medium">Waist</label>
                                <div className="relative">
                                    <input
                                        type="number"
                                        value={form.waist_cm}
                                        onChange={e => set('waist_cm', e.target.value)}
                                        className="input-field pr-11 tabular-nums"
                                        placeholder="e.g. 82"
                                        required
                                    />
                                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#647D71] dark:text-[#678578] pointer-events-none">cm</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Goal & Activity */}
                    <div className="card space-y-5">
                        <h3 className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] text-base">Goal &amp; activity</h3>

                        <div className="space-y-2">
                            <label className="input-label normal-case tracking-normal ml-0 font-medium">Primary goal</label>
                            <div className="grid sm:grid-cols-3 gap-2.5">
                                {[
                                    ['lose', 'Lose weight', 'Calorie deficit'],
                                    ['maintain', 'Maintain', 'Hold current weight'],
                                    ['gain', 'Gain muscle', 'Calorie surplus'],
                                ].map(([v, title, sub]) => {
                                    const active = form.goal === v
                                    return (
                                        <button
                                            type="button"
                                            key={v}
                                            onClick={() => set('goal', v)}
                                            className={`p-3.5 rounded-xl border text-left transition-all ${active
                                                ? 'bg-[#DDF5E8] border-[#047857] dark:bg-[#11382B] dark:border-[#34D399]'
                                                : 'bg-[#EEF5F1] border-[#DCE8E1] hover:border-[#047857]/40 dark:bg-[#14271F] dark:border-[#1B332A] dark:hover:border-[#34D399]/40'
                                                }`}
                                        >
                                            <p className={`text-sm font-bold ${active ? 'text-[#047857] dark:text-[#34D399]' : 'text-[#0B1F17] dark:text-[#ECF7F1]'}`}>{title}</p>
                                            <p className={`text-xs mt-0.5 ${active ? 'text-[#4B6358] dark:text-[#93AFA2]' : 'text-[#647D71] dark:text-[#678578]'}`}>{sub}</p>
                                        </button>
                                    )
                                })}
                            </div>
                        </div>

                        {form.goal !== 'maintain' && (
                            <div className="space-y-2">
                                <label className="input-label normal-case tracking-normal ml-0 font-medium">Weekly pace</label>
                                <div className="grid grid-cols-1 min-[380px]:grid-cols-3 gap-2.5">
                                    {[
                                        ['0.25', '0.25 kg/wk', 'Gentle'],
                                        ['0.5', '0.5 kg/wk', 'Balanced'],
                                        ['0.75', '0.75 kg/wk', 'Fast'],
                                    ].map(([val, lbl, sub]) => {
                                        const active = form.weekly_pace === val
                                        return (
                                            <button
                                                type="button"
                                                key={val}
                                                onClick={() => set('weekly_pace', val)}
                                                className={`p-2.5 rounded-xl border text-center transition-all ${active
                                                    ? 'bg-[#DDF5E8] border-[#047857] dark:bg-[#11382B] dark:border-[#34D399]'
                                                    : 'bg-[#EEF5F1] border-[#DCE8E1] hover:border-[#047857]/40 dark:bg-[#14271F] dark:border-[#1B332A] dark:hover:border-[#34D399]/40'
                                                    }`}
                                            >
                                                <p className={`text-xs font-bold tabular-nums ${active ? 'text-[#047857] dark:text-[#34D399]' : 'text-[#0B1F17] dark:text-[#ECF7F1]'}`}>{lbl}</p>
                                                <p className="text-[11px] text-[#647D71] dark:text-[#678578]">{sub}</p>
                                            </button>
                                        )
                                    })}
                                </div>

                                {showScheduleEditor && (
                                    <form
                                        onSubmit={handleSaveSchedule}
                                        className="p-4 rounded-xl bg-[#F6FAF7] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] space-y-3"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                                                Customize Reminder Times (IST)
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => setReminderSchedule(DEFAULT_REMINDER_SCHEDULE)}
                                                className="text-[11px] font-semibold text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 transition-colors"
                                            >
                                                Reset defaults
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                                            <div>
                                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                                    Breakfast
                                                </label>
                                                <input
                                                    type="time"
                                                    value={reminderSchedule.breakfast_time}
                                                    onChange={(e) => setReminderSchedule((s) => ({ ...s, breakfast_time: e.target.value }))}
                                                    className="input-field w-full text-xs py-1.5"
                                                    required
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                                    Lunch
                                                </label>
                                                <input
                                                    type="time"
                                                    value={reminderSchedule.lunch_time}
                                                    onChange={(e) => setReminderSchedule((s) => ({ ...s, lunch_time: e.target.value }))}
                                                    className="input-field w-full text-xs py-1.5"
                                                    required
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                                    Dinner
                                                </label>
                                                <input
                                                    type="time"
                                                    value={reminderSchedule.dinner_time}
                                                    onChange={(e) => setReminderSchedule((s) => ({ ...s, dinner_time: e.target.value }))}
                                                    className="input-field w-full text-xs py-1.5"
                                                    required
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                                    Workout
                                                </label>
                                                <input
                                                    type="time"
                                                    value={reminderSchedule.workout_time}
                                                    onChange={(e) => setReminderSchedule((s) => ({ ...s, workout_time: e.target.value }))}
                                                    className="input-field w-full text-xs py-1.5"
                                                    required
                                                />
                                            </div>
                                            <div className="col-span-2 sm:col-span-1">
                                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                                    Hydration
                                                </label>
                                                <CustomSelect
                                                    value={String(reminderSchedule.hydration_interval_mins)}
                                                    onChange={(val) => setReminderSchedule((s) => ({ ...s, hydration_interval_mins: Number(val) }))}
                                                    size="sm"
                                                    options={[
                                                        { value: '60', label: 'Every 1 hour' },
                                                        { value: '120', label: 'Every 2 hours' },
                                                        { value: '180', label: 'Every 3 hours' },
                                                        { value: '240', label: 'Every 4 hours' },
                                                    ]}
                                                />
                                            </div>
                                        </div>

                                        <div className="flex justify-end gap-2 pt-1">
                                            <button
                                                type="button"
                                                onClick={() => setShowScheduleEditor(false)}
                                                className="btn-secondary text-xs px-3 py-1.5"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                type="submit"
                                                disabled={pushBusy}
                                                className="btn-primary text-xs px-4 py-1.5"
                                            >
                                                {pushBusy ? 'Saving...' : 'Save Schedule'}
                                            </button>
                                        </div>
                                    </form>
                                )}
                            </div>
                        )}

                        <div className="space-y-2">
                            <label className="input-label normal-case tracking-normal ml-0 font-medium">Food preference</label>
                            <div className="flex flex-wrap gap-2">
                                {[
                                    ['veg', 'Veg'],
                                    ['non-veg', 'Non-Veg'],
                                    ['vegan', 'Vegan'],
                                    ['jain', 'Jain'],
                                    ['keto', 'Keto'],
                                    ['paleo', 'Paleo'],
                                ].map(([v, label]) => {
                                    const active = form.food_preference === v
                                    const locked = ['keto', 'paleo'].includes(v) && !isPremium
                                    return (
                                        <button
                                            type="button"
                                            key={v}
                                            onClick={() => set('food_preference', v)}
                                            className={`px-4 py-2 text-xs font-semibold rounded-xl border transition-all inline-flex items-center gap-1.5 ${active
                                                ? 'bg-[#DDF5E8] border-[#047857] text-[#047857] dark:bg-[#11382B] dark:border-[#34D399] dark:text-[#34D399]'
                                                : 'bg-[#EEF5F1] border-[#DCE8E1] text-[#4B6358] hover:border-[#047857]/40 dark:bg-[#14271F] dark:border-[#1B332A] dark:text-[#93AFA2] dark:hover:border-[#34D399]/40'
                                                } ${locked ? 'opacity-80' : ''}`}
                                        >
                                            {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                                            <span>{label}</span>
                                            {locked && <Lock className="w-3 h-3 text-[#B45309] dark:text-[#FBBF24] shrink-0" />}
                                        </button>
                                    )
                                })}
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="input-label normal-case tracking-normal ml-0 font-medium">Activity level</label>
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                                {activityLevels.map((al, idx) => {
                                    const active = form.activity_level === al.value
                                    return (
                                        <button
                                            type="button"
                                            key={al.value}
                                            onClick={() => set('activity_level', al.value)}
                                            className={`min-h-[54px] p-3 rounded-xl border text-left transition-all ${idx === activityLevels.length - 1 ? 'col-span-2 sm:col-span-1' : ''
                                                } ${active
                                                    ? 'bg-[#DDF5E8] border-[#047857] dark:bg-[#11382B] dark:border-[#34D399]'
                                                    : 'bg-[#EEF5F1] border-[#DCE8E1] hover:border-[#047857]/40 dark:bg-[#14271F] dark:border-[#1B332A] dark:hover:border-[#34D399]/40'
                                                }`}
                                        >
                                            <p className={`text-xs font-bold ${active ? 'text-[#047857] dark:text-[#34D399]' : 'text-[#0B1F17] dark:text-[#ECF7F1]'}`}>{al.label}</p>
                                            <p className={`text-[11px] mt-0.5 ${active ? 'text-[#4B6358] dark:text-[#93AFA2]' : 'text-[#647D71] dark:text-[#678578]'}`}>{al.desc}</p>
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Column (4 cols) */}
                <div className="lg:col-span-4 space-y-5 min-w-0">
                    {/* Your Numbers / Live Preview */}
                    <div className="card space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] text-base">Your numbers</h3>
                            <span className="text-xs text-[#647D71] dark:text-[#678578]">Live preview</span>
                        </div>

                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#4B6358] dark:text-[#93AFA2]">
                                    Body Mass Index
                                </span>
                                <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${bmiStatus.pillClass}`}>
                                    {bmiStatus.label}
                                </span>
                            </div>

                            <div className="text-3xl font-bold text-[#0B1F17] dark:text-[#ECF7F1] tabular-nums leading-none">
                                {displayBmi !== null ? displayBmi.toFixed(2) : '—'}
                            </div>

                            <div className="relative py-1">
                                <div className="grid grid-cols-4 gap-1 h-1.5 rounded-full overflow-hidden">
                                    <div className="bg-[#2563EB] dark:bg-[#60A5FA] rounded-l-full" />
                                    <div className="bg-[#059669] dark:bg-[#34D399]" />
                                    <div className="bg-[#D97706] dark:bg-[#FBBF24]" />
                                    <div className="bg-[#DC2626] dark:bg-[#F87171] rounded-r-full" />
                                </div>
                                {displayBmi !== null && (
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

                        <div className="pt-4 border-t border-[#DCE8E1] dark:border-[#1B332A] space-y-1.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4B6358] dark:text-[#93AFA2]">
                                Daily Calorie Target
                            </p>
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-bold text-[#047857] dark:text-[#34D399] tabular-nums leading-none">
                                    {displayTarget ? displayTarget.toLocaleString() : '—'}
                                </span>
                                <span className="text-xs text-[#647D71] dark:text-[#678578]">kcal / day</span>
                            </div>
                            <p className="text-xs text-[#647D71] dark:text-[#678578]">
                                {goalSummaryLabel} · {activitySummaryLabel}
                            </p>
                        </div>

                        <div className="pt-2 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-[#0B1F17] dark:text-[#ECF7F1]">Profile completeness</span>
                                <span className="font-bold text-[#047857] dark:text-[#34D399] tabular-nums">{completenessPct}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-[#EEF5F1] dark:bg-[#14271F] overflow-hidden">
                                <div
                                    className="h-full rounded-full bg-[#047857] dark:bg-[#34D399] transition-all duration-300"
                                    style={{ width: `${completenessPct}%` }}
                                />
                            </div>
                            <p className="text-xs text-[#647D71] dark:text-[#678578] leading-relaxed">
                                {completenessPct < 100
                                    ? 'Add target weight and waist for sharper recommendations'
                                    : 'All core body metrics completed for accurate recommendations'}
                            </p>
                        </div>

                        <button type="submit" disabled={loading} className="btn-primary w-full">
                            {loading ? 'Saving...' : 'Save & calculate metrics'}
                        </button>
                    </div>

                    {/* Medical Conditions */}
                    <div className="card space-y-3">
                        <div className="flex items-center gap-2">
                            <h3 className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] text-base">Medical conditions</h3>
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#EEF5F1] text-[#647D71] border border-[#DCE8E1] dark:bg-[#14271F] dark:text-[#678578] dark:border-[#1B332A]">
                                Optional
                            </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {diseases.map(d => {
                                const active = form.diseases.includes(d)
                                return (
                                    <button
                                        type="button"
                                        key={d}
                                        onClick={() => toggle('diseases', d)}
                                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold border capitalize transition-all ${active
                                            ? 'bg-rose-50 border-[#DC2626] text-[#DC2626] dark:bg-[#2c1215] dark:border-[#F87171] dark:text-[#F87171]'
                                            : 'bg-[#EEF5F1] border-[#DCE8E1] text-[#4B6358] hover:border-[#047857]/40 dark:bg-[#14271F] dark:border-[#1B332A] dark:text-[#93AFA2] dark:hover:border-[#F87171]/50'
                                            }`}
                                    >
                                        {d === 'pcod' ? 'PCOD' : d.replace('_', ' ')}
                                    </button>
                                )
                            })}
                            {form.diseases.filter(d => !diseases.includes(d)).map(customD => (
                                <span
                                    key={customD}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border bg-rose-50 border-[#DC2626] text-[#DC2626] dark:bg-[#2c1215] dark:border-[#F87171] dark:text-[#F87171]"
                                >
                                    <span>{customD}</span>
                                    <button
                                        type="button"
                                        onClick={() => toggle('diseases', customD)}
                                        aria-label={`Remove ${customD}`}
                                        className="hover:opacity-75"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </span>
                            ))}
                        </div>
                        <div className="flex gap-2 pt-1">
                            <input
                                type="text"
                                value={customDisease}
                                onChange={(e) => setCustomDisease(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault()
                                        addCustomEntry('diseases', customDisease, setCustomDisease)
                                    }
                                }}
                                maxLength={60}
                                placeholder="Add custom condition (e.g. Anemia, Fatty Liver, Uric Acid)..."
                                className="input-field flex-1 text-xs sm:text-sm py-2"
                            />
                            <button
                                type="button"
                                onClick={() => addCustomEntry('diseases', customDisease, setCustomDisease)}
                                disabled={customDisease.trim().length < 2}
                                className="btn-secondary px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1 shrink-0 disabled:opacity-40"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add</span>
                            </button>
                        </div>
                    </div>

                    {/* Allergies */}
                    <div className="card space-y-3">
                        <div className="flex items-center gap-2">
                            <h3 className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] text-base">Allergies</h3>
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#EEF5F1] text-[#647D71] border border-[#DCE8E1] dark:bg-[#14271F] dark:text-[#678578] dark:border-[#1B332A]">
                                Optional
                            </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {allergyOpts.map(a => {
                                const active = form.allergies.includes(a)
                                return (
                                    <button
                                        type="button"
                                        key={a}
                                        onClick={() => toggle('allergies', a)}
                                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold border capitalize transition-all ${active
                                            ? 'bg-[#FEF3C7] border-[#B45309] text-[#B45309] dark:bg-[#32280E] dark:border-[#FBBF24] dark:text-[#FBBF24]'
                                            : 'bg-[#EEF5F1] border-[#DCE8E1] text-[#4B6358] hover:border-[#047857]/40 dark:bg-[#14271F] dark:border-[#1B332A] dark:text-[#93AFA2] dark:hover:border-[#FBBF24]/50'
                                            }`}
                                    >
                                        {a}
                                    </button>
                                )
                            })}
                            {form.allergies.filter(a => !allergyOpts.includes(a)).map(customA => (
                                <span
                                    key={customA}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border bg-[#FEF3C7] border-[#B45309] text-[#B45309] dark:bg-[#32280E] dark:border-[#FBBF24] dark:text-[#FBBF24]"
                                >
                                    <span>{customA}</span>
                                    <button
                                        type="button"
                                        onClick={() => toggle('allergies', customA)}
                                        aria-label={`Remove ${customA}`}
                                        className="hover:opacity-75"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </span>
                            ))}
                        </div>
                        <div className="flex gap-2 pt-1">
                            <input
                                type="text"
                                value={customAllergy}
                                onChange={(e) => setCustomAllergy(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault()
                                        addCustomEntry('allergies', customAllergy, setCustomAllergy)
                                    }
                                }}
                                maxLength={60}
                                placeholder="Add custom allergy (e.g. Peanuts, Sesame, Mushroom)..."
                                className="input-field flex-1 text-xs sm:text-sm py-2"
                            />
                            <button
                                type="button"
                                onClick={() => addCustomEntry('allergies', customAllergy, setCustomAllergy)}
                                disabled={customAllergy.trim().length < 2}
                                className="btn-secondary px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1 shrink-0 disabled:opacity-40"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add</span>
                            </button>
                        </div>
                    </div>
                </div>
            </form>

            {/* Account & Safety Controls Trigger */}
            <div className="card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <div>
                        <h3 className="font-bold text-slate-900 dark:text-white text-base">Account &amp; Safety Controls</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Manage password security, reminders, and health data exports</p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={() => setShowSafetyModal(true)}
                    className="btn-secondary px-5 py-2.5 text-xs font-bold inline-flex items-center justify-center gap-2 shrink-0"
                >
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Open Account &amp; Safety</span>
                </button>
            </div>

            <DeveloperBadge className="pt-1" />

            {/* Account & Safety Controls Modal Form */}
            {showSafetyModal && createPortal(
                <div
                    className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overscroll-contain"
                    onClick={() => setShowSafetyModal(false)}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="safety-controls-title"
                >
                    <div
                        className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] shadow-2xl overflow-hidden"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-[#DCE8E1] dark:border-[#1B332A] bg-[#EEF5F1] dark:bg-[#14271F] shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
                                    <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                                </div>
                                <div>
                                    <h3 id="safety-controls-title" className="font-bold text-slate-900 dark:text-white text-base leading-tight">Account &amp; Safety Controls</h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Manage password security, reminders, and health data exports</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowSafetyModal(false)}
                                aria-label="Close Account & Safety Controls"
                                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-5 sm:p-6 space-y-6 overflow-y-auto overscroll-contain">
                            {/* Change Password */}
                            <form onSubmit={handleChangePassword} className="space-y-3.5">
                                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                    <span>Change Password</span>
                                </div>
                                <div className="space-y-3">
                                    {[
                                        { key: 'current_password', toggleKey: 'current', label: 'Current Password', placeholder: 'Enter current password', minLength: undefined },
                                    ].map(field => {
                                        const visible = showPasswords[field.toggleKey]
                                        return (
                                            <div key={field.key}>
                                                <label className="input-label">{field.label}</label>
                                                <div className="relative">
                                                    <input
                                                        type={visible ? 'text' : 'password'}
                                                        minLength={field.minLength}
                                                        value={passwordForm[field.key]}
                                                        onChange={e => setPasswordForm(f => ({ ...f, [field.key]: e.target.value }))}
                                                        placeholder={field.placeholder}
                                                        className="input-field pr-10"
                                                        required
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowPasswords(s => ({ ...s, [field.toggleKey]: !s[field.toggleKey] }))}
                                                        aria-label={visible ? `Hide ${field.label}` : `Show ${field.label}`}
                                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                                                    >
                                                        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                                    </button>
                                                </div>
                                            </div>
                                        )
                                    })}
                                    <div className="grid sm:grid-cols-2 gap-3">
                                        {[
                                            { key: 'password', toggleKey: 'next', label: 'New Password', placeholder: 'Min 8 characters', minLength: 8 },
                                            { key: 'password_confirmation', toggleKey: 'confirm', label: 'Confirm Password', placeholder: 'Re-enter new password', minLength: 8 },
                                        ].map(field => {
                                            const visible = showPasswords[field.toggleKey]
                                            return (
                                                <div key={field.key}>
                                                    <label className="input-label">{field.label}</label>
                                                    <div className="relative">
                                                        <input
                                                            type={visible ? 'text' : 'password'}
                                                            minLength={field.minLength}
                                                            value={passwordForm[field.key]}
                                                            onChange={e => setPasswordForm(f => ({ ...f, [field.key]: e.target.value }))}
                                                            placeholder={field.placeholder}
                                                            className="input-field pr-10"
                                                            required
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => setShowPasswords(s => ({ ...s, [field.toggleKey]: !s[field.toggleKey] }))}
                                                            aria-label={visible ? `Hide ${field.label}` : `Show ${field.label}`}
                                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                                                        >
                                                            {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                                        </button>
                                                    </div>
                                                </div>
                                            )
                                        })}
                                    </div>
                                </div>
                                <div className="pt-1">
                                    <button
                                        type="submit"
                                        disabled={passwordLoading}
                                        className="btn-primary w-full sm:w-auto px-6"
                                    >
                                        {passwordLoading ? 'Updating...' : 'Update Password'}
                                    </button>
                                </div>
                            </form>

                            {/* Notification / Reminder Preferences */}
                            <div className="pt-5 border-t border-[#DCE8E1] dark:border-[#1B332A] space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        <Bell className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                        <span>Reminder Preferences</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${pushPermission === 'granted'
                                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                            : pushPermission === 'denied'
                                                ? 'bg-rose-500/15 text-rose-500'
                                                : 'bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                                            }`}>
                                            {pushPermission === 'granted' ? 'Push Active' : pushPermission === 'denied' ? 'Push Blocked' : 'Push Ready'}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setShowScheduleEditor((v) => !v)}
                                            className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:border-emerald-500/40 inline-flex items-center gap-1 transition-colors"
                                        >
                                            <Clock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                            <span>{showScheduleEditor ? 'Hide Times' : 'Adjust Times'}</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleSendTestReminder}
                                            disabled={pushBusy}
                                            className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 transition-colors"
                                        >
                                            Send Test
                                        </button>
                                    </div>
                                </div>
                                <div className="grid sm:grid-cols-3 gap-2.5">
                                    {[
                                        { key: 'meal', title: 'Meal Reminders', desc: `${reminderSchedule.breakfast_time}, ${reminderSchedule.lunch_time}, ${reminderSchedule.dinner_time}` },
                                        { key: 'hydration', title: 'Hydration Nudges', desc: `Every ${reminderSchedule.hydration_interval_mins / 60}h (9 AM–9 PM)` },
                                        { key: 'workout', title: 'Workout Reminders', desc: `Daily at ${reminderSchedule.workout_time}` },
                                    ].map(item => {
                                        const enabled = Boolean(reminders[item.key])
                                        return (
                                            <button
                                                key={item.key}
                                                type="button"
                                                onClick={() => toggleReminder(item.key)}
                                                className={`p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${enabled
                                                    ? 'border-[#047857]/50 bg-[#DDF5E8] text-[#0B1F17] dark:bg-[#11382B] dark:text-[#ECF7F1] dark:border-[#34D399]/45'
                                                    : 'bg-[#F6FAF7] dark:bg-[#14271F] border-[#DCE8E1] dark:border-[#1B332A] text-[#4B6358] dark:text-[#93AFA2] hover:border-[#047857]/40 dark:hover:border-[#34D399]/40'
                                                    }`}
                                            >
                                                <div className="min-w-0">
                                                    <p className="text-xs font-bold truncate">{item.title}</p>
                                                    <p className="text-[11px] opacity-75 truncate">{item.desc}</p>
                                                </div>
                                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${enabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-400'}`}>
                                                    {enabled ? 'ON' : 'OFF'}
                                                </span>
                                            </button>
                                        )
                                    })}
                                </div>

                                {showScheduleEditor && (
                                    <form
                                        onSubmit={handleSaveSchedule}
                                        className="p-4 rounded-xl bg-[#F6FAF7] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] space-y-3"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                                                Customize Reminder Times (IST)
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => setReminderSchedule(DEFAULT_REMINDER_SCHEDULE)}
                                                className="text-[11px] font-semibold text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 transition-colors"
                                            >
                                                Reset defaults
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                                            <div>
                                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                                    Breakfast
                                                </label>
                                                <input
                                                    type="time"
                                                    value={reminderSchedule.breakfast_time}
                                                    onChange={(e) => setReminderSchedule((s) => ({ ...s, breakfast_time: e.target.value }))}
                                                    className="input-field w-full text-xs py-1.5"
                                                    required
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                                    Lunch
                                                </label>
                                                <input
                                                    type="time"
                                                    value={reminderSchedule.lunch_time}
                                                    onChange={(e) => setReminderSchedule((s) => ({ ...s, lunch_time: e.target.value }))}
                                                    className="input-field w-full text-xs py-1.5"
                                                    required
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                                    Dinner
                                                </label>
                                                <input
                                                    type="time"
                                                    value={reminderSchedule.dinner_time}
                                                    onChange={(e) => setReminderSchedule((s) => ({ ...s, dinner_time: e.target.value }))}
                                                    className="input-field w-full text-xs py-1.5"
                                                    required
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                                    Workout
                                                </label>
                                                <input
                                                    type="time"
                                                    value={reminderSchedule.workout_time}
                                                    onChange={(e) => setReminderSchedule((s) => ({ ...s, workout_time: e.target.value }))}
                                                    className="input-field w-full text-xs py-1.5"
                                                    required
                                                />
                                            </div>
                                            <div className="col-span-2 sm:col-span-1">
                                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                                    Hydration
                                                </label>
                                                <CustomSelect
                                                    value={String(reminderSchedule.hydration_interval_mins)}
                                                    onChange={(val) => setReminderSchedule((s) => ({ ...s, hydration_interval_mins: Number(val) }))}
                                                    size="sm"
                                                    options={[
                                                        { value: '60', label: 'Every 1 hour' },
                                                        { value: '120', label: 'Every 2 hours' },
                                                        { value: '180', label: 'Every 3 hours' },
                                                        { value: '240', label: 'Every 4 hours' },
                                                    ]}
                                                />
                                            </div>
                                        </div>

                                        <div className="flex justify-end gap-2 pt-1">
                                            <button
                                                type="button"
                                                onClick={() => setShowScheduleEditor(false)}
                                                className="btn-secondary text-xs px-3 py-1.5"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                type="submit"
                                                disabled={pushBusy}
                                                className="btn-primary text-xs px-4 py-1.5"
                                            >
                                                {pushBusy ? 'Saving...' : 'Save Schedule'}
                                            </button>
                                        </div>
                                    </form>
                                )}
                            </div>

                            {/* Export My Health Data */}
                            <div className="p-4 rounded-xl bg-[#F6FAF7] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                    <p className="text-sm font-bold text-slate-900 dark:text-white">Export My Health Data</p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">Download a portable copy of your profile, metrics, and health report.</p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        onClick={handleExportJson}
                                        className="btn-secondary text-xs px-4 py-2 inline-flex items-center gap-1.5"
                                    >
                                        <Download className="w-3.5 h-3.5" />
                                        <span>Export JSON</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleExportPdf}
                                        disabled={exportingPdf}
                                        className="btn-secondary text-xs px-4 py-2 inline-flex items-center gap-1.5"
                                    >
                                        <FileText className="w-3.5 h-3.5" />
                                        <span>{exportingPdf ? 'Preparing...' : 'Export PDF'}</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    )
}
