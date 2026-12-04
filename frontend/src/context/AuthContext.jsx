import { createContext, useContext, useState, useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import api from '../services/api'

const defaultAuthContext = {
    user: null,
    setUser: () => {},
    loading: true,
    login: async () => ({}),
    register: async () => ({}),
    logout: async () => {},
    isAdmin: false,
    isPremium: false,
    daysUntilExpiry: null
}

const AuthContext = createContext(defaultAuthContext)

const LEGACY_KEYS = [
    'seen_badges',
    'user_profile_cache',
    'metrics_onboarding_completed',
    'metrivita_onboarding_draft',
    'metrivita_feedback_draft',
    'user_custom_workouts',
    'user_workout_history',
]

function clearLegacyStorage() {
    LEGACY_KEYS.forEach((k) => localStorage.removeItem(k))
}

function syncUserProfileCache(userData) {
    if (!userData?.id) return
    const uid = userData.id
    if (userData.profile && (userData.profile.bmi || userData.profile.height_cm || userData.profile.age)) {
        localStorage.setItem(`metrics_onboarding_completed_${uid}`, 'true')
        let existingMetrics = {}
        try {
            const raw = localStorage.getItem(`user_profile_cache_${uid}`)
            if (raw) existingMetrics = JSON.parse(raw)?.metrics || {}
        } catch (_) {}
        localStorage.setItem(`user_profile_cache_${uid}`, JSON.stringify({
            profile: userData.profile,
            metrics: {
                ...existingMetrics,
                streak: userData.current_streak ?? userData.streak ?? existingMetrics.streak ?? 0,
                current_streak: userData.current_streak ?? userData.streak ?? existingMetrics.current_streak ?? 0,
                longest_streak: userData.longest_streak ?? existingMetrics.longest_streak ?? 0,
            }
        }))
    } else {
        localStorage.removeItem(`metrics_onboarding_completed_${uid}`)
    }
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(() => {
        try {
            const stored = localStorage.getItem('user')
            return stored ? JSON.parse(stored) : null
        } catch (_) {
            return null
        }
    })
    const [loading, setLoading] = useState(true)
    const queryClient = useQueryClient()

    useEffect(() => {
        const fetchMe = () => {
            const token = localStorage.getItem('token')
            if (token) {
                const localToday = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0]
                api.get(`/me?date=${localToday}`)
                    .then(({ data }) => {
                        setUser(data)
                        localStorage.setItem('user', JSON.stringify(data))
                        syncUserProfileCache(data)
                        queryClient.invalidateQueries({ queryKey: ['tokens'] })
                        queryClient.invalidateQueries({ queryKey: ['userTokens'] })
                        queryClient.invalidateQueries({ queryKey: ['summary'] })
                    })
                    .catch((err) => {
                        // Only log out on explicit 401 Unauthorized (invalid/expired token)
                        // If offline or network drop, preserve the cached user so they stay logged in
                        if (err.response?.status === 401) {
                            localStorage.removeItem('token')
                            localStorage.removeItem('user')
                            setUser(null)
                        } else {
                            // Offline or network error: load cached user from localStorage
                            const cached = localStorage.getItem('user')
                            if (cached) {
                                try {
                                    const parsed = JSON.parse(cached)
                                    setUser(parsed)
                                    syncUserProfileCache(parsed)
                                } catch (_) {}
                            }
                        }
                    })
                    .finally(() => setLoading(false))
            } else {
                setLoading(false)
            }
        }

        fetchMe()

        // When device comes back online, quietly refresh session
        const handleOnline = () => {
            if (navigator.onLine && localStorage.getItem('token')) {
                fetchMe()
            }
        }
        // Listen to cross-tab storage changes (multi-tab sync)
        const handleStorageChange = (e) => {
            if (e.key === 'token') {
                if (!e.newValue) {
                    // Logged out in another tab
                    setUser(null)
                    queryClient.clear()
                } else {
                    // Logged in or token updated in another tab
                    fetchMe()
                }
            } else if (e.key === 'user' && e.newValue) {
                try {
                    setUser(JSON.parse(e.newValue))
                    queryClient.invalidateQueries()
                } catch (_) {}
            }
        }

        window.addEventListener('online', handleOnline)
        window.addEventListener('storage', handleStorageChange)

        // Periodically refresh session (every 30 mins) to catch mid-session auto-downgrades
        const interval = setInterval(() => {
            if (navigator.onLine) {
                fetchMe()
            }
        }, 30 * 60 * 1000)

        return () => {
            clearInterval(interval)
            window.removeEventListener('online', handleOnline)
            window.removeEventListener('storage', handleStorageChange)
        }
    }, [queryClient])

    async function login(email, password) {
        queryClient.clear()
        clearLegacyStorage()
        const { data } = await api.post('/login', { email, password })
        localStorage.setItem('token', data.token)
        localStorage.setItem('user', JSON.stringify(data.user))
        syncUserProfileCache(data.user)
        setUser(data.user)
        return data.user
    }

    async function register(payload) {
        queryClient.clear()
        clearLegacyStorage()
        const { data } = await api.post('/register', payload)
        localStorage.setItem('token', data.token)
        localStorage.setItem('user', JSON.stringify(data.user))
        syncUserProfileCache(data.user)
        setUser(data.user)
        return data.user
    }

    async function logout() {
        // Fire-and-forget server token revocation in background
        api.post('/logout').catch(() => {})
        
        // Immediately clear client state and caches for 0ms instant response
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        clearLegacyStorage()
        queryClient.clear()
        setUser(null)
    }

    const isAdmin = user?.role === 'admin'
    const isPremium = user?.plan_type === 'premium' || isAdmin
    const daysUntilExpiry = user?.days_until_expiry

    return (
        <AuthContext.Provider value={{ user, setUser, loading, login, register, logout, isAdmin, isPremium, daysUntilExpiry }}>
            {children}
        </AuthContext.Provider>
    )
}

export function useAuth() {
    const context = useContext(AuthContext)
    return context || defaultAuthContext
}
