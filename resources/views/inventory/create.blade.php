<x-app-layout>
    @section('page-title', 'Add Inventory Item')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Add Inventory Item</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('inventory.store') }}">
            @csrf
            <div class="space-y-4">
                <div><label class="block text-sm font-medium text-gray-700">Name *</label>
                    <input type="text" name="name" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Category *</label>
                        <select name="category" required class="mt-1 block w-full rounded-lg border-gray-300">
                            @foreach(['medicine','vaccine','supplement','equipment','feed_additive','other'] as $cat)
                                <option value="{{ $cat }}">{{ ucfirst(str_replace('_',' ',$cat)) }}</option>
                            @endforeach
                        </select></div>
                    <div><label class="block text-sm font-medium text-gray-700">Unit *</label>
                        <input type="text" name="unit" value="pcs" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Quantity *</label>
                        <input type="number" step="0.01" name="quantity" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Minimum Stock</label>
                        <input type="number" step="0.01" name="minimum_stock" value="0" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Expiration Date</label>
                        <input type="date" name="expiration_date" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Batch Number</label>
                        <input type="text" name="batch_number" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Supplier</label>
                        <input type="text" name="supplier" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Cost Per Unit</label>
                        <input type="number" step="0.01" name="cost_per_unit" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Storage Location</label>
                    <input type="text" name="storage_location" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div><label class="block text-sm font-medium text-gray-700">Notes</label>
                    <textarea name="notes" rows="2" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700">Save</button>
                <a href="{{ route('inventory.index') }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
