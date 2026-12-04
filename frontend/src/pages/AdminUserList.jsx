import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Users, Shield, Crown, Mail, ArrowLeft, Trash2, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import UserAvatar from '../components/UserAvatar';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import useDebounce from '../hooks/useDebounce';

const PER_PAGE = 15;

const AdminUserList = () => {
    const { user: currentUser } = useAuth();
    const queryClient = useQueryClient();
    const [searchTerm, setSearchTerm] = useState('');
    const debouncedSearch = useDebounce(searchTerm, 250);
    const [page, setPage] = useState(1);

    useEffect(() => {
        setPage(1);
    }, [debouncedSearch]);

    const { data: usersPage, isLoading, isFetching } = useQuery({
        queryKey: ['adminUsers', page, debouncedSearch],
        queryFn: async () => {
            const params = new URLSearchParams({
                page: String(page),
                per_page: String(PER_PAGE),
            });
            if (debouncedSearch.trim()) {
                params.set('search', debouncedSearch.trim());
            }
            const response = await api.get(`/admin/users?${params.toString()}`);
            return response.data;
        },
        placeholderData: keepPreviousData,
    });

    const userItems = Array.isArray(usersPage) ? usersPage : (usersPage?.data || []);
    const currentPage = usersPage?.current_page ?? page;
    const lastPage = usersPage?.last_page ?? 1;
    const totalItems = usersPage?.total ?? userItems.length;
    const fromItem = usersPage?.from ?? (userItems.length > 0 ? 1 : 0);
    const toItem = usersPage?.to ?? userItems.length;

    const getPageNumbers = () => {
        const pages = [];
        const start = Math.max(1, currentPage - 2);
        const end = Math.min(lastPage, currentPage + 2);
        for (let i = start; i <= end; i++) pages.push(i);
        return pages;
    };

    const updateMutation = useMutation({
        mutationFn: async ({ userId, data }) => {
            return api.put(`/admin/users/${userId}`, data);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
            toast.success('User updated successfully');
        }
    });

    const deleteMutation = useMutation({
        mutationFn: async (userId) => {
            return api.delete(`/admin/users/${userId}`);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
            toast.success('User deleted successfully');
        }
    });

    if (isLoading) {
        return (
            <div className="space-y-6 animate-pulse pb-20">
                <div className="page-header">
                    <div className="h-8 bg-gray-200 dark:bg-white/10 rounded w-48"></div>
                    <div className="h-4 bg-gray-100 dark:bg-white/5 rounded w-72 mt-3"></div>
                </div>
                <div className="card h-64"></div>
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-20 animate-fade-in">

            {/* Page Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <Link to="/admin" className="p-2 hover:bg-gray-100 dark:hover:bg-white/10 rounded-xl transition-colors">
                        <ArrowLeft className="w-5 h-5 text-gray-500 dark:text-gray-400" />
                    </Link>
                    <div className="page-header mb-0">
                        <h1 className="page-title text-3xl">Manage Users</h1>
                        <p className="page-subtitle text-sm mt-0">Control roles and subscription levels</p>
                    </div>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="relative">
                        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            placeholder="Search name or email..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="input-field pl-10 py-2.5 text-sm w-full sm:w-60"
                        />
                    </div>
                    <div className="badge badge-green flex items-center justify-center gap-2 px-4 py-2 shrink-0">
                        <Users className="w-4 h-4" />
                        <span>{totalItems} Registered</span>
                    </div>
                </div>
            </div>

            {/* Users Table */}
            <div className="card p-0 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="border-b border-gray-100 dark:border-white/10">
                                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">User</th>
                                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Role</th>
                                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Plan</th>
                                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Profile</th>
                                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 dark:divide-white/5">
                            {userItems.map((user) => (
                                <tr key={user.id} className="hover:bg-green-50/40 dark:hover:bg-white/5 transition-colors">
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-3">
                                            <UserAvatar user={user} size="md" />
                                            <div>
                                                <p className="font-bold text-gray-800 dark:text-white/90 text-sm">
                                                    {user.name}
                                                    {user.id === currentUser?.id && (
                                                        <span className="ml-2 text-[10px] bg-green-50 dark:bg-green-900/30 text-[#2d6a4f] dark:text-green-400 px-1.5 py-0.5 rounded-md border border-green-100 dark:border-green-800 font-black uppercase">YOU</span>
                                                    )}
                                                </p>
                                                <div className="flex items-center gap-1.5 text-xs text-gray-400">
                                                    <Mail className="w-3 h-3" />
                                                    {user.email}
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        {user.role === 'admin' ? (
                                            <span className="badge badge-green inline-flex items-center gap-1.5">
                                                <Shield className="w-3 h-3" /> Admin
                                            </span>
                                        ) : (
                                            <span className="badge badge-blue">User</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4">
                                        {user.plan_type === 'premium' ? (
                                            <span className="badge badge-gold inline-flex items-center gap-1.5">
                                                <Crown className="w-3 h-3" /> Premium
                                            </span>
                                        ) : (
                                            <span className="badge bg-gray-100 dark:bg-white/10 text-gray-500 dark:text-gray-400 border border-gray-100 dark:border-white/10">Basic</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4">
                                        {user.profile ? (
                                            <div className="text-xs space-y-0.5">
                                                <p className="text-gray-700 dark:text-white/80 font-bold">{user.profile.goal?.replace('_', ' ').toUpperCase()}</p>
                                                <p className="text-gray-400">{user.profile.calories_target} kcal/day</p>
                                            </div>
                                        ) : (
                                            <span className="text-xs text-gray-300 dark:text-white/20 italic">No Profile</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            {user.id !== currentUser?.id && (
                                                <>
                                                    {user.plan_type === 'basic' ? (
                                                        <button
                                                            onClick={() => updateMutation.mutate({ userId: user.id, data: { plan_type: 'premium' } })}
                                                            className="p-2 hover:bg-amber-50 dark:hover:bg-amber-900/20 text-amber-500 rounded-xl transition-colors"
                                                            title="Give Premium"
                                                        >
                                                            <Crown className="w-4 h-4" />
                                                        </button>
                                                    ) : (
                                                        <button
                                                            onClick={() => {
                                                                if (window.confirm('Remove premium access from this user?')) {
                                                                    updateMutation.mutate({ userId: user.id, data: { plan_type: 'basic' } });
                                                                }
                                                            }}
                                                            className="p-2 hover:bg-gray-100 dark:hover:bg-white/10 text-gray-400 rounded-xl transition-colors"
                                                            title="Remove Premium"
                                                        >
                                                            <Crown className="w-4 h-4 opacity-50" />
                                                        </button>
                                                    )}
                                                    {user.role === 'user' ? (
                                                        <button
                                                            onClick={() => updateMutation.mutate({ userId: user.id, data: { role: 'admin' } })}
                                                            className="p-2 hover:bg-green-50 dark:hover:bg-green-900/20 text-[#2d6a4f] dark:text-green-400 rounded-xl transition-colors"
                                                            title="Make Admin"
                                                        >
                                                            <Shield className="w-4 h-4" />
                                                        </button>
                                                    ) : (
                                                        <button
                                                            onClick={() => {
                                                                if (window.confirm('Remove admin privileges from this user?')) {
                                                                    updateMutation.mutate({ userId: user.id, data: { role: 'user' } });
                                                                }
                                                            }}
                                                            className="p-2 hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-500 rounded-xl transition-colors"
                                                            title="Remove Admin"
                                                        >
                                                            <Shield className="w-4 h-4 fill-current" />
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={() => {
                                                            if (window.confirm('Are you sure you want to completely delete this user? This cannot be undone.')) {
                                                                deleteMutation.mutate(user.id);
                                                            }
                                                        }}
                                                        className="p-2 hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 rounded-xl transition-colors"
                                                        title="Delete User"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    {userItems.length === 0 && (
                        <div className="flex flex-col items-center py-16 gap-3 text-gray-400">
                            <Users className="w-10 h-10 opacity-30" />
                            <p className="text-sm font-medium">
                                {searchTerm ? `No users found matching "${searchTerm}"` : 'No registered users yet'}
                            </p>
                        </div>
                    )}
                </div>

                {/* Pagination Bar */}
                {totalItems > 0 && (
                    <div className="px-4 sm:px-6 py-4 border-t border-[#DCE8E1] dark:border-[#1B332A] flex flex-col sm:flex-row items-center justify-between gap-3">
                        <p className="text-xs text-[#647D71] dark:text-[#678578] font-medium tabular-nums">
                            Showing <span className="font-bold text-[#0B1F17] dark:text-[#ECF7F1]">{fromItem}–{toItem}</span> of{' '}
                            <span className="font-bold text-[#0B1F17] dark:text-[#ECF7F1]">{totalItems}</span> users
                            {isFetching && <span className="ml-2 text-[#047857] dark:text-[#34D399]">Updating…</span>}
                        </p>

                        {lastPage > 1 && (
                            <div className="flex items-center gap-1.5 flex-wrap justify-center">
                                <button
                                    type="button"
                                    onClick={() => setPage(p => Math.max(1, p - 1))}
                                    disabled={currentPage <= 1}
                                    className="min-h-[40px] px-3 rounded-xl border border-[#DCE8E1] dark:border-[#1B332A] bg-[#EEF5F1] dark:bg-[#14271F] text-[#0B1F17] dark:text-[#ECF7F1] text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:border-[#047857]/40 dark:hover:border-[#34D399]/40 transition-colors"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                    <span className="hidden min-[400px]:inline">Prev</span>
                                </button>

                                {getPageNumbers().map((num) => (
                                    <button
                                        key={num}
                                        type="button"
                                        onClick={() => setPage(num)}
                                        className={`min-w-[40px] min-h-[40px] px-2.5 rounded-xl border text-xs font-bold tabular-nums transition-colors ${
                                            num === currentPage
                                                ? 'bg-[#047857] text-white border-[#047857] dark:bg-[#34D399] dark:text-[#04130D] dark:border-[#34D399]'
                                                : 'bg-[#EEF5F1] dark:bg-[#14271F] border-[#DCE8E1] dark:border-[#1B332A] text-[#4B6358] dark:text-[#93AFA2] hover:text-[#0B1F17] dark:hover:text-[#ECF7F1]'
                                        }`}
                                    >
                                        {num}
                                    </button>
                                ))}

                                <button
                                    type="button"
                                    onClick={() => setPage(p => Math.min(lastPage, p + 1))}
                                    disabled={currentPage >= lastPage}
                                    className="min-h-[40px] px-3 rounded-xl border border-[#DCE8E1] dark:border-[#1B332A] bg-[#EEF5F1] dark:bg-[#14271F] text-[#0B1F17] dark:text-[#ECF7F1] text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:border-[#047857]/40 dark:hover:border-[#34D399]/40 transition-colors"
                                >
                                    <span className="hidden min-[400px]:inline">Next</span>
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default AdminUserList;
