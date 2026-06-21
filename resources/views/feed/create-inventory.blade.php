<x-app-layout>
    @section('page-title', 'Add Feed Inventory')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Add Feed Inventory</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('feed.inventory.store') }}">
            @csrf
            <div class="space-y-4">
                <div><label class="block text-sm font-medium text-gray-700">Feed Type *</label>
                    <select name="feed_type_id" required class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="">Select</option>@foreach($feedTypes as $ft)<option value="{{ $ft->id }}">{{ $ft->name }}</option>@endforeach
                    </select></div>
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
                    <div><label class="block text-sm font-medium text-gray-700">Purchase Cost</label>
                        <input type="number" step="0.01" name="purchase_cost" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Purchase Date</label>
                    <input type="date" name="purchase_date" class="mt-1 block w-full rounded-lg border-gray-300"></div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700">Save</button>
                <a href="{{ route('feed.index') }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
