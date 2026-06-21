<?php

namespace App\Http\Controllers;

use App\Models\Animal;
use App\Models\BreedingOffspring;
use App\Models\BreedingRecord;
use Illuminate\Http\Request;

class BreedingController extends Controller
{
    public function index()
    {
        $records = BreedingRecord::with(['sire', 'dam', 'offspring.animal'])
            ->orderBy('mating_date', 'desc')
            ->paginate(15);

        $totalBreedings = BreedingRecord::count();
        $successfulBreedings = BreedingRecord::where('status', 'delivered')->count();
        $pregnantNow = BreedingRecord::where('status', 'pregnant')->count();
        $successRate = $totalBreedings > 0 ? round(($successfulBreedings / $totalBreedings) * 100, 1) : 0;

        return view('breeding.index', compact('records', 'totalBreedings', 'successfulBreedings', 'pregnantNow', 'successRate'));
    }

    public function create()
    {
        $sires = Animal::where('gender', 'male')->where('status', 'alive')->orderBy('tag_id')->get();
        $dams = Animal::where('gender', 'female')->where('status', 'alive')->orderBy('tag_id')->get();

        return view('breeding.create', compact('sires', 'dams'));
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'sire_id' => 'required|exists:animals,id',
            'dam_id' => 'required|exists:animals,id|different:sire_id',
            'mating_date' => 'required|date',
            'expected_birth_date' => 'nullable|date|after:mating_date',
            'status' => 'required|in:mated,pregnant,delivered,failed,aborted',
            'notes' => 'nullable|string',
        ]);

        BreedingRecord::create($validated);

        return redirect()->route('breeding.index')
            ->with('success', 'Breeding record created successfully.');
    }

    public function show(BreedingRecord $breeding)
    {
        $breeding->load(['sire', 'dam', 'offspring.animal']);

        return view('breeding.show', compact('breeding'));
    }

    public function edit(BreedingRecord $breeding)
    {
        $sires = Animal::where('gender', 'male')->where('status', 'alive')->orderBy('tag_id')->get();
        $dams = Animal::where('gender', 'female')->where('status', 'alive')->orderBy('tag_id')->get();
        $animals = Animal::where('status', 'alive')->orderBy('tag_id')->get();

        return view('breeding.edit', compact('breeding', 'sires', 'dams', 'animals'));
    }

    public function update(Request $request, BreedingRecord $breeding)
    {
        $validated = $request->validate([
            'sire_id' => 'required|exists:animals,id',
            'dam_id' => 'required|exists:animals,id|different:sire_id',
            'mating_date' => 'required|date',
            'expected_birth_date' => 'nullable|date|after:mating_date',
            'actual_birth_date' => 'nullable|date',
            'status' => 'required|in:mated,pregnant,delivered,failed,aborted',
            'offspring_count' => 'nullable|integer|min:0',
            'live_births' => 'nullable|integer|min:0',
            'stillbirths' => 'nullable|integer|min:0',
            'complications' => 'nullable|string',
            'notes' => 'nullable|string',
        ]);

        $breeding->update($validated);

        return redirect()->route('breeding.show', $breeding)
            ->with('success', 'Breeding record updated successfully.');
    }

    public function destroy(BreedingRecord $breeding)
    {
        $breeding->delete();

        return redirect()->route('breeding.index')
            ->with('success', 'Breeding record deleted.');
    }
}
