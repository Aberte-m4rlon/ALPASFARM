<x-app-layout>
    @section('page-title', 'Record Death')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Record Animal Death</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('mortality.store') }}">
            @csrf
            <div class="space-y-4">
                <div><label class="block text-sm font-medium text-gray-700">Animal *</label>
                    <select name="animal_id" required class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="">Select</option>@foreach($animals as $a)<option value="{{ $a->id }}">{{ $a->tag_id }} - {{ ucfirst($a->type) }}</option>@endforeach
                    </select></div>
                <div><label class="block text-sm font-medium text-gray-700">Date of Death *</label>
                    <input type="date" name="date_of_death" value="{{ date('Y-m-d') }}" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div><label class="block text-sm font-medium text-gray-700">Cause of Death *</label>
                    <input type="text" name="cause_of_death" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div><label class="block text-sm font-medium text-gray-700">Category *</label>
                    <select name="category" required class="mt-1 block w-full rounded-lg border-gray-300">
                        @foreach(['disease','predator','accident','birth_complication','old_age','unknown','other'] as $cat)
                            <option value="{{ $cat }}">{{ ucfirst(str_replace('_',' ',$cat)) }}</option>
                        @endforeach
                    </select></div>
                <div><label class="block text-sm font-medium text-gray-700">Symptoms Before Death</label>
                    <textarea name="symptoms_before_death" rows="2" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
                <div><label class="block text-sm font-medium text-gray-700">Diagnosed By</label>
                    <input type="text" name="diagnosed_by" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div class="flex items-center gap-2">
                    <input type="hidden" name="was_under_treatment" value="0">
                    <input type="checkbox" name="was_under_treatment" value="1" id="treatment" class="rounded border-gray-300 text-green-600">
                    <label for="treatment" class="text-sm text-gray-700">Was under treatment</label>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Prevention Notes</label>
                    <textarea name="prevention_notes" rows="2" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
                <div><label class="block text-sm font-medium text-gray-700">Notes</label>
                    <textarea name="notes" rows="2" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-red-600 text-white px-6 py-2 rounded-lg hover:bg-red-700">Record Death</button>
                <a href="{{ route('mortality.index') }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
