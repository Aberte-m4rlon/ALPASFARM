<x-app-layout>
    @section('page-title', 'Add Weight Record')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Add Weight Record</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('weight.store') }}">
            @csrf
            <div class="space-y-4">
                <div><label class="block text-sm font-medium text-gray-700">Animal *</label>
                    <select name="animal_id" required class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="">Select</option>@foreach($animals as $a)<option value="{{ $a->id }}">{{ $a->tag_id }} ({{ $a->current_weight ? $a->current_weight.'kg' : 'no weight' }})</option>@endforeach
                    </select></div>
                <div><label class="block text-sm font-medium text-gray-700">Weight (kg) *</label>
                    <input type="number" step="0.01" name="weight" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div><label class="block text-sm font-medium text-gray-700">Date *</label>
                    <input type="date" name="recorded_date" value="{{ date('Y-m-d') }}" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div><label class="block text-sm font-medium text-gray-700">Notes</label>
                    <textarea name="notes" rows="2" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700">Save</button>
                <a href="{{ route('weight.index') }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
