import { Sprout, Flame, Zap, Crown, ChefHat, Droplets, Trophy, Award } from 'lucide-react'

const BADGE_CONFIG = {
    starter: {
        label: 'Fresh Start',
        Icon: Sprout,
        description: 'Completed your first health log!',
        color: 'bg-emerald-50 text-emerald-800 border-emerald-200/90 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
    },
    streak_7: {
        label: '7-Day Streak',
        Icon: Flame,
        description: 'Logged consistently for 7 days!',
        color: 'bg-amber-50 text-amber-800 border-amber-200/90 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
    },
    streak_14: {
        label: '14-Day Streak',
        Icon: Zap,
        description: 'Two weeks of unbroken consistency!',
        color: 'bg-amber-50 text-amber-800 border-amber-200/90 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
    },
    streak_30: {
        label: '30-Day Legend',
        Icon: Crown,
        description: 'A full month of healthy logging!',
        color: 'bg-amber-50 text-amber-800 border-amber-200/90 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
    },
    culinary_explorer: {
        label: 'Culinary Explorer',
        Icon: ChefHat,
        description: 'Generated 5 unique meal plans!',
        color: 'bg-emerald-50 text-emerald-800 border-emerald-200/90 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
    },
    water_champion: {
        label: 'Hydration Hero',
        Icon: Droplets,
        description: 'Hit 2L+ daily water target consistently!',
        color: 'bg-sky-50 text-sky-800 border-sky-200/90 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30'
    },
    goal_reached: {
        label: 'Goal Crusher',
        Icon: Trophy,
        description: 'Reached your target weight goal!',
        color: 'bg-emerald-50 text-emerald-800 border-emerald-200/90 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
    }
}

export default function BadgeSection({ badges = [] }) {
    if (badges.length === 0) return (
        <div className="card w-full min-w-0 bg-slate-50/50 border-dashed border-2 border-slate-200 dark:border-white/10 flex flex-col items-center py-6 text-slate-400">
            <Award className="w-7 h-7 mb-2 text-slate-400" />
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">No badges earned yet.</p>
            <p className="text-xs text-slate-400 mt-0.5">Complete logs and stick to your plan to unlock more!</p>
        </div>
    )

    return (
        <div className="card w-full min-w-0">
            <div className="flex justify-between items-center mb-4">
                <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Achievements</span>
                    <span className="bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-md tabular-nums">{badges.length}</span>
                </h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {badges.map((badge, idx) => {
                    const config = BADGE_CONFIG[badge.badge_type] || { label: badge.badge_type, Icon: Award, color: 'bg-slate-100 text-slate-700 dark:bg-white/5 dark:text-slate-300 dark:border-white/10' }
                    const BadgeIcon = config.Icon
                    return (
                        <div key={idx} className={`p-3.5 rounded-lg border flex flex-col items-center text-center transition-all hover:scale-[1.02] ${config.color}`}>
                            <BadgeIcon className="w-6 h-6 mb-2 shrink-0" />
                            <p className="text-xs font-bold leading-tight">{config.label}</p>
                            <p className="text-[10px] opacity-70 mt-1 font-medium tabular-nums">{new Date(badge.earned_at).toLocaleDateString()}</p>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
