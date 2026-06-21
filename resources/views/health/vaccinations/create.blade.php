<x-app-layout>
    @section('page-title', 'Add Vaccination')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Add Vaccination Record</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('health.vaccinations.store') }}">
            @csrf
            <div class="space-y-4">
                <div>
                    <label class="block text-sm font-medium text-gray-700">Animal *</label>
                    <select name="animal_id" required class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="">Select Animal</option>
                        @foreach($animals as $animal)
                            <option value="{{ $animal->id }}" {{ old('animal_id') == $animal->id ? 'selected' : '' }}>{{ $animal->tag_id }} - {{ ucfirst($animal->type) }}</option>
                        @endforeach
                    </select>
                    @error('animal_id') <p class="text-red-500 text-xs mt-1">{{ $message }}</p> @enderror
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Vaccine Name *</label>
                    <input type="text" name="vaccine_name" value="{{ old('vaccine_name') }}" required class="mt-1 block w-full rounded-lg border-gray-300">
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div>
                        <label class="block text-sm font-medium text-gray-700">Date Administered *</label>
                        <input type="date" name="date_administered" value="{{ old('date_administered', date('Y-m-d')) }}" required class="mt-1 block w-full rounded-lg border-gray-300">
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700">Next Due Date</label>
                        <input type="date" name="next_due_date" value="{{ old('next_due_date') }}" class="mt-1 block w-full rounded-lg border-gray-300">
                    </div>
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Administered By</label>
                    <input type="text" name="administered_by" value="{{ old('administered_by') }}" class="mt-1 block w-full rounded-lg border-gray-300">
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700">Notes</label>
                    <textarea name="notes" rows="2" class="mt-1 block w-full rounded-lg border-gray-300">{{ old('notes') }}</textarea>
                </div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700">Save</button>
                <a href="{{ route('health.vaccinations') }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
