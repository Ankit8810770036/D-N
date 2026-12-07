<?php

namespace App\Services;

use Illuminate\Database\Eloquent\Builder;

class HealthGuidanceService
{
    /**
     * Normalize user-supplied condition or allergy entries (deduplicated, trimmed, safe).
     */
    public function normalizeList(?array $items): array
    {
        if (empty($items)) {
            return [];
        }

        $seen = [];
        $result = [];

        foreach ($items as $item) {
            $clean = trim(preg_replace('/\s+/', ' ', strip_tags((string) $item)));
            if (mb_strlen($clean) < 2) {
                continue;
            }
            $key = strtolower($clean);
            if (!isset($seen[$key])) {
                $seen[$key] = true;
                $result[] = $clean;
            }
        }

        return array_slice($result, 0, 15);
    }

    /**
     * Apply both built-in and custom medical condition + allergy filters to a Food query.
     */
    public function applyMedicalAndAllergyFilters(Builder $foodQuery, array $diseases, array $allergies): void
    {
        foreach ($diseases as $disease) {
            $key = strtolower(trim((string) $disease));

            if ($key === 'diabetes' || str_contains($key, 'sugar') || str_contains($key, 'insulin') || str_contains($key, 'prediabet')) {
                $foodQuery->where(function ($q) {
                    $q->whereNull('glycemic_index')->orWhere('glycemic_index', '<=', 55);
                });
            }

            if ($key === 'hypertension' || str_contains($key, 'bp') || str_contains($key, 'blood pressure') || str_contains($key, 'kidney') || str_contains($key, 'renal')) {
                $foodQuery->where('is_low_sodium', true);
            }

            if ($key === 'thyroid' || str_contains($key, 'hypothyroid') || str_contains($key, 'hyperthyroid')) {
                $foodQuery->where('is_thyroid_friendly', true);
            }

            if ($key === 'heart_disease' || str_contains($key, 'heart') || str_contains($key, 'cholesterol') || str_contains($key, 'fatty liver') || str_contains($key, 'liver')) {
                $foodQuery->where('is_heart_friendly', true);
            }

            if ($key === 'pcod' || str_contains($key, 'pcos')) {
                $foodQuery->where('is_pcod_friendly', true);
            }

            if (str_contains($key, 'celiac')) {
                $foodQuery->where(function ($q) {
                    $q->whereNull('allergens')->orWhereJsonDoesntContain('allergens', 'gluten');
                });
            }

            if (str_contains($key, 'lactose')) {
                $foodQuery->where(function ($q) {
                    $q->whereNull('allergens')->orWhereJsonDoesntContain('allergens', 'dairy');
                });
            }
        }

        foreach ($allergies as $allergy) {
            $clean = strtolower(trim((string) $allergy));
            if ($clean === '') {
                continue;
            }

            $allergyAliases = $this->expandAllergyAliases($clean);

            $foodQuery->where(function ($q) use ($allergyAliases) {
                foreach ($allergyAliases as $term) {
                    $q->where(function ($sub) use ($term) {
                        $sub->whereNull('allergens')
                            ->orWhereJsonDoesntContain('allergens', $term);
                    });
                    $q->whereRaw('LOWER(name) NOT LIKE ?', ['%' . $term . '%']);
                }
            });
        }
    }

    private function expandAllergyAliases(string $term): array
    {
        $map = [
            'dairy'     => ['dairy', 'milk', 'paneer', 'curd', 'dahi', 'ghee', 'butter', 'cheese', 'lassi'],
            'lactose'   => ['dairy', 'milk', 'paneer', 'curd', 'dahi', 'cheese', 'lassi'],
            'gluten'    => ['gluten', 'wheat', 'roti', 'chapati', 'phulka', 'dalia', 'bread', 'barley', 'upma'],
            'nuts'      => ['nuts', 'almond', 'badam', 'cashew', 'walnut', 'pistachio', 'pista', 'peanut'],
            'peanut'    => ['peanut', 'peanuts', 'nuts'],
            'peanuts'   => ['peanuts', 'peanut', 'nuts'],
            'soy'       => ['soy', 'soya', 'tofu'],
            'eggs'      => ['eggs', 'egg'],
            'egg'       => ['egg', 'eggs'],
            'shellfish' => ['shellfish', 'prawn', 'shrimp', 'crab'],
            'sesame'    => ['sesame', 'til'],
            'caffeine'  => ['caffeine', 'coffee', 'tea'],
        ];

        return $map[$term] ?? [$term];
    }
}
