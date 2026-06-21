<x-app-layout>
    @section('page-title', 'Add Feed Record')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Add Feed Record</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('feed.record.store') }}">
            @csrf
            <div class="space-y-4">
                <div><label class="block text-sm font-medium text-gray-700">Feed Type *</label>
                    <select name="feed_type_id" required class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="">Select</option>@foreach($feedTypes as $ft)<option value="{{ $ft->id }}">{{ $ft->name }}</option>@endforeach
                    </select></div>
                <div><label class="block text-sm font-medium text-gray-700">Animal (or enter Pen Group below)</label>
                    <select name="animal_id" class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="">None (Group Feed)</option>@foreach($animals as $a)<option value="{{ $a->id }}">{{ $a->tag_id }}</option>@endforeach
                    </select></div>
                <div><label class="block text-sm font-medium text-gray-700">Pen Group</label>
                    <input type="text" name="pen_group" class="mt-1 block w-full rounded-lg border-gray-300" placeholder="e.g., Pen A, Pen B"></div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Quantity *</label>
                        <input type="number" step="0.01" name="quantity_given" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Time of Day</label>
                        <select name="time_of_day" class="mt-1 block w-full rounded-lg border-gray-300">
                            <option value="">Select</option><option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option>
                        </select></div>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Date *</label>
                    <input type="date" name="feed_date" value="{{ date('Y-m-d') }}" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div><label class="block text-sm font-medium text-gray-700">Notes</label>
                    <textarea name="notes" rows="2" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700">Save</button>
                <a href="{{ route('feed.index') }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
