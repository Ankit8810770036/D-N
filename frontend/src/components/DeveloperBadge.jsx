import React from 'react'
import { ArrowUpRight, Code2 } from 'lucide-react'

const PORTFOLIO_URL = 'https://portfolio-roan-alpha-19.vercel.app/'

export default function DeveloperBadge({ variant = 'card', className = '' }) {
    if (variant === 'sidebar') {
        return (
            <a
                href={PORTFOLIO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={`mt-2 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#EEF5F1]/70 dark:bg-[#0E1B16]/80 border border-[#DCE8E1] dark:border-[#1B332A] hover:border-[#047857]/40 dark:hover:border-[#34D399]/40 text-xs text-[#4B6358] dark:text-[#93AFA2] hover:text-[#047857] dark:hover:text-[#34D399] transition-colors group ${className}`}
                title="Visit Ankit's Portfolio"
            >
                <span className="inline-flex items-center gap-1.5 font-medium truncate">
                    <Code2 className="w-3.5 h-3.5 text-[#047857] dark:text-[#34D399] shrink-0" />
                    <span className="truncate">Crafted by <strong className="font-semibold text-[#0B1F17] dark:text-[#ECF7F1]">Ankit</strong></span>
                </span>
                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#047857] dark:text-[#34D399] shrink-0">
                    Portfolio
                    <ArrowUpRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
            </a>
        )
    }

    return (
        <div className={`flex justify-center ${className}`}>
            <a
                href={PORTFOLIO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/85 dark:bg-[#0E1B16]/90 backdrop-blur-md border border-slate-200/90 dark:border-white/15 hover:border-emerald-500/50 dark:hover:border-emerald-400/50 text-xs text-slate-600 dark:text-slate-300 shadow-sm hover:shadow transition-all group"
                title="Visit Ankit's Portfolio"
            >
                <Code2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                    Crafted by <strong className="font-bold text-slate-900 dark:text-white">Ankit</strong>
                </span>
                <span className="text-slate-300 dark:text-white/20">•</span>
                <span className="inline-flex items-center gap-0.5 font-bold text-emerald-600 dark:text-emerald-400">
                    Portfolio
                    <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
            </a>
        </div>
    )
}
