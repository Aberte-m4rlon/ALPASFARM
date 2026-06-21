<x-app-layout>
    @section('page-title', 'Add Deworming')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Add Deworming Record</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('health.dewormings.store') }}">
            @csrf
            <div class="space-y-4">
                <div>
                    <label class="block text-sm font-medium text-gray-700">Animal *</label>
                    <select name="animal_id" required class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="">Select Animal</option>
                        @foreach($animals as $animal)<option value="{{ $animal->id }}">{{ $animal->tag_id }} - {{ ucfirst($animal->type) }}</option>@endforeach
                    </select>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Product Name *</label>
                    <input type="text" name="product_name" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Date *</label>
                        <input type="date" name="date_administered" value="{{ date('Y-m-d') }}" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Next Due</label>
                        <input type="date" name="next_due_date" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Dosage</label>
                    <input type="text" name="dosage" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div><label class="block text-sm font-medium text-gray-700">Administered By</label>
                    <input type="text" name="administered_by" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div><label class="block text-sm font-medium text-gray-700">Notes</label>
                    <textarea name="notes" rows="2" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700">Save</button>
                <a href="{{ route('health.dewormings') }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
