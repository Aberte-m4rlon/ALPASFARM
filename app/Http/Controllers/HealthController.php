<?php

namespace App\Http\Controllers;

use App\Models\Animal;
use App\Models\Deworming;
use App\Models\DiseaseRecord;
use App\Models\HealthAlert;
use App\Models\MedicineRecord;
use App\Models\Vaccination;
use App\Models\VetVisit;
use Illuminate\Http\Request;

class HealthController extends Controller
{
    public function index()
    {
        $upcomingVaccinations = Vaccination::where('next_due_date', '>=', now())
            ->where('next_due_date', '<=', now()->addDays(30))
            ->with('animal')
            ->orderBy('next_due_date')
            ->get();

        $upcomingDewormings = Deworming::where('next_due_date', '>=', now())
            ->where('next_due_date', '<=', now()->addDays(30))
            ->with('animal')
            ->orderBy('next_due_date')
            ->get();

        $activeDiseases = DiseaseRecord::where('outcome', 'ongoing')
            ->with('animal')
            ->get();

        $recentAlerts = HealthAlert::where('is_dismissed', false)
            ->orderBy('created_at', 'desc')
            ->limit(10)
            ->get();

        return view('health.index', compact(
            'upcomingVaccinations', 'upcomingDewormings', 'activeDiseases', 'recentAlerts'
        ));
    }

    // Vaccinations
    public function vaccinations()
    {
        $vaccinations = Vaccination::with('animal')
            ->orderBy('date_administered', 'desc')
            ->paginate(15);

        return view('health.vaccinations.index', compact('vaccinations'));
    }

    public function createVaccination()
    {
        $animals = Animal::where('status', 'alive')->orderBy('tag_id')->get();
        return view('health.vaccinations.create', compact('animals'));
    }

    public function storeVaccination(Request $request)
    {
        $validated = $request->validate([
            'animal_id' => 'required|exists:animals,id',
            'vaccine_name' => 'required|string|max:255',
            'date_administered' => 'required|date',
            'next_due_date' => 'nullable|date|after:date_administered',
            'administered_by' => 'nullable|string|max:255',
            'notes' => 'nullable|string',
        ]);

        Vaccination::create($validated);

        if ($validated['next_due_date']) {
            $animal = Animal::find($validated['animal_id']);
            HealthAlert::create([
                'animal_id' => $validated['animal_id'],
                'type' => 'vaccination',
                'title' => 'Vaccination Due',
                'message' => "{$animal->tag_id} is due for {$validated['vaccine_name']} vaccination.",
                'due_date' => $validated['next_due_date'],
                'priority' => 'high',
            ]);
        }

        return redirect()->route('health.vaccinations')
            ->with('success', 'Vaccination record added successfully.');
    }

    // Dewormings
    public function dewormings()
    {
        $dewormings = Deworming::with('animal')
            ->orderBy('date_administered', 'desc')
            ->paginate(15);

        return view('health.dewormings.index', compact('dewormings'));
    }

    public function createDeworming()
    {
        $animals = Animal::where('status', 'alive')->orderBy('tag_id')->get();
        return view('health.dewormings.create', compact('animals'));
    }

    public function storeDeworming(Request $request)
    {
        $validated = $request->validate([
            'animal_id' => 'required|exists:animals,id',
            'product_name' => 'required|string|max:255',
            'date_administered' => 'required|date',
            'next_due_date' => 'nullable|date|after:date_administered',
            'dosage' => 'nullable|string|max:255',
            'administered_by' => 'nullable|string|max:255',
            'notes' => 'nullable|string',
        ]);

        Deworming::create($validated);

        if ($validated['next_due_date']) {
            $animal = Animal::find($validated['animal_id']);
            HealthAlert::create([
                'animal_id' => $validated['animal_id'],
                'type' => 'deworming',
                'title' => 'Deworming Due',
                'message' => "{$animal->tag_id} is due for deworming.",
                'due_date' => $validated['next_due_date'],
                'priority' => 'medium',
            ]);
        }

        return redirect()->route('health.dewormings')
            ->with('success', 'Deworming record added successfully.');
    }

    // Medicine Records
    public function medicines()
    {
        $medicines = MedicineRecord::with('animal')
            ->orderBy('start_date', 'desc')
            ->paginate(15);

        return view('health.medicines.index', compact('medicines'));
    }

    public function createMedicine()
    {
        $animals = Animal::where('status', 'alive')->orderBy('tag_id')->get();
        return view('health.medicines.create', compact('animals'));
    }

