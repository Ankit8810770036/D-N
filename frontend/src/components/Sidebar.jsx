import { useRef, useEffect } from 'react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useQueryClient } from '@tanstack/react-query'
import { prefetchRoute } from '../utils/prefetch'
import { TokenWalletSidebar } from './TokenWallet'
import DeveloperBadge from './DeveloperBadge'
import {
    X,
    Leaf,
    LayoutDashboard,
    User,
    UtensilsCrossed,
    Dumbbell,
    ShoppingCart,
    BookOpen,
    TrendingUp,
    FileText,
    MessageSquare,
    Crown,
    Shield,
} from 'lucide-react'
import UserAvatar from './UserAvatar'

const navGroups = [
    {
        title: 'OVERVIEW',
        items: [
            { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
        ],
    },
    {
        title: 'HEALTH & ACTIVITY',
        items: [
            { to: '/planner', icon: UtensilsCrossed, label: 'Diet Planner' },
            { to: '/workouts', icon: Dumbbell, label: 'Workouts' },
            { to: '/shopping-list', icon: ShoppingCart, label: 'Shopping List' },
            { to: '/cookbook', icon: BookOpen, label: 'Cookbook' },
            { to: '/progress', icon: TrendingUp, label: 'Progress' },
            { to: '/reports', icon: FileText, label: 'Reports' },
        ],
    },
    {
        title: 'ACCOUNT',
        items: [
            { to: '/profile', icon: User, label: 'My Profile' },
            { to: '/feedback', icon: MessageSquare, label: 'Feedback' },
            { to: '/subscription', icon: Crown, label: 'Subscription' },
            { to: '/admin', icon: Shield, label: 'Admin Panel', adminOnly: true },
        ],
    },
]

export default function Sidebar({ isOpen, onClose }) {
    const { user, isAdmin } = useAuth()
    const queryClient = useQueryClient()
    const asideRef = useRef(null)
    const navRef = useRef(null)

    useEffect(() => {
        const aside = asideRef.current
        if (!aside) return

        const handleWheel = (e) => {
            const nav = navRef.current
            if (nav && nav.contains(e.target) && nav.scrollHeight > nav.clientHeight) {
                const atTop = nav.scrollTop <= 0 && e.deltaY < 0
                const atBottom = nav.scrollTop + nav.clientHeight >= nav.scrollHeight - 1 && e.deltaY > 0
                if (!atTop && !atBottom) return
            }
            e.preventDefault()
        }

        aside.addEventListener('wheel', handleWheel, { passive: false })
        return () => aside.removeEventListener('wheel', handleWheel)
    }, [])

    const handleLinkClick = () => {
        if (onClose) onClose()
    }

    const handlePrefetch = (to) => {
        prefetchRoute(to, queryClient, user)
    }

    return (
        <aside ref={asideRef} className={`fixed top-0 left-0 h-full w-64 bg-white dark:bg-[#09130F] border-r border-[#DCE8E1] dark:border-[#1B332A] shadow-[2px_0_12px_rgba(15,23,42,0.03)] z-40 flex flex-col overscroll-contain transition-transform duration-300 ease-in-out transform lg:translate-x-0 ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>
            {/* Logo */}
            <div className="h-[76px] px-5 flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#047857] dark:bg-[#34D399] flex items-center justify-center text-white dark:text-[#04130D] shadow-sm">
                        <Leaf className="w-5 h-5" />
                    </div>
                    <div>
                        <p className="font-bold text-[#0B1F17] dark:text-[#ECF7F1] text-sm leading-tight">Diet Planner</p>
                        <p className="text-xs text-[#647D71] dark:text-[#678578] font-medium">Health &amp; Nutrition</p>
                    </div>
                </div>
                {/* Mobile Close Button */}
                <button 
                    onClick={onClose} 
                    className="p-1.5 rounded-lg hover:bg-[#EEF5F1] dark:hover:bg-[#14271F] text-[#4B6358] dark:text-[#93AFA2] lg:hidden transition-colors"
                >
                    <X className="w-5 h-5" />
                </button>
            </div>

            {/* Navigation */}
            <nav ref={navRef} className="flex-1 px-3 py-2 flex flex-col gap-3 overflow-y-auto overscroll-contain">
                {navGroups.map((group) => {
                    const visibleItems = group.items.filter(item => !(item.adminOnly && !isAdmin))
                    if (visibleItems.length === 0) return null
                    return (
                        <div
                            key={group.title}
                            className="flex flex-col gap-1"
                            style={{ flexGrow: visibleItems.length }}
                        >
                            <p className="px-3 pb-0.5 text-[10px] font-semibold uppercase tracking-widest text-[#647D71] dark:text-[#678578] shrink-0">
                                {group.title}
                            </p>
                            {visibleItems.map(({ to, icon: Icon, label, badge }) => (
                                <NavLink
                                    key={to}
                                    to={to}
                                    onClick={handleLinkClick}
                                    onMouseEnter={() => handlePrefetch(to)}
                                    onTouchStart={() => handlePrefetch(to)}
                                    className={({ isActive }) =>
                                        `flex-1 min-h-[38px] px-3 py-2 rounded-xl flex items-center justify-between border transition-all duration-150 ${
                                            isActive
                                                ? 'bg-[#DDF5E8] text-[#047857] border-[#047857]/30 dark:bg-[#11382B] dark:border-[#34D399]/35 dark:text-[#34D399] font-semibold'
                                                : 'border-transparent text-[#4B6358] dark:text-[#93AFA2] hover:bg-[#EEF5F1] dark:hover:bg-[#14271F] hover:text-[#0B1F17] dark:hover:text-[#ECF7F1] font-medium'
                                        }`
                                    }
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <Icon className="w-[18px] h-[18px] shrink-0" />
                                        <span className="text-[14.5px] truncate">{label}</span>
                                    </div>
                                    {badge && (
                                        <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300/80">
                                            {badge}
                                        </span>
                                    )}
                                </NavLink>
                            ))}
                        </div>
                    )
                })}
            </nav>

            {/* HealthCoin Wallet */}
            <div className="px-3 pb-2.5">
                <TokenWalletSidebar />
            </div>

            {/* User Info */}
            <div className="px-3 pb-3">
                <NavLink
                    to="/profile"
                    onClick={handleLinkClick}
                    onMouseEnter={() => handlePrefetch('/profile')}
                    onTouchStart={() => handlePrefetch('/profile')}
                    className="flex items-center gap-3 p-2.5 rounded-xl bg-[#EEF5F1] dark:bg-[#0E1B16] border border-[#DCE8E1] dark:border-[#1B332A] hover:border-[#047857]/40 dark:hover:border-[#34D399]/40 transition-colors group"
                >
                    <UserAvatar user={user} size="sm" className="w-9 h-9" />
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[#0B1F17] dark:text-[#ECF7F1] truncate group-hover:text-[#047857] dark:group-hover:text-[#34D399] transition-colors">
                            {user?.name}
                        </p>
                        <div className="flex items-center gap-1.5">
                            <span className="text-xs text-[#647D71] dark:text-[#678578] capitalize">{user?.role}</span>
                            {user?.plan_type === 'premium' && (
                                <span className="text-[9px] bg-amber-50 text-amber-800 px-1.5 py-0.2 rounded font-bold border border-amber-200">PRO</span>
                            )}
                        </div>
                    </div>
                </NavLink>
                <DeveloperBadge variant="sidebar" />
            </div>
        </aside>
    )
}
