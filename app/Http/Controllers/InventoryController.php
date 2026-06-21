<?php

namespace App\Http\Controllers;

use App\Models\InventoryItem;
use Illuminate\Http\Request;

class InventoryController extends Controller
{
    public function index()
    {
        $items = InventoryItem::orderBy('name')->paginate(15);

        $lowStockItems = InventoryItem::whereColumn('quantity', '<=', 'minimum_stock')->get();
        $expiringItems = InventoryItem::where('expiration_date', '<=', now()->addDays(30))
            ->where('expiration_date', '>=', now())
            ->get();
        $expiredItems = InventoryItem::where('expiration_date', '<', now())->get();

        return view('inventory.index', compact('items', 'lowStockItems', 'expiringItems', 'expiredItems'));
    }

    public function create()
    {
        return view('inventory.create');
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'category' => 'required|in:medicine,vaccine,supplement,equipment,feed_additive,other',
            'quantity' => 'required|numeric|min:0',
            'unit' => 'required|string|max:50',
            'minimum_stock' => 'nullable|numeric|min:0',
            'expiration_date' => 'nullable|date',
            'batch_number' => 'nullable|string|max:255',
            'supplier' => 'nullable|string|max:255',
            'cost_per_unit' => 'nullable|numeric|min:0',
            'storage_location' => 'nullable|string|max:255',
            'notes' => 'nullable|string',
        ]);

        InventoryItem::create($validated);

        return redirect()->route('inventory.index')
            ->with('success', 'Inventory item added successfully.');
    }

    public function edit(InventoryItem $inventory)
    {
        $item = $inventory;
        return view('inventory.edit', compact('item'));
    }

    public function update(Request $request, InventoryItem $inventory)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'category' => 'required|in:medicine,vaccine,supplement,equipment,feed_additive,other',
            'quantity' => 'required|numeric|min:0',
            'unit' => 'required|string|max:50',
            'minimum_stock' => 'nullable|numeric|min:0',
            'expiration_date' => 'nullable|date',
            'batch_number' => 'nullable|string|max:255',
            'supplier' => 'nullable|string|max:255',
            'cost_per_unit' => 'nullable|numeric|min:0',
            'storage_location' => 'nullable|string|max:255',
            'notes' => 'nullable|string',
        ]);

        $inventory->update($validated);

        return redirect()->route('inventory.index')
            ->with('success', 'Inventory item updated successfully.');
    }

    public function destroy(InventoryItem $inventory)
    {
        $inventory->delete();

        return redirect()->route('inventory.index')
            ->with('success', 'Inventory item deleted.');
    }
}
