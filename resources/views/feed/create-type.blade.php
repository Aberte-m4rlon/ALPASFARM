<x-app-layout>
    @section('page-title', 'Add Feed Type')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Add Feed Type</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('feed.type.store') }}">
            @csrf
            <div class="space-y-4">
                <div><label class="block text-sm font-medium text-gray-700">Name *</label>
                    <input type="text" name="name" required class="mt-1 block w-full rounded-lg border-gray-300" placeholder="e.g., Pellet Feed, Hay, Corn"></div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Unit *</label>
                        <input type="text" name="unit" value="kg" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Cost Per Unit *</label>
                        <input type="number" step="0.01" name="cost_per_unit" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Description</label>
                    <textarea name="description" rows="2" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700">Save</button>
                <a href="{{ route('feed.index') }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
