import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { BookOpen, Search, ChevronRight, Lock, Clock, Flame, Crown, ChefHat, Plus, X, Sparkles, Check, Loader2, Utensils } from 'lucide-react';
import { Link } from 'react-router-dom';
import useDebounce from '../hooks/useDebounce';
import toast from 'react-hot-toast';
import { getErrorMessage } from '../utils/errors';

import { useAuth } from '../context/AuthContext';
import { syncMealPlanChange } from '../utils/realtimeSync';

const POPULAR_INGREDIENTS = [
    'Besan', 'Paneer', 'Eggs', 'Spinach', 'Onion', 'Tomato',
    'Curd', 'Oats', 'Moong Dal', 'Potato', 'Rice', 'Atta',
    'Poha', 'Sprouts', 'Tofu', 'Chicken'
];

const Cookbook = () => {
    const { user, isPremium } = useAuth();
    const queryClient = useQueryClient();
    const [activeMode, setActiveMode] = useState('cookbook'); // 'cookbook' | 'kitchen'
    const [searchTerm, setSearchTerm] = useState('');
    const [filterType, setFilterType] = useState('all');
    const debouncedSearch = useDebounce(searchTerm, 250);

    // Kitchen Finder state
    const [selectedIngredients, setSelectedIngredients] = useState(['Besan', 'Onion', 'Spinach']);
    const [customIngredient, setCustomIngredient] = useState('');
    const [mealSlot, setMealSlot] = useState('any');
    const [kitchenLoading, setKitchenLoading] = useState(false);
    const [kitchenResults, setKitchenResults] = useState(null);
    const [loggingMealIdx, setLoggingMealIdx] = useState(null);
    const [loggedMeals, setLoggedMeals] = useState({});

    const { data: recipes, isLoading } = useQuery({
        queryKey: ['recipes', user?.id],
        queryFn: async () => {
            const response = await api.get('/recipes');
            return response.data;
        },
        staleTime: 30 * 60 * 1000, // 30 minutes static catalog caching
        refetchOnWindowFocus: false, // Avoid redundant network fetches for static recipes
    });

    const filteredRecipes = recipes?.filter(recipe => {
        const matchesSearch = recipe.name.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
            recipe.description?.toLowerCase().includes(debouncedSearch.toLowerCase());
        const matchesType = filterType === 'all' || (filterType === 'premium' ? recipe.is_premium : !recipe.is_premium);
        return matchesSearch && matchesType;
    });

    const toggleIngredient = (ing) => {
        const normalized = ing.trim();
        if (!normalized) return;
        setSelectedIngredients((prev) => {
            const exists = prev.some((i) => i.toLowerCase() === normalized.toLowerCase());
            if (exists) return prev.filter((i) => i.toLowerCase() !== normalized.toLowerCase());
            if (prev.length >= 10) {
                toast.error('You can select up to 10 ingredients at a time.');
                return prev;
            }
            return [...prev, normalized];
        });
    };

    const handleAddCustomIngredient = (e) => {
        e.preventDefault();
        const cleaned = customIngredient.trim();
        if (cleaned.length < 2) return;
        toggleIngredient(cleaned);
        setCustomIngredient('');
    };

    const handleFindKitchenMeals = async () => {
        if (selectedIngredients.length === 0) {
            toast.error('Pick at least 1 ingredient from your kitchen.');
            return;
        }
        setKitchenLoading(true);
        setLoggedMeals({});
        try {
            const { data } = await api.post('/kitchen-finder', {
                ingredients: selectedIngredients,
                meal_slot: mealSlot,
            }, { timeout: 30000 });
            setKitchenResults(data);
        } catch (err) {
            toast.error(getErrorMessage(err, 'Could not generate meal ideas right now.'));
        } finally {
            setKitchenLoading(false);
        }
    };

    const handleLogKitchenMeal = async (meal, idx) => {
        if (loggingMealIdx !== null || loggedMeals[idx]) return;
        setLoggingMealIdx(idx);
        try {
            await api.post('/chat/log-food', {
                food_name: meal.name,
                calories: meal.calories,
                protein: meal.protein,
                carbs: meal.carbs,
                fat: meal.fat,
                portion: meal.portion || '1 serving',
                adjust_meal_plan: true,
            });
            setLoggedMeals((prev) => ({ ...prev, [idx]: true }));
            syncMealPlanChange(queryClient);
            toast.success(`Logged ${meal.name} (+${meal.calories} kcal)! +10 🪙`);
        } catch (err) {
            toast.error(getErrorMessage(err, 'Failed to log meal.'));
        } finally {
            setLoggingMealIdx(null);
        }
    };

    if (isLoading) {
        return (
            <div className="space-y-6 animate-pulse">
                <div className="page-header">
                    <div className="h-9 bg-gray-200 dark:bg-white/10 rounded w-56"></div>
                    <div className="h-4 bg-gray-100 dark:bg-white/5 rounded w-80 mt-3"></div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[1, 2, 3, 4, 5, 6].map(i => (
                        <div key={i} className="card p-0 overflow-hidden">
                            <div className="h-48 bg-gray-200 dark:bg-white/10 rounded-t-[2rem]"></div>
                            <div className="p-5 space-y-3">
                                <div className="h-4 bg-gray-200 dark:bg-white/10 rounded w-3/4"></div>
                                <div className="h-3 bg-gray-100 dark:bg-white/5 rounded w-full"></div>
                                <div className="h-10 bg-gray-100 dark:bg-white/5 rounded-2xl mt-4"></div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-20 animate-fade-in">

            {/* Page Header */}
            <div className="page-header mb-0">
                <div className="flex items-center gap-2.5">
                    <BookOpen className="w-6 h-6 sm:w-7 sm:h-7 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <h1 className="page-title">Healthy Indian Cookbook</h1>
                </div>
                <p className="page-subtitle">Nutritious Indian recipes tailored to your health profile</p>
            </div>

            {/* Aligned Toolbar: Search, Category Filter & Mode Switcher */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 w-full">
                {activeMode === 'cookbook' ? (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
                        <div className="relative flex-1 lg:max-w-md min-w-0">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/30 w-4 h-4" />
                            <input
                                type="text"
                                placeholder="Search recipes (e.g. Palak Paneer)..."
                                className="input-field pl-11 h-11 text-xs sm:text-sm w-full"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <select
                            value={filterType}
                            onChange={(e) => setFilterType(e.target.value)}
                            className="select-field h-11 py-0 text-xs sm:text-sm font-bold w-full sm:w-44 shrink-0"
                        >
                            <option value="all">All Recipes</option>
                            <option value="free">Standard</option>
                            <option value="premium">Premium</option>
                        </select>
                    </div>
                ) : (
                    <div className="hidden lg:block" />
                )}

                {/* Mode Switcher */}
                <div className="inline-flex h-11 p-1 rounded-xl bg-[#EEF5F1] dark:bg-[#14271F] border border-[#DCE8E1] dark:border-[#1B332A] self-start lg:self-auto shrink-0">
                    <button
                        type="button"
                        onClick={() => setActiveMode('cookbook')}
                        className={`px-3.5 h-full rounded-lg text-xs sm:text-sm font-bold border transition-all inline-flex items-center gap-1.5 whitespace-nowrap ${
                            activeMode === 'cookbook'
                                ? 'option-active'
                                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        <BookOpen className="w-4 h-4 shrink-0" />
                        <span>Browse Cookbook</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveMode('kitchen')}
                        className={`px-3.5 h-full rounded-lg text-xs sm:text-sm font-bold border transition-all inline-flex items-center gap-1.5 whitespace-nowrap ${
                            activeMode === 'kitchen'
                                ? 'option-active'
                                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        <ChefHat className="w-4 h-4 shrink-0" />
                        <span>What&apos;s in My Kitchen?</span>
                    </button>
                </div>
            </div>

            {activeMode === 'kitchen' ? (
                <div className="space-y-6">
                    <div className="card p-5 sm:p-6 space-y-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <ChefHat className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                                    <span>Pick Ingredients You Have at Home</span>
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    Select 1–10 ingredients and get instant, calorie-matched Indian meals tailored to your diet profile.
                                </p>
                            </div>
                            <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50 self-start sm:self-auto">
                                {selectedIngredients.length} / 10 selected
                            </span>
                        </div>

                        {/* Quick-tap Ingredient Chips */}
                        <div className="flex flex-wrap gap-2">
                            {POPULAR_INGREDIENTS.map((ing) => {
                                const isSelected = selectedIngredients.some((s) => s.toLowerCase() === ing.toLowerCase());
                                return (
                                    <button
                                        key={ing}
                                        type="button"
                                        onClick={() => toggleIngredient(ing)}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                                            isSelected
                                                ? 'option-active'
                                                : 'bg-slate-50 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-emerald-400'
                                        }`}
                                    >
                                        <span>{ing}</span>
                                        {isSelected && <X className="w-3 h-3" />}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Custom Ingredient Input + Meal Slot + Submit */}
                        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                            <form onSubmit={handleAddCustomIngredient} className="flex gap-2 flex-1">
                                <input
                                    type="text"
                                    value={customIngredient}
                                    onChange={(e) => setCustomIngredient(e.target.value)}
                                    placeholder="Add another ingredient (e.g. capsicum, curd)..."
                                    maxLength={40}
                                    className="input-field flex-1 text-xs sm:text-sm py-2.5"
                                />
                                <button
                                    type="submit"
                                    disabled={customIngredient.trim().length < 2}
                                    className="btn-secondary px-3.5 py-2.5 text-xs font-bold inline-flex items-center gap-1 shrink-0"
                                >
                                    <Plus className="w-4 h-4" />
                                    <span>Add</span>
                                </button>
                            </form>

                            <select
                                value={mealSlot}
                                onChange={(e) => setMealSlot(e.target.value)}
                                className="select-field py-2.5 text-xs sm:text-sm font-semibold sm:w-40"
                            >
                                <option value="any">Any Meal</option>
                                <option value="breakfast">Breakfast</option>
                                <option value="lunch">Lunch</option>
                                <option value="snack">Snack</option>
                                <option value="dinner">Dinner</option>
                            </select>

                            <button
                                type="button"
                                onClick={handleFindKitchenMeals}
                                disabled={kitchenLoading || selectedIngredients.length === 0}
                                className="btn-primary px-5 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0"
                            >
                                {kitchenLoading ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span>Finding Meals...</span>
                                    </>
                                ) : (
                                    <>
                                        <Sparkles className="w-4 h-4" />
                                        <span>Find Meals</span>
                                    </>
                                )}
                            </button>
                        </div>

                        {/* Selected Custom Pills */}
                        {selectedIngredients.some((s) => !POPULAR_INGREDIENTS.some((p) => p.toLowerCase() === s.toLowerCase())) && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                <span className="text-[11px] font-semibold text-slate-400">Custom:</span>
                                {selectedIngredients
                                    .filter((s) => !POPULAR_INGREDIENTS.some((p) => p.toLowerCase() === s.toLowerCase()))
                                    .map((ing) => (
                                        <button
                                            key={ing}
                                            type="button"
                                            onClick={() => toggleIngredient(ing)}
                                            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-600 text-white inline-flex items-center gap-1"
                                        >
                                            <span>{ing}</span>
                                            <X className="w-3 h-3" />
                                        </button>
                                    ))}
                            </div>
                        )}
                    </div>

                    {/* Kitchen Results */}
                    {kitchenResults && (
                        <div className="space-y-6">
                            {kitchenResults.ai_meals?.length > 0 && (
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <h3 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
                                            <Utensils className="w-4 h-4 text-emerald-600" />
                                            <span>Calorie-Matched Ideas (~{kitchenResults.target_calories} kcal target)</span>
                                        </h3>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        {kitchenResults.ai_meals.map((meal, idx) => (
                                            <div key={idx} className="card p-5 flex flex-col justify-between gap-4">
                                                <div className="space-y-3">
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div>
                                                            <h4 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base leading-snug">
                                                                {meal.name}
                                                            </h4>
                                                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                                                {meal.portion} · {meal.prep_time}
                                                            </p>
                                                        </div>
                                                        <span className="shrink-0 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40 inline-flex items-center gap-1">
                                                            <Flame className="w-3.5 h-3.5 text-amber-500" />
                                                            {meal.calories} kcal
                                                        </span>
                                                    </div>

                                                    <div className="grid grid-cols-3 gap-1.5 text-center">
                                                        <div className="p-2 rounded-xl bg-slate-50 dark:bg-white/5">
                                                            <span className="text-[10px] text-slate-400 block">Protein</span>
                                                            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{meal.protein}g</span>
                                                        </div>
                                                        <div className="p-2 rounded-xl bg-slate-50 dark:bg-white/5">
                                                            <span className="text-[10px] text-slate-400 block">Carbs</span>
                                                            <span className="text-xs font-bold text-sky-600 dark:text-sky-400">{meal.carbs}g</span>
                                                        </div>
                                                        <div className="p-2 rounded-xl bg-slate-50 dark:bg-white/5">
                                                            <span className="text-[10px] text-slate-400 block">Fat</span>
                                                            <span className="text-xs font-bold text-amber-600 dark:text-amber-400">{meal.fat}g</span>
                                                        </div>
                                                    </div>

                                                    {meal.steps?.length > 0 && (
                                                        <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-decimal list-inside">
                                                            {meal.steps.map((step, sIdx) => (
                                                                <li key={sIdx} className="leading-relaxed">{step}</li>
                                                            ))}
                                                        </ol>
                                                    )}
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={() => handleLogKitchenMeal(meal, idx)}
                                                    disabled={loggingMealIdx === idx || loggedMeals[idx]}
                                                    className={`w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
                                                        loggedMeals[idx]
                                                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                                            : 'btn-primary'
                                                    }`}
                                                >
                                                    {loggingMealIdx === idx ? (
                                                        <>
                                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                            <span>Logging...</span>
                                                        </>
                                                    ) : loggedMeals[idx] ? (
                                                        <>
                                                            <Check className="w-3.5 h-3.5" />
                                                            <span>Logged to Today&apos;s Diet</span>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Check className="w-3.5 h-3.5" />
                                                            <span>I Cooked &amp; Ate This (+10 🪙)</span>
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {kitchenResults.db_recipes?.length > 0 && (
                                <div className="space-y-3">
                                    <h3 className="text-sm font-bold text-slate-800 dark:text-white">
                                        Matching Recipes in Your Cookbook
                                    </h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                        {kitchenResults.db_recipes.map((rec) => (
                                            <Link
                                                key={rec.id}
                                                to={rec.is_premium && !isPremium ? '/subscription' : `/cookbook/${rec.id}`}
                                                className="card p-4 hover:border-emerald-400 transition-colors flex flex-col justify-between gap-2"
                                            >
                                                <div>
                                                    <h4 className="font-bold text-sm text-slate-900 dark:text-white line-clamp-1">{rec.name}</h4>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                                        {rec.calories} kcal · {rec.protein}g protein
                                                    </p>
                                                </div>
                                                <div className="flex items-center justify-between text-xs pt-1">
                                                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                                        Matches {rec.matched_count} item{rec.matched_count !== 1 ? 's' : ''}
                                                    </span>
                                                    <ChevronRight className="w-4 h-4 text-slate-400" />
                                                </div>
                                            </Link>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {(!kitchenResults.ai_meals?.length && !kitchenResults.db_recipes?.length) && (
                                <div className="card p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                                    No exact matches found for those ingredients. Try adding 1–2 common staples like Onion, Tomato, Oats, or Paneer.
                                </div>
                            )}
                        </div>
                    )}
                </div>
            ) : (
            <>

            {/* Stats bar */}
            <div className="flex items-center gap-4 text-sm text-slate-500 dark:text-white/40">
                <span className="font-bold">
                    {filteredRecipes?.length ?? 0}
                    <span className="font-normal ml-1">recipe{filteredRecipes?.length !== 1 ? 's' : ''}</span>
                </span>
                {isPremium && (
                    <span className="badge badge-gold inline-flex items-center gap-1.5">
                        <Crown className="w-3 h-3" /> Premium Access
                    </span>
                )}
            </div>

            {/* Recipe Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredRecipes?.map((recipe) => {
                    const isLocked = recipe.is_premium && !isPremium;

                    return (
                        <div key={recipe.id} className="card card-hover p-0 overflow-hidden group">
                            {/* Recipe Image */}
                            <div className="relative h-48 overflow-hidden rounded-t-[2rem]">
                                <img
                                    src={recipe.image_url || 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&q=80&w=400'}
                                    alt={recipe.name}
                                    loading="lazy"
                                    decoding="async"
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                />
                                {/* Gradient overlay */}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />

                                {/* Premium badge */}
                                {recipe.is_premium && (
                                    <div className="absolute top-3 right-3 bg-amber-500 text-white px-2.5 py-1 rounded-xl text-[10px] font-black flex items-center gap-1 shadow-lg shadow-amber-500/30 uppercase tracking-wider">
                                        <Crown className="w-3 h-3" />
                                        Premium
                                    </div>
                                )}

                                {/* Title overlay on image */}
                                <div className="absolute bottom-4 left-4 right-4">
                                    <span className="text-[10px] font-black bg-emerald-600/90 text-white px-2.5 py-1 rounded-lg uppercase tracking-widest backdrop-blur-sm">
                                        Healthy
                                    </span>
                                    <h3 className="text-lg font-black text-white mt-1.5 tracking-tight line-clamp-1 drop-shadow">
                                        {recipe.name}
                                    </h3>
                                </div>
                            </div>

                            {/* Card Body */}
                            <div className="p-5">
                                <p className="text-gray-500 dark:text-white/50 text-sm line-clamp-2 mb-4 leading-relaxed">
                                    {recipe.description}
                                </p>

                                {/* Meta row */}
                                <div className="flex items-center justify-between text-xs font-bold text-gray-400 dark:text-white/40 mb-5">
                                    <div className="flex items-center gap-1.5 text-orange-500">
                                        <Flame className="w-3.5 h-3.5" />
                                        <span>{Math.round(recipe.calories || 0)} kcal</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 text-[#40916c]">
                                        <Clock className="w-3.5 h-3.5" />
                                        <span>15–20 min</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 text-gray-400 dark:text-white/30">
                                        <BookOpen className="w-3.5 h-3.5" />
                                        <span>{recipe.ingredients?.length || 0} ingredients</span>
                                    </div>
                                </div>

                                {/* CTA Button */}
                                {isLocked ? (
                                    <Link
                                        to="/subscription"
                                        className="w-full flex items-center justify-center gap-2 py-3 bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 rounded-2xl font-bold text-sm border-2 border-amber-200 dark:border-amber-800/50 hover:bg-amber-500 hover:text-white hover:border-amber-500 dark:hover:bg-amber-500 dark:hover:text-white transition-all"
                                    >
                                        <Lock className="w-4 h-4" />
                                        Upgrade to Unlock
                                    </Link>
                                ) : (
                                    <Link
                                        to={`/cookbook/${recipe.id}`}
                                        className="btn-primary w-full text-sm py-3"
                                    >
                                        View Full Recipe
                                        <ChevronRight className="w-4 h-4" />
                                    </Link>
                                )}
                            </div>
                        </div>
                    );
                })}

                {/* Empty State */}
                {filteredRecipes?.length === 0 && (
                    <div className="col-span-full">
                        <div className="card flex flex-col items-center py-16 gap-4 text-gray-400 dark:text-white/30">
                            <BookOpen className="w-14 h-14 opacity-30" />
                            <p className="font-bold text-lg">No recipes found</p>
                            <p className="text-sm">Try a different search term</p>
                            {searchTerm && (
                                <button
                                    onClick={() => setSearchTerm('')}
                                    className="btn-secondary mt-2 text-sm py-2 px-6"
                                >
                                    Clear Search
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>
            </>
            )}
        </div>
    );
};

export default Cookbook;
