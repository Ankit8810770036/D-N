import api from '../services/api';
import { getLocalTodayStr } from './mealWindows';

/**
 * Prefetch handler for TanStack Query based on target route.
 * Keys match the exact queryKey shapes used by each page component.
 * @param {string} to Target route URL
 * @param {import('@tanstack/react-query').QueryClient} queryClient
 * @param {object} [user] Current logged in user object
 */
export function prefetchRoute(to, queryClient, user = null) {
    if (!queryClient) return;

    const uid = user?.id;
    const today = getLocalTodayStr();
    const cleanPath = (to || '').split('?')[0].toLowerCase();

    try {
        switch (cleanPath) {
            case '/cookbook':
            case '/recipes':
                queryClient.prefetchQuery({
                    queryKey: ['recipes', uid],
                    queryFn: async () => {
                        const response = await api.get('/recipes');
                        return response.data;
                    },
                    staleTime: 30 * 60 * 1000,
                });
                break;

            case '/planner':
                queryClient.prefetchQuery({
                    queryKey: ['mealPlan', today],
                    queryFn: async () => {
                        const res = await api.get(`/meal-plan?date=${today}`);
                        return res.data;
                    },
                    staleTime: 60 * 1000,
                });
                queryClient.prefetchQuery({
                    queryKey: ['profile'],
                    queryFn: async () => {
                        const res = await api.get('/profile');
                        return res.data?.data || res.data;
                    },
                    staleTime: 60 * 1000,
                });
                break;

            case '/shopping-list':
            case '/grocery-list':
                queryClient.prefetchQuery({
                    queryKey: ['grocery-list'],
                    queryFn: async () => {
                        const response = await api.get(`/grocery-list?date=${today}`);
                        return response.data;
                    },
                    staleTime: 60 * 1000,
                });
                break;

            case '/profile':
                if (!uid) break;
                queryClient.prefetchQuery({
                    queryKey: ['profile', uid],
                    queryFn: async () => {
                        const { data } = await api.get(`/profile?date=${today}`);
                        return data;
                    },
                    staleTime: 60 * 1000,
                });
                queryClient.prefetchQuery({
                    queryKey: ['summary', uid],
                    queryFn: async () => {
                        const { data } = await api.get(`/report/summary?date=${today}`);
                        return data;
                    },
                    staleTime: 30 * 1000,
                });
                break;

            case '/dashboard':
                if (!uid) break;
                queryClient.prefetchQuery({
                    queryKey: ['profile', uid, today],
                    queryFn: async () => {
                        const res = await api.get(`/profile?date=${today}`);
                        return res.data;
                    },
                    staleTime: 30 * 1000,
                });
                queryClient.prefetchQuery({
                    queryKey: ['mealPlan', uid, today],
                    queryFn: async () => {
                        const res = await api.get(`/meal-plan?date=${today}`);
                        return res.data;
                    },
                    staleTime: 30 * 1000,
                });
                queryClient.prefetchQuery({
                    queryKey: ['summary', uid],
                    queryFn: async () => {
                        const res = await api.get(`/report/summary?date=${today}`);
                        return res.data;
                    },
                    staleTime: 30 * 1000,
                });
                break;

            case '/progress':
                if (!uid) break;
                queryClient.prefetchQuery({
                    queryKey: ['analytics', uid],
                    queryFn: async () => {
                        const res = await api.get('/analytics');
                        return res.data;
                    },
                    staleTime: 60 * 1000,
                });
                break;

            case '/workouts':
                if (!uid) break;
                queryClient.prefetchQuery({
                    queryKey: ['summary', uid],
                    queryFn: async () => {
                        const res = await api.get(`/report/summary?date=${today}`);
                        return res.data;
                    },
                    staleTime: 30 * 1000,
                });
                break;

            case '/admin':
                if (user?.role === 'admin') {
                    queryClient.prefetchQuery({
                        queryKey: ['adminStats'],
                        queryFn: async () => {
                            const res = await api.get('/admin/stats');
                            return res.data;
                        },
                        staleTime: 60 * 1000,
                    });
                }
                break;

            case '/admin/foods':
                if (user?.role === 'admin') {
                    queryClient.prefetchQuery({
                        queryKey: ['adminFoods', 1, ''],
                        queryFn: async () => {
                            const response = await api.get('/foods?page=1&per_page=20');
                            return response.data;
                        },
                        staleTime: 60 * 1000,
                    });
                }
                break;

            default:
                break;
        }
    } catch (_) {
        // Silently catch prefetch errors in background
    }
}
