<?php

namespace App\Http\Controllers;

use App\Models\Animal;
use App\Models\FeedInventory;
use App\Models\FeedRecord;
use App\Models\FeedType;
use Illuminate\Http\Request;

class FeedController extends Controller
{
    public function index()
    {
        $feedTypes = FeedType::withCount('feedRecords')
            ->with(['inventory', 'feedRecords' => function ($q) {
                $q->selectRaw('feed_type_id, SUM(quantity_given) as total_given')
                  ->groupBy('feed_type_id');
            }])
            ->get();

        $totalFeedCost = FeedInventory::sum('purchase_cost');
        $monthlyUsage = FeedRecord::whereMonth('feed_date', now()->month)
            ->whereYear('feed_date', now()->year)
            ->sum('quantity_given');

        $feedRecords = FeedRecord::with(['feedType', 'animal', 'fedByUser'])
            ->orderBy('feed_date', 'desc')
            ->paginate(15);

        return view('feed.index', compact('feedTypes', 'totalFeedCost', 'monthlyUsage', 'feedRecords'));
    }

    public function createType()
    {
        return view('feed.create-type');
    }

    public function storeType(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'unit' => 'required|string|max:50',
            'cost_per_unit' => 'required|numeric|min:0',
            'description' => 'nullable|string',
        ]);

        FeedType::create($validated);

        return redirect()->route('feed.index')
            ->with('success', 'Feed type added successfully.');
    }

    public function createInventory()
    {
        $feedTypes = FeedType::all();
        return view('feed.create-inventory', compact('feedTypes'));
    }

    public function storeInventory(Request $request)
    {
        $validated = $request->validate([
            'feed_type_id' => 'required|exists:feed_types,id',
            'quantity' => 'required|numeric|min:0',
            'minimum_stock' => 'nullable|numeric|min:0',
            'expiration_date' => 'nullable|date',
            'batch_number' => 'nullable|string|max:255',
            'supplier' => 'nullable|string|max:255',
            'purchase_date' => 'nullable|date',
            'purchase_cost' => 'nullable|numeric|min:0',
        ]);

        FeedInventory::create($validated);

        return redirect()->route('feed.index')
            ->with('success', 'Feed inventory added successfully.');
    }

    public function createRecord()
    {
        $feedTypes = FeedType::all();
        $animals = Animal::where('status', 'alive')->orderBy('tag_id')->get();

        return view('feed.create-record', compact('feedTypes', 'animals'));
    }

    public function storeRecord(Request $request)
    {
        $validated = $request->validate([
            'feed_type_id' => 'required|exists:feed_types,id',
            'animal_id' => 'nullable|exists:animals,id',
            'pen_group' => 'nullable|string|max:255',
            'quantity_given' => 'required|numeric|min:0.01',
            'feed_date' => 'required|date',
            'time_of_day' => 'nullable|in:morning,afternoon,evening',
            'notes' => 'nullable|string',
        ]);

        $validated['fed_by'] = auth()->id();

        FeedRecord::create($validated);

        return redirect()->route('feed.index')
            ->with('success', 'Feed record added successfully.');
    }

    public function analytics()
    {
        $monthlyData = FeedRecord::selectRaw('MONTH(feed_date) as month, YEAR(feed_date) as year, SUM(quantity_given) as total_quantity')
            ->groupByRaw('YEAR(feed_date), MONTH(feed_date)')
            ->orderByRaw('YEAR(feed_date), MONTH(feed_date)')
            ->get();

        $feedEfficiency = [];
        $feedTypes = FeedType::all();

        foreach ($feedTypes as $type) {
            $totalFed = FeedRecord::where('feed_type_id', $type->id)->sum('quantity_given');
            $feedEfficiency[] = [
                'name' => $type->name,
                'total_fed' => $totalFed,
                'cost' => $totalFed * $type->cost_per_unit,
            ];
        }

        return view('feed.analytics', compact('monthlyData', 'feedEfficiency'));
    }
}
