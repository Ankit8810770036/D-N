export const MEAL_WINDOWS = {
    breakfast: {
        startMinutes: 5 * 60,
        endMinutes: 11 * 60 + 30,
        label: 'Breakfast',
        windowText: '05:00 AM – 11:30 AM',
    },
    lunch: {
        startMinutes: 11 * 60 + 30,
        endMinutes: 16 * 60 + 30,
        label: 'Lunch',
        windowText: '11:30 AM – 04:30 PM',
    },
    snack: {
        startMinutes: 16 * 60 + 30,
        endMinutes: 19 * 60 + 30,
        label: 'Evening Snack',
        windowText: '04:30 PM – 07:30 PM',
    },
    dinner: {
        startMinutes: 19 * 60 + 30,
        endMinutes: 24 * 60,
        label: 'Dinner',
        windowText: '07:30 PM – 11:59 PM',
    },
};

export function getLocalTodayStr(now = new Date()) {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function getMealWindowState(slot, planDate, now = new Date()) {
    const key = String(slot || '').toLowerCase();
    const win = MEAL_WINDOWS[key];
    const todayStr = getLocalTodayStr(now);

    if (planDate && planDate < todayStr) {
        return {
            allowed: false,
            reason: 'Past meal records are locked and read-only.',
            badge: 'Past (Locked)',
            windowText: win?.windowText || '',
        };
    }

    if (planDate && planDate > todayStr) {
        return {
            allowed: false,
            reason: `Future meals unlock on ${planDate} during their meal window.`,
            badge: 'Upcoming',
            windowText: win?.windowText || '',
        };
    }

    if (!win) {
        return { allowed: true, reason: '', badge: 'Open', windowText: '' };
    }

    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    if (nowMinutes < win.startMinutes) {
        return {
            allowed: false,
            reason: `${win.label} opens at ${win.windowText.split(' – ')[0]}.`,
            badge: `Opens ${win.windowText.split(' – ')[0]}`,
            windowText: win.windowText,
        };
    }

    if (nowMinutes >= win.endMinutes) {
        return {
            allowed: false,
            reason: `${win.label} window (${win.windowText}) has closed for today.`,
            badge: 'Window Closed',
            windowText: win.windowText,
        };
    }

    return {
        allowed: true,
        reason: '',
        badge: 'Active Now',
        windowText: win.windowText,
    };
}
