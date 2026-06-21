<?php

namespace App\Http\Controllers;

use App\Models\Animal;
use Illuminate\Http\Request;
use SimpleSoftwareIO\QrCode\Facades\QrCode;

class AnimalController extends Controller
{
    public function index(Request $request)
    {
        $query = Animal::query();

        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }
        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }
        if ($request->filled('gender')) {
            $query->where('gender', $request->gender);
        }
        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('tag_id', 'like', "%{$search}%")
                  ->orWhere('name', 'like', "%{$search}%")
                  ->orWhere('breed', 'like', "%{$search}%");
            });
        }

        $animals = $query->orderBy('created_at', 'desc')->paginate(15);

        return view('animals.index', compact('animals'));
    }

    public function create()
    {
        $males = Animal::where('gender', 'male')->where('status', 'alive')->get();
        $females = Animal::where('gender', 'female')->where('status', 'alive')->get();

        return view('animals.create', compact('males', 'females'));
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'tag_id' => 'required|string|unique:animals,tag_id',
            'name' => 'nullable|string|max:255',
            'type' => 'required|in:goat,sheep,cattle,pig,chicken,other',
            'breed' => 'nullable|string|max:255',
            'gender' => 'required|in:male,female',
            'date_of_birth' => 'nullable|date',
            'current_weight' => 'nullable|numeric|min:0',
            'status' => 'required|in:alive,sold,deceased,transferred',
            'pen_location' => 'nullable|string|max:255',
            'color' => 'nullable|string|max:255',
            'father_id' => 'nullable|exists:animals,id',
            'mother_id' => 'nullable|exists:animals,id',
            'acquisition_date' => 'nullable|date',
            'acquisition_type' => 'required|in:born,purchased,donated,transferred',
            'purchase_price' => 'nullable|numeric|min:0',
            'notes' => 'nullable|string',
        ]);

        $animal = Animal::create($validated);

        return redirect()->route('animals.show', $animal)
            ->with('success', "Animal {$animal->tag_id} registered successfully.");
    }

    public function show(Animal $animal)
    {
        $animal->load([
            'father', 'mother', 'vaccinations', 'dewormings',
            'medicineRecords', 'diseaseRecords', 'vetVisits',
            'weightRecords', 'feedRecords.feedType',
        ]);

        return view('animals.show', compact('animal'));
    }

    public function edit(Animal $animal)
    {
        $males = Animal::where('gender', 'male')->where('status', 'alive')->where('id', '!=', $animal->id)->get();
        $females = Animal::where('gender', 'female')->where('status', 'alive')->where('id', '!=', $animal->id)->get();

        return view('animals.edit', compact('animal', 'males', 'females'));
    }

    public function update(Request $request, Animal $animal)
    {
        $validated = $request->validate([
            'tag_id' => 'required|string|unique:animals,tag_id,' . $animal->id,
            'name' => 'nullable|string|max:255',
            'type' => 'required|in:goat,sheep,cattle,pig,chicken,other',
            'breed' => 'nullable|string|max:255',
            'gender' => 'required|in:male,female',
            'date_of_birth' => 'nullable|date',
            'current_weight' => 'nullable|numeric|min:0',
            'status' => 'required|in:alive,sold,deceased,transferred',
            'pen_location' => 'nullable|string|max:255',
            'color' => 'nullable|string|max:255',
            'father_id' => 'nullable|exists:animals,id',
            'mother_id' => 'nullable|exists:animals,id',
            'acquisition_date' => 'nullable|date',
            'acquisition_type' => 'required|in:born,purchased,donated,transferred',
            'purchase_price' => 'nullable|numeric|min:0',
            'notes' => 'nullable|string',
        ]);

        $animal->update($validated);

        return redirect()->route('animals.show', $animal)
            ->with('success', "Animal {$animal->tag_id} updated successfully.");
    }

    public function destroy(Animal $animal)
    {
        $tagId = $animal->tag_id;
        $animal->delete();

        return redirect()->route('animals.index')
            ->with('success', "Animal {$tagId} deleted successfully.");
    }

    public function qrCode(Animal $animal)
    {
        $url = route('animals.show', $animal);
        $qr = QrCode::size(300)->generate($url);

        return view('animals.qrcode', compact('animal', 'qr'));
    }
}
