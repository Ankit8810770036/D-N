import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { prefetchRoute } from '../utils/prefetch'
import api from '../services/api'
import { Menu, Crown, Shield, UserCircle, User, LogOut, ChevronDown, Sparkles, MessageSquare, Sun, Moon, Flame } from 'lucide-react'
import toast from 'react-hot-toast'
import FeedbackModal from './FeedbackModal'
import UserAvatar from './UserAvatar'

export default function Navbar({ onMenuClick }) {
    const { user, logout } = useAuth()
    const { isDarkMode, toggleTheme } = useTheme()
    const queryClient = useQueryClient()
    const [dropdownOpen, setDropdownOpen] = useState(false)
    const dropdownRef = useRef(null)
    const navigate = useNavigate()

    const { data: summaryData } = useQuery({
        queryKey: ['summary', user?.id],
        queryFn: () => api.get('/report/summary').then((r) => r.data).catch(() => null),
        enabled: Boolean(user?.id),
        staleTime: 60 * 1000,
    })

    const now = new Date()
    const todayDateLabel = now.toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
    })
    const stats = summaryData?.stats || summaryData || {}
    const streak = Number(stats.current_streak ?? stats.streak ?? user?.current_streak ?? user?.streak ?? 0)

    const handlePrefetch = (to) => {
        prefetchRoute(to, queryClient, user)
    }

    useEffect(() => {
        function handleClickOutside(event) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setDropdownOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    async function handleLogout() {
        setDropdownOpen(false)
        await logout()
        toast.success('Logged out successfully')
        navigate('/login')
    }

    return (
        <header className="fixed top-0 left-0 lg:left-64 right-0 h-[76px] bg-[#F4F9F6]/95 dark:bg-[#060E0B]/95 backdrop-blur-md border-b border-[#DCE8E1] dark:border-transparent z-20 flex items-center justify-between px-4 sm:px-6 lg:px-8 transition-all duration-300">
            <div className="flex items-center gap-3 min-w-0">
                {/* Hamburger Menu Toggle */}
                <button 
                    onClick={onMenuClick}
                    className="p-2.5 rounded-xl bg-white hover:bg-[#EEF5F1] dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] text-[#0B1F17] dark:text-[#ECF7F1] lg:hidden transition-all flex-shrink-0"
                    title="Open Menu"
                >
                    <Menu className="w-5 h-5" />
                </button>
                
                <div className="min-w-0">
                    <h1 className="text-lg sm:text-2xl font-bold text-[#0B1F17] dark:text-[#ECF7F1] truncate leading-tight">
                        Good {getGreeting().toLowerCase()}, <span className="text-[#047857] dark:text-[#34D399]">{user?.name?.split(' ')[0] || 'Guest'}</span>
                    </h1>
                    <p className="text-xs font-medium text-[#647D71] dark:text-[#678578] truncate leading-tight mt-0.5">
                        {todayDateLabel}
                    </p>
                </div>
            </div>
            
            <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                {/* Streak Pill */}
                {user && (
                    <div className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#FEF3C7] border border-[#B45309]/25 text-[#B45309] dark:bg-[#32280E] dark:border-[#FBBF24]/30 dark:text-[#FBBF24] text-xs font-semibold tabular-nums shrink-0">
                        <Flame className="w-3.5 h-3.5 shrink-0" />
                        <span>{streak}-day streak</span>
                    </div>
                )}

                {/* Theme Toggle */}
                <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                    className="w-10 h-10 rounded-xl bg-white hover:bg-[#EEF5F1] dark:bg-[#0E1B16] dark:hover:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] text-[#4B6358] dark:text-[#93AFA2] dark:hover:text-[#ECF7F1] flex items-center justify-center transition-colors shrink-0"
                    title={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                >
                    {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>

                {/* User Profile Menu / Button */}
                {user ? (
                    <div className="relative" ref={dropdownRef}>
                        <button
                            onClick={() => setDropdownOpen(!dropdownOpen)}
                            className="h-10 flex items-center gap-2.5 px-2.5 sm:px-3 rounded-xl bg-white hover:bg-[#EEF5F1] dark:bg-[#0E1B16] dark:hover:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] transition-all group"
                            title="User Profile & Settings"
                        >
                            <UserAvatar user={user} size="sm" />
                            <div className="hidden sm:flex flex-col text-left">
                                <span className="text-xs font-semibold text-[#0B1F17] dark:text-[#ECF7F1] group-hover:text-[#047857] dark:group-hover:text-[#34D399] transition-colors leading-tight">
                                    {user.name}
                                </span>
                                <span className="text-[10px] text-[#647D71] dark:text-[#678578] leading-tight">
                                    My profile
                                </span>
                            </div>
                            <ChevronDown className={`w-3.5 h-3.5 text-[#647D71] dark:text-[#678578] transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {/* Dropdown Menu */}
                        {dropdownOpen && (
                            <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-[#0E1B16] border border-slate-200/90 dark:border-white/10 rounded-2xl shadow-xl shadow-slate-900/10 py-2 z-50 animate-scaleIn font-outfit">
                                <div className="px-4 py-3 border-b border-slate-100 dark:border-white/10 flex items-center gap-3">
                                    <UserAvatar user={user} size="md" />
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{user.name}</p>
                                        <p className="text-xs text-slate-500 dark:text-gray-400 truncate">{user.email}</p>
                                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 dark:bg-green-900/30 text-emerald-800 dark:text-green-400 capitalize border border-emerald-100 dark:border-transparent">
                                                {user.role === 'admin' ? <Shield className="w-2.5 h-2.5" /> : <UserCircle className="w-2.5 h-2.5" />}
                                                {user.role}
                                            </span>
                                            {user.plan_type === 'premium' && (
                                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-400 border border-amber-200/80">
                                                    <Sparkles className="w-2.5 h-2.5" /> PRO
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="p-1 space-y-0.5">
                                    <button
                                        onClick={() => {
                                            setDropdownOpen(false)
                                            navigate('/profile')
                                        }}
                                        onMouseEnter={() => handlePrefetch('/profile')}
                                        onTouchStart={() => handlePrefetch('/profile')}
                                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-gray-200 hover:bg-emerald-50/70 hover:text-emerald-900 dark:hover:bg-white/5 rounded-xl transition-colors text-left"
                                    >
                                        <User className="w-4 h-4 text-emerald-600 dark:text-green-400" />
                                        <span>My Health Profile</span>
                                    </button>

                                    <button
                                        onClick={() => {
                                            setDropdownOpen(false)
                                            navigate('/subscription')
                                        }}
                                        onMouseEnter={() => handlePrefetch('/subscription')}
                                        onTouchStart={() => handlePrefetch('/subscription')}
                                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-gray-200 hover:bg-emerald-50/70 hover:text-emerald-900 dark:hover:bg-white/5 rounded-xl transition-colors text-left"
                                    >
                                        <Crown className="w-4 h-4 text-amber-500" />
                                        <span>Subscription &amp; Plans</span>
                                    </button>

                                    <button
                                        onClick={() => {
                                            setDropdownOpen(false)
                                            navigate('/feedback')
                                        }}
                                        onMouseEnter={() => handlePrefetch('/feedback')}
                                        onTouchStart={() => handlePrefetch('/feedback')}
                                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-gray-200 hover:bg-emerald-50/70 hover:text-emerald-900 dark:hover:bg-white/5 rounded-xl transition-colors text-left"
                                    >
                                        <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                        <span>Give Feedback (+10 🪙)</span>
                                    </button>
                                </div>

                                <div className="border-t border-slate-100 dark:border-white/10 p-1 mt-1">
                                    <button
                                        onClick={handleLogout}
                                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-red-400 hover:bg-rose-50 dark:hover:bg-red-900/20 rounded-xl transition-colors text-left"
                                    >
                                        <LogOut className="w-4 h-4" />
                                        <span>Sign Out / Logout</span>
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <button
                        onClick={() => navigate('/login')}
                        className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-700/20 transition-all hover:scale-105 active:scale-95"
                    >
                        <UserCircle className="w-4 h-4" />
                        <span>Sign In</span>
                    </button>
                )}
            </div>
        </header>
    )
}

function getGreeting() {
    const h = new Date().getHours()
    if (h < 12) return 'Morning'
    if (h < 17) return 'Afternoon'
    return 'Evening'
}
