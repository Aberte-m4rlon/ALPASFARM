<x-app-layout>
    @section('page-title', 'Add Disease')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Add Disease Record</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('health.diseases.store') }}">
            @csrf
            <div class="space-y-4">
                <div><label class="block text-sm font-medium text-gray-700">Animal *</label>
                    <select name="animal_id" required class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="">Select</option>@foreach($animals as $a)<option value="{{ $a->id }}">{{ $a->tag_id }}</option>@endforeach
                    </select></div>
                <div><label class="block text-sm font-medium text-gray-700">Disease Name *</label>
                    <input type="text" name="disease_name" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Date Diagnosed *</label>
                        <input type="date" name="date_diagnosed" value="{{ date('Y-m-d') }}" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Date Recovered</label>
                        <input type="date" name="date_recovered" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Severity *</label>
                        <select name="severity" required class="mt-1 block w-full rounded-lg border-gray-300">
                            <option value="mild">Mild</option><option value="moderate">Moderate</option><option value="severe">Severe</option><option value="critical">Critical</option>
                        </select></div>
                    <div><label class="block text-sm font-medium text-gray-700">Outcome *</label>
                        <select name="outcome" required class="mt-1 block w-full rounded-lg border-gray-300">
                            <option value="ongoing">Ongoing</option><option value="recovered">Recovered</option><option value="chronic">Chronic</option><option value="fatal">Fatal</option>
                        </select></div>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Treatment</label>
                    <input type="text" name="treatment" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div><label class="block text-sm font-medium text-gray-700">Symptoms</label>
                    <textarea name="symptoms" rows="2" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
                <div><label class="block text-sm font-medium text-gray-700">Notes</label>
                    <textarea name="notes" rows="2" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700">Save</button>
                <a href="{{ route('health.diseases') }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
