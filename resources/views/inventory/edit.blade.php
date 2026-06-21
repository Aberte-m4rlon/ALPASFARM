<x-app-layout>
    @section('page-title', 'Edit Inventory')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Edit {{ $item->name }}</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('inventory.update', $item) }}">
            @csrf @method('PUT')
            <div class="space-y-4">
                <div><label class="block text-sm font-medium text-gray-700">Name *</label>
                    <input type="text" name="name" value="{{ $item->name }}" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Category *</label>
                        <select name="category" required class="mt-1 block w-full rounded-lg border-gray-300">
                            @foreach(['medicine','vaccine','supplement','equipment','feed_additive','other'] as $cat)
                                <option value="{{ $cat }}" {{ $item->category === $cat ? 'selected' : '' }}>{{ ucfirst(str_replace('_',' ',$cat)) }}</option>
                            @endforeach
                        </select></div>
                    <div><label class="block text-sm font-medium text-gray-700">Unit</label>
                        <input type="text" name="unit" value="{{ $item->unit }}" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Quantity</label>
                        <input type="number" step="0.01" name="quantity" value="{{ $item->quantity }}" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Minimum Stock</label>
                        <input type="number" step="0.01" name="minimum_stock" value="{{ $item->minimum_stock }}" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Expiration Date</label>
                        <input type="date" name="expiration_date" value="{{ $item->expiration_date?->format('Y-m-d') }}" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Batch Number</label>
                        <input type="text" name="batch_number" value="{{ $item->batch_number }}" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Supplier</label>
                        <input type="text" name="supplier" value="{{ $item->supplier }}" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Cost Per Unit</label>
                        <input type="number" step="0.01" name="cost_per_unit" value="{{ $item->cost_per_unit }}" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Storage Location</label>
                    <input type="text" name="storage_location" value="{{ $item->storage_location }}" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div><label class="block text-sm font-medium text-gray-700">Notes</label>
                    <textarea name="notes" rows="2" class="mt-1 block w-full rounded-lg border-gray-300">{{ $item->notes }}</textarea></div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700">Update</button>
                <a href="{{ route('inventory.index') }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
