const SYNC_CHANNEL_NAME = 'metrivita_sync'

let channelInstance = null

function getSyncChannel() {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) {
        return null
    }
    if (!channelInstance) {
        channelInstance = new BroadcastChannel(SYNC_CHANNEL_NAME)
    }
    return channelInstance
}

/**
 * Invalidate a list of React Query keys locally and broadcast them
 * to any other open tabs of the app in real time.
 */
export function syncQueryKeys(queryClient, keys = []) {
    const uniqueKeys = [...new Set(keys)]
    uniqueKeys.forEach((key) => {
        queryClient.invalidateQueries({ queryKey: [key] })
    })

    try {
        const ch = getSyncChannel()
        if (ch) {
            ch.postMessage({ type: 'invalidate', keys: uniqueKeys, ts: Date.now() })
        }
    } catch {
        // Ignore BroadcastChannel errors in restricted contexts
    }
}

export function subscribeRealtimeSync(queryClient) {
    const ch = getSyncChannel()
    if (!ch) return () => {}

    const handler = (event) => {
        const msg = event?.data
        if (msg?.type === 'invalidate' && Array.isArray(msg.keys)) {
            msg.keys.forEach((key) => {
                queryClient.invalidateQueries({ queryKey: [key] })
            })
        }
    }

    ch.addEventListener('message', handler)
    return () => ch.removeEventListener('message', handler)
}

export function syncMealPlanChange(queryClient) {
    syncQueryKeys(queryClient, [
        'mealPlan',
        'groceryList',
        'grocery-list',
        'summary',
        'profile',
        'analytics',
        'tokens',
        'userTokens',
    ])
}

export function syncProfileChange(queryClient) {
    syncQueryKeys(queryClient, [
        'profile',
        'summary',
        'mealPlan',
        'analytics',
        'groceryList',
        'grocery-list',
    ])
}

export function syncProgressChange(queryClient) {
    syncQueryKeys(queryClient, [
        'summary',
        'profile',
        'analytics',
        'progress',
        'mealPlan',
        'tokens',
        'userTokens',
    ])
}

export function syncGroceryChange(queryClient) {
    syncQueryKeys(queryClient, ['groceryList', 'grocery-list'])
}

export function syncWorkoutChange(queryClient) {
    syncQueryKeys(queryClient, [
        'summary',
        'profile',
        'analytics',
        'tokens',
        'userTokens',
    ])
}
