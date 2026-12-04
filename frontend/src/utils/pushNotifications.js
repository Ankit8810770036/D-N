import api from '../services/api';

export function isPushSupported() {
    return (
        typeof window !== 'undefined' &&
        'serviceWorker' in navigator &&
        'PushManager' in window &&
        'Notification' in window
    );
}

export function getPushPermission() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
        return 'unsupported';
    }
    return Notification.permission;
}

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

export async function subscribeToPush() {
    if (!isPushSupported()) {
        return { ok: false, reason: 'unsupported' };
    }

    let permission = Notification.permission;
    if (permission === 'default') {
        permission = await Notification.requestPermission();
    }
    if (permission !== 'granted') {
        return { ok: false, reason: permission };
    }

    const { data } = await api.get('/push/public-key');
    if (!data?.configured || !data?.public_key) {
        return { ok: false, reason: 'server_unconfigured' };
    }

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
        subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(data.public_key),
        });
    }

    const json = subscription.toJSON();
    await api.post('/push/subscribe', {
        endpoint: json.endpoint,
        keys: json.keys,
        contentEncoding: 'aes128gcm',
    });

    return { ok: true, subscription };
}

export async function unsubscribeFromPush() {
    if (!isPushSupported()) return;
    try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
            const endpoint = subscription.endpoint;
            await subscription.unsubscribe();
            await api.post('/push/unsubscribe', { endpoint });
        } else {
            await api.post('/push/unsubscribe', {});
        }
    } catch {
        // Ignore cleanup errors when already unsubscribed
    }
}

export async function sendTestPush() {
    const { data } = await api.post('/push/test');
    return data;
}
