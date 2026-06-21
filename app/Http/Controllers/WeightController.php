<?php

namespace App\Http\Controllers;

use App\Models\Animal;
use App\Models\WeightRecord;
use Illuminate\Http\Request;

class WeightController extends Controller
{
    public function index()
    {
        $animals = Animal::where('status', 'alive')
            ->withCount('weightRecords')
            ->with(['weightRecords' => function ($q) {
                $q->orderBy('recorded_date', 'desc')->limit(1);
            }])
            ->paginate(15);

        return view('weight.index', compact('animals'));
    }

    public function show(Animal $animal)
    {
        $records = $animal->weightRecords()->orderBy('recorded_date')->get();

        $prediction = null;
        if ($records->count() >= 3) {
            $prediction = $this->predictWeight($records);
        }

        return view('weight.show', compact('animal', 'records', 'prediction'));
    }

    public function create()
    {
        $animals = Animal::where('status', 'alive')->orderBy('tag_id')->get();
        return view('weight.create', compact('animals'));
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'animal_id' => 'required|exists:animals,id',
            'weight' => 'required|numeric|min:0.01',
            'recorded_date' => 'required|date',
            'notes' => 'nullable|string',
        ]);

        WeightRecord::create($validated);

        $animal = Animal::find($validated['animal_id']);
        $animal->update(['current_weight' => $validated['weight']]);

        return redirect()->route('weight.show', $animal)
            ->with('success', 'Weight record added successfully.');
    }

    private function predictWeight($records)
    {
        if ($records->count() < 3) {
            return null;
        }

        $n = $records->count();
        $xValues = [];
        $yValues = [];
        $firstDate = $records->first()->recorded_date;

        foreach ($records as $record) {
            $xValues[] = $firstDate->diffInDays($record->recorded_date);
            $yValues[] = (float) $record->weight;
        }

        $sumX = array_sum($xValues);
        $sumY = array_sum($yValues);
        $sumXY = 0;
        $sumX2 = 0;

        for ($i = 0; $i < $n; $i++) {
            $sumXY += $xValues[$i] * $yValues[$i];
            $sumX2 += $xValues[$i] * $xValues[$i];
        }

        $denominator = ($n * $sumX2 - $sumX * $sumX);
        if ($denominator == 0) {
            return null;
        }

        $slope = ($n * $sumXY - $sumX * $sumY) / $denominator;
        $intercept = ($sumY - $slope * $sumX) / $n;

        $currentWeight = end($yValues);
        $dailyGain = $slope;
        $currentDay = end($xValues);

        $predictions = [];
        $targetWeights = [25, 30, 35, 40, 45, 50];

        foreach ($targetWeights as $target) {
            if ($target > $currentWeight && $dailyGain > 0) {
                $daysNeeded = ceil(($target - $currentWeight) / $dailyGain);
                $predictions[] = [
                    'target_weight' => $target,
                    'days_needed' => $daysNeeded,
                    'estimated_date' => now()->addDays($daysNeeded)->format('M d, Y'),
                ];
            }
        }

        return [
            'daily_gain' => round($dailyGain, 4),
            'monthly_gain' => round($dailyGain * 30, 2),
            'current_weight' => $currentWeight,
            'predictions' => $predictions,
            'is_underweight' => $dailyGain < 0,
        ];
    }
}
