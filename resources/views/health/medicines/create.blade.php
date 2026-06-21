<x-app-layout>
    @section('page-title', 'Add Medicine')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Add Medicine Record</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('health.medicines.store') }}">
            @csrf
            <div class="space-y-4">
                <div><label class="block text-sm font-medium text-gray-700">Animal *</label>
                    <select name="animal_id" required class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="">Select</option>
                        @foreach($animals as $a)<option value="{{ $a->id }}">{{ $a->tag_id }}</option>@endforeach
                    </select></div>
                <div><label class="block text-sm font-medium text-gray-700">Medicine Name *</label>
                    <input type="text" name="medicine_name" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Dosage</label>
                        <input type="text" name="dosage" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Route</label>
                        <select name="route" class="mt-1 block w-full rounded-lg border-gray-300">
                            <option value="">Select</option><option value="oral">Oral</option><option value="injection">Injection</option><option value="topical">Topical</option>
                        </select></div>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Start Date *</label>
                        <input type="date" name="start_date" value="{{ date('Y-m-d') }}" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">End Date</label>
                        <input type="date" name="end_date" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Prescribed By</label>
                    <input type="text" name="prescribed_by" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div><label class="block text-sm font-medium text-gray-700">Reason</label>
                    <textarea name="reason" rows="2" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
                <div><label class="block text-sm font-medium text-gray-700">Notes</label>
                    <textarea name="notes" rows="2" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700">Save</button>
                <a href="{{ route('health.medicines') }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
