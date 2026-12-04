import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import api from '../services/api';
import { Utensils, Search, Plus, Trash2, Edit3, ArrowLeft, Flame, Scale, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import AdminFoodModal from '../components/AdminFoodModal';
import useDebounce from '../hooks/useDebounce';

const PER_PAGE = 15;

const AdminFoodList = () => {
    const queryClient = useQueryClient();
    const [searchTerm, setSearchTerm] = useState('');
    const debouncedSearch = useDebounce(searchTerm, 250);
    const [page, setPage] = useState(1);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingFood, setEditingFood] = useState(null);

    useEffect(() => {
        setPage(1);
    }, [debouncedSearch]);

    const { data: foodsPage, isLoading, isFetching } = useQuery({
        queryKey: ['adminFoods', page, debouncedSearch],
        queryFn: async () => {
            const params = new URLSearchParams({
                admin_view: '1',
                page: String(page),
                per_page: String(PER_PAGE),
            });
            if (debouncedSearch.trim()) {
                params.set('search', debouncedSearch.trim());
            }
            const response = await api.get(`/foods?${params.toString()}`);
            return response.data;
        },
        placeholderData: keepPreviousData,
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
    });

    const saveMutation = useMutation({
        mutationFn: async ({ formData, editingFood }) => {
            if (editingFood) {
                return api.put(`/foods/${editingFood.id}`, formData);
            }
            return api.post('/foods', formData);
        },
        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({ queryKey: ['adminFoods'] });
            toast.success(variables.editingFood ? 'Food updated' : 'Food added');
            handleCloseModal();
        },
        onError: (err) => {
            toast.error(err.response?.data?.message || 'Operation failed');
        }
    });

    const deleteMutation = useMutation({
        mutationFn: async (foodId) => {
            return api.delete(`/foods/${foodId}`);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['adminFoods'] });
            toast.success('Food item deleted');
        }
    });

    const handleAdd = () => { setEditingFood(null); setIsModalOpen(true); };
    const handleEdit = (food) => { setEditingFood(food); setIsModalOpen(true); };
    const handleCloseModal = () => { setIsModalOpen(false); setEditingFood(null); };

    const foodItems = Array.isArray(foodsPage) ? foodsPage : (foodsPage?.data || []);
    const currentPage = foodsPage?.current_page ?? page;
    const lastPage = foodsPage?.last_page ?? 1;
    const totalItems = foodsPage?.total ?? foodItems.length;
    const fromItem = foodsPage?.from ?? (foodItems.length > 0 ? 1 : 0);
    const toItem = foodsPage?.to ?? foodItems.length;

    const getPageNumbers = () => {
        const pages = [];
        const start = Math.max(1, currentPage - 2);
        const end = Math.min(lastPage, currentPage + 2);
        for (let i = start; i <= end; i++) pages.push(i);
        return pages;
    };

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
                        <h1 className="page-title text-3xl">Food Database</h1>
                        <p className="page-subtitle text-sm mt-0">Manage global nutritional entries</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <div className="relative">
                        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            placeholder="Search database..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="input-field pl-10 py-2.5 text-sm w-full md:w-60"
                        />
                    </div>
                    <button onClick={handleAdd} className="btn-primary py-2.5 px-5 text-sm">
                        <Plus className="w-4 h-4" /> Add Food
                    </button>
                </div>
            </div>

            {/* Food Table */}
            <div className="card p-0 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="border-b border-gray-100 dark:border-white/10">
                                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Name & Brand</th>
                                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Calories</th>
                                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Macros (P/C/F)</th>
                                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Serving</th>
                                <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 dark:divide-white/5">
                            {foodItems?.map((food) => (
                                <tr key={food.id} className="hover:bg-green-50/40 dark:hover:bg-white/5 transition-colors">
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 bg-green-50 dark:bg-green-900/20 text-[#2d6a4f] dark:text-green-400 rounded-xl flex items-center justify-center shrink-0">
                                                <Utensils className="w-5 h-5" />
                                            </div>
                                            <div>
                                                <p className="font-bold text-gray-800 dark:text-white/90 text-sm">{food.name}</p>
                                                <p className="text-xs text-gray-400 uppercase tracking-wide">{food.brand || 'Generic'}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-sm font-bold text-gray-700 dark:text-white/80">
                                        <div className="flex items-center gap-1.5">
                                            <Flame className="w-3.5 h-3.5 text-orange-500" />
                                            {food.calories} <span className="text-gray-400 font-normal">kcal</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex gap-3 text-xs">
                                            <div className="flex flex-col items-center">
                                                <span className="text-[#2d6a4f] dark:text-green-400 font-black">{food.protein}g</span>
                                                <span className="text-gray-300 font-bold uppercase tracking-tighter">Prot</span>
                                            </div>
                                            <div className="flex flex-col items-center">
                                                <span className="text-emerald-600 font-black">{food.carbs}g</span>
                                                <span className="text-gray-300 font-bold uppercase tracking-tighter">Carb</span>
                                            </div>
                                            <div className="flex flex-col items-center">
                                                <span className="text-orange-500 font-black">{food.fat}g</span>
                                                <span className="text-gray-300 font-bold uppercase tracking-tighter">Fat</span>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                                        <div className="flex items-center gap-1.5">
                                            <Scale className="w-3.5 h-3.5" />
                                            {food.serving_size}{food.serving_unit}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <button
                                                onClick={() => handleEdit(food)}
                                                className="p-2 hover:bg-green-50 dark:hover:bg-green-900/20 text-[#2d6a4f] dark:text-green-400 rounded-xl transition-colors"
                                                title="Edit"
                                            >
                                                <Edit3 className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => { if (window.confirm('Delete this food?')) deleteMutation.mutate(food.id); }}
                                                className="p-2 hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-500 rounded-xl transition-colors"
                                                title="Delete"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    {foodItems?.length === 0 && (
                        <div className="flex flex-col items-center py-16 gap-3 text-gray-400">
                            <Utensils className="w-10 h-10 opacity-30" />
                            <p className="text-sm font-medium">
                                {searchTerm ? `No foods found matching "${searchTerm}"` : 'No foods in database yet'}
                            </p>
                        </div>
                    )}
                </div>

                {/* Pagination Bar */}
                {totalItems > 0 && (
                    <div className="px-4 sm:px-6 py-4 border-t border-[#DCE8E1] dark:border-[#1B332A] flex flex-col sm:flex-row items-center justify-between gap-3">
                        <p className="text-xs text-[#647D71] dark:text-[#678578] font-medium tabular-nums">
                            Showing <span className="font-bold text-[#0B1F17] dark:text-[#ECF7F1]">{fromItem}–{toItem}</span> of{' '}
                            <span className="font-bold text-[#0B1F17] dark:text-[#ECF7F1]">{totalItems}</span> foods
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

            <AdminFoodModal
                isOpen={isModalOpen}
                onClose={handleCloseModal}
                food={editingFood}
                onSave={(formData) => saveMutation.mutate({ formData, editingFood })}
                loading={saveMutation.isPending}
            />
        </div>
    );
};

export default AdminFoodList;