    public function storeMedicine(Request $request)
    {
        $validated = $request->validate([
            'animal_id' => 'required|exists:animals,id',
            'medicine_name' => 'required|string|max:255',
            'dosage' => 'nullable|string|max:255',
            'route' => 'nullable|in:oral,injection,topical',
            'start_date' => 'required|date',
            'end_date' => 'nullable|date|after_or_equal:start_date',
            'prescribed_by' => 'nullable|string|max:255',
            'reason' => 'nullable|string',
            'notes' => 'nullable|string',
        ]);

        MedicineRecord::create($validated);

        return redirect()->route('health.medicines')
            ->with('success', 'Medicine record added successfully.');
    }

    // Disease Records
    public function diseases()
    {
        $diseases = DiseaseRecord::with('animal')
            ->orderBy('date_diagnosed', 'desc')
            ->paginate(15);

        return view('health.diseases.index', compact('diseases'));
    }

    public function createDisease()
    {
        $animals = Animal::where('status', 'alive')->orderBy('tag_id')->get();
        return view('health.diseases.create', compact('animals'));
    }

    public function storeDisease(Request $request)
    {
        $validated = $request->validate([
            'animal_id' => 'required|exists:animals,id',
            'disease_name' => 'required|string|max:255',
            'date_diagnosed' => 'required|date',
            'date_recovered' => 'nullable|date|after_or_equal:date_diagnosed',
            'severity' => 'required|in:mild,moderate,severe,critical',
            'treatment' => 'nullable|string|max:255',
            'outcome' => 'required|in:recovered,ongoing,chronic,fatal',
            'symptoms' => 'nullable|string',
            'notes' => 'nullable|string',
        ]);

        DiseaseRecord::create($validated);

        if ($validated['severity'] === 'severe' || $validated['severity'] === 'critical') {
            $animal = Animal::find($validated['animal_id']);
            HealthAlert::create([
                'animal_id' => $validated['animal_id'],
                'type' => 'disease',
                'title' => 'Critical Disease Alert',
                'message' => "{$animal->tag_id} diagnosed with {$validated['disease_name']} ({$validated['severity']}).",
                'priority' => 'critical',
            ]);
        }

        return redirect()->route('health.diseases')
            ->with('success', 'Disease record added successfully.');
    }

    // Vet Visits
    public function vetVisits()
    {
        $vetVisits = VetVisit::with('animal')
            ->orderBy('visit_date', 'desc')
            ->paginate(15);

        return view('health.vet-visits.index', compact('vetVisits'));
    }

    public function createVetVisit()
    {
        $animals = Animal::where('status', 'alive')->orderBy('tag_id')->get();
        return view('health.vet-visits.create', compact('animals'));
    }

    public function storeVetVisit(Request $request)
    {
        $validated = $request->validate([
            'animal_id' => 'required|exists:animals,id',
            'visit_date' => 'required|date',
            'vet_name' => 'nullable|string|max:255',
            'clinic_name' => 'nullable|string|max:255',
            'reason' => 'required|string|max:255',
            'diagnosis' => 'nullable|string',
            'treatment' => 'nullable|string',
            'cost' => 'nullable|numeric|min:0',
            'follow_up_date' => 'nullable|date|after:visit_date',
            'notes' => 'nullable|string',
        ]);

        VetVisit::create($validated);

        if ($validated['follow_up_date']) {
            $animal = Animal::find($validated['animal_id']);
            HealthAlert::create([
                'animal_id' => $validated['animal_id'],
                'type' => 'vet_visit',
                'title' => 'Vet Follow-up Due',
                'message' => "{$animal->tag_id} has a vet follow-up appointment.",
                'due_date' => $validated['follow_up_date'],
                'priority' => 'medium',
            ]);
        }

        return redirect()->route('health.vet-visits')
            ->with('success', 'Vet visit record added successfully.');
    }

    // Health Alerts
    public function alerts()
    {
        $alerts = HealthAlert::with('animal')
            ->where('is_dismissed', false)
            ->orderByRaw("FIELD(priority, 'critical', 'high', 'medium', 'low')")
            ->orderBy('due_date')
            ->paginate(20);

        return view('health.alerts', compact('alerts'));
    }

    public function dismissAlert(HealthAlert $alert)
    {
        $alert->update(['is_dismissed' => true]);

        return back()->with('success', 'Alert dismissed.');
    }

    public function markAlertRead(HealthAlert $alert)
    {
        $alert->update(['is_read' => true]);

        return back()->with('success', 'Alert marked as read.');
    }
}
