<?php

namespace App\Http\Controllers;

use App\Models\Animal;
use Illuminate\Http\Request;

class LineageController extends Controller
{
    public function index()
    {
        $animals = Animal::with(['father', 'mother'])
            ->orderBy('tag_id')
            ->paginate(20);

        return view('lineage.index', compact('animals'));
    }

    public function show(Animal $animal)
    {
        $tree = $this->buildFamilyTree($animal, 3);

        return view('lineage.show', compact('animal', 'tree'));
    }

    private function buildFamilyTree(Animal $animal, int $depth = 3): array
    {
        if ($depth <= 0) {
            return [
                'animal' => $animal,
                'children' => [],
                'father' => null,
                'mother' => null,
            ];
        }

        $father = $animal->father;
        $mother = $animal->mother;
        $children = Animal::where('father_id', $animal->id)
            ->orWhere('mother_id', $animal->id)
            ->get();

        return [
            'animal' => $animal,
            'father' => $father ? $this->buildFamilyTree($father, $depth - 1) : null,
            'mother' => $mother ? $this->buildFamilyTree($mother, $depth - 1) : null,
            'children' => $children->map(function ($child) {
                return [
                    'animal' => $child,
                    'children' => [],
                ];
            })->toArray(),
        ];
    }

    public function checkInbreeding(Request $request)
    {
        $validated = $request->validate([
            'sire_id' => 'required|exists:animals,id',
            'dam_id' => 'required|exists:animals,id',
        ]);

        $sire = Animal::find($validated['sire_id']);
        $dam = Animal::find($validated['dam_id']);

        $sireAncestors = $this->getAncestors($sire, 4);
        $damAncestors = $this->getAncestors($dam, 4);

        $commonAncestors = array_intersect($sireAncestors, $damAncestors);

        $inbreedingRisk = count($commonAncestors) > 0;

        return response()->json([
            'inbreeding_risk' => $inbreedingRisk,
            'common_ancestors' => $commonAncestors,
            'risk_level' => count($commonAncestors) > 2 ? 'high' : (count($commonAncestors) > 0 ? 'moderate' : 'low'),
        ]);
    }

    private function getAncestors(Animal $animal, int $depth = 4): array
    {
        $ancestors = [];

        if ($depth <= 0) {
            return $ancestors;
        }

        if ($animal->father_id) {
            $ancestors[] = $animal->father_id;
            $father = Animal::find($animal->father_id);
            if ($father) {
                $ancestors = array_merge($ancestors, $this->getAncestors($father, $depth - 1));
            }
        }

        if ($animal->mother_id) {
            $ancestors[] = $animal->mother_id;
            $mother = Animal::find($animal->mother_id);
            if ($mother) {
                $ancestors = array_merge($ancestors, $this->getAncestors($mother, $depth - 1));
            }
        }

        return $ancestors;
    }
}
