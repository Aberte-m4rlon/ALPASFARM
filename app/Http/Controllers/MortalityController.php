<?php

namespace App\Http\Controllers;

use App\Models\Animal;
use App\Models\MortalityRecord;
use Illuminate\Http\Request;

class MortalityController extends Controller
{
    public function index()
    {
        $records = MortalityRecord::with('animal')
            ->orderBy('date_of_death', 'desc')
            ->paginate(15);

        $totalDeaths = MortalityRecord::count();
        $totalAnimals = Animal::count();
        $mortalityRate = $totalAnimals > 0 ? round(($totalDeaths / $totalAnimals) * 100, 1) : 0;

        $causeBreakdown = MortalityRecord::selectRaw('category, COUNT(*) as count')
            ->groupBy('category')
            ->pluck('count', 'category');

        $monthlyTrend = MortalityRecord::selectRaw('MONTH(date_of_death) as month, YEAR(date_of_death) as year, COUNT(*) as count')
            ->groupByRaw('YEAR(date_of_death), MONTH(date_of_death)')
            ->orderByRaw('YEAR(date_of_death), MONTH(date_of_death)')
            ->get();

        return view('mortality.index', compact('records', 'totalDeaths', 'mortalityRate', 'causeBreakdown', 'monthlyTrend'));
    }

    public function create()
    {
        $animals = Animal::where('status', 'alive')->orderBy('tag_id')->get();
        return view('mortality.create', compact('animals'));
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'animal_id' => 'required|exists:animals,id',
            'date_of_death' => 'required|date',
            'cause_of_death' => 'required|string|max:255',
            'category' => 'required|in:disease,predator,accident,birth_complication,old_age,unknown,other',
            'symptoms_before_death' => 'nullable|string',
            'diagnosed_by' => 'nullable|string|max:255',
            'was_under_treatment' => 'boolean',
            'prevention_notes' => 'nullable|string',
            'notes' => 'nullable|string',
        ]);

        $animal = Animal::find($validated['animal_id']);
        $validated['age_at_death'] = $animal->age;

        MortalityRecord::create($validated);

        $animal->update(['status' => 'deceased']);

        return redirect()->route('mortality.index')
            ->with('success', 'Mortality record added. Animal status updated to deceased.');
    }
}
