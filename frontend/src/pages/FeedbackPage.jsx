import { useState } from 'react'
import { Bug, Lightbulb, UtensilsCrossed, Smartphone, MessageSquare, Star, Send, CheckCircle2 } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../services/api'
import { getErrorMessage } from '../utils/errors'
import toast from 'react-hot-toast'

const CATEGORIES = [
    { id: 'bug', label: 'Bug Report', desc: 'Something broken or acting up', icon: Bug },
    { id: 'feature', label: 'Feature Idea', desc: 'Suggest a tool or improvement', icon: Lightbulb },
    { id: 'accuracy', label: 'Nutrition & Meals', desc: 'Calorie, macro, or food data fix', icon: UtensilsCrossed },
    { id: 'ui', label: 'Mobile & Layout', desc: 'Screen alignment or touch issue', icon: Smartphone },
    { id: 'general', label: 'General Note', desc: 'Anything else on your mind', icon: MessageSquare },
]

export default function FeedbackPage() {
    const [category, setCategory] = useState('general')
    const [rating, setRating] = useState(5)
    const [hoverRating, setHoverRating] = useState(0)
    const [title, setTitle] = useState('')
    const [message, setMessage] = useState('')
    const [submitted, setSubmitted] = useState(false)
    const queryClient = useQueryClient()

    const mutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post('/feedback', payload)
            return res.data
        },
        onSuccess: (data) => {
            toast.success(data?.message || 'Thanks for your feedback! +10 HealthCoins added.')
            queryClient.invalidateQueries({ queryKey: ['userFeedbacks'] })
            queryClient.invalidateQueries({ queryKey: ['walletBalance'] })
            queryClient.invalidateQueries({ queryKey: ['walletTransactions'] })
            setTitle('')
            setMessage('')
            setRating(5)
            setSubmitted(true)
        },
        onError: (err) => {
            toast.error(getErrorMessage(err, 'Could not submit feedback. Please try again.'))
        }
    })

    const handleSubmit = (e) => {
        e.preventDefault()
        if (!title.trim()) {
            toast.error('Please add a short summary.')
            return
        }
        if (!message.trim()) {
            toast.error('Please write a few details.')
            return
        }
        mutation.mutate({
            category,
            rating,
            title: title.trim(),
            message: message.trim(),
            device_info: {
                userAgent: typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '',
                window: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '',
            }
        })
    }

    return (
        <div className="space-y-6 pb-24 max-w-3xl mx-auto">
            <div className="page-header mb-0">
                <h1 className="page-title">Send Feedback</h1>
                <p className="page-subtitle">
                    Spot a bug or want a specific Indian dish added? Let us know — you earn +10 HealthCoins for each note.
                </p>
            </div>

            {submitted ? (
                <div className="card p-6 sm:p-8 text-center space-y-4">
                    <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto">
                        <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <div>
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Received — thank you</h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                            We review every submission directly and credited +10 HealthCoins to your wallet.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setSubmitted(false)}
                        className="btn-secondary text-sm px-5 py-2.5"
                    >
                        Send another note
                    </button>
                </div>
            ) : (
                <form onSubmit={handleSubmit} className="card p-5 sm:p-7 space-y-6">
                    {/* Topic selector */}
                    <div>
                        <label className="input-label mb-2 block">What is this about?</label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {CATEGORIES.map(({ id, label, desc, icon: Icon }) => {
                                const active = category === id
                                return (
                                    <button
                                        key={id}
                                        type="button"
                                        onClick={() => setCategory(id)}
                                        className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-colors ${
                                            active
                                                ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 dark:border-emerald-500'
                                                : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                                        }`}
                                    >
                                        <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${active ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}`} />
                                        <div className="min-w-0">
                                            <p className={`text-sm font-semibold ${active ? 'text-emerald-900 dark:text-white' : 'text-slate-800 dark:text-slate-200'}`}>
                                                {label}
                                            </p>
                                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{desc}</p>
                                        </div>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Rating */}
                    <div>
                        <label className="input-label mb-2 block">How is the app feeling overall?</label>
                        <div className="flex items-center gap-1.5">
                            {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                    key={star}
                                    type="button"
                                    onMouseEnter={() => setHoverRating(star)}
                                    onMouseLeave={() => setHoverRating(0)}
                                    onClick={() => setRating(star)}
                                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
                                    aria-label={`Rate ${star} out of 5`}
                                >
                                    <Star
                                        className={`w-6 h-6 transition-colors ${
                                            star <= (hoverRating || rating)
                                                ? 'fill-amber-400 text-amber-400'
                                                : 'text-slate-300 dark:text-slate-600'
                                        }`}
                                    />
                                </button>
                            ))}
                            <span className="ml-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                                {rating} / 5
                            </span>
                        </div>
                    </div>

                    {/* Summary */}
                    <div>
                        <label htmlFor="feedback-title" className="input-label mb-1.5 block">Short summary</label>
                        <input
                            id="feedback-title"
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            maxLength={120}
                            placeholder="e.g., Barcode scan button was cut off on iPhone"
                            className="input-field"
                        />
                    </div>

                    {/* Details */}
                    <div>
                        <label htmlFor="feedback-message" className="input-label mb-1.5 block">Details</label>
                        <textarea
                            id="feedback-message"
                            rows={4}
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            maxLength={1500}
                            placeholder="Tell us what happened or what you'd like to see..."
                            className="input-field resize-none"
                        />
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                            Screen size is attached automatically to help debug mobile issues.
                        </span>
                        <button
                            type="submit"
                            disabled={mutation.isPending}
                            className="btn-primary px-5 py-2.5 text-sm inline-flex items-center justify-center gap-2 shrink-0"
                        >
                            <Send className="w-4 h-4" />
                            <span>{mutation.isPending ? 'Sending...' : 'Submit Feedback'}</span>
                        </button>
                    </div>
                </form>
            )}
        </div>
    )
}
