<x-app-layout>
    @section('page-title', 'New Task')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Create Farm Task</h2></x-slot>
    <div class="bg-white rounded-lg shadow p-6 max-w-2xl">
        <form method="POST" action="{{ route('tasks.store') }}">
            @csrf
            <div class="space-y-4">
                <div><label class="block text-sm font-medium text-gray-700">Title *</label>
                    <input type="text" name="title" required class="mt-1 block w-full rounded-lg border-gray-300" placeholder="e.g., Feed Pen A at 6:00 AM"></div>
                <div><label class="block text-sm font-medium text-gray-700">Description</label>
                    <textarea name="description" rows="2" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Category *</label>
                        <select name="category" required class="mt-1 block w-full rounded-lg border-gray-300">
                            @foreach(['feeding','cleaning','vaccination','deworming','breeding','health_check','maintenance','other'] as $cat)
                                <option value="{{ $cat }}">{{ ucfirst(str_replace('_',' ',$cat)) }}</option>
                            @endforeach
                        </select></div>
                    <div><label class="block text-sm font-medium text-gray-700">Priority *</label>
                        <select name="priority" required class="mt-1 block w-full rounded-lg border-gray-300">
                            <option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option><option value="urgent">Urgent</option>
                        </select></div>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div><label class="block text-sm font-medium text-gray-700">Due Date *</label>
                        <input type="date" name="due_date" value="{{ date('Y-m-d') }}" required class="mt-1 block w-full rounded-lg border-gray-300"></div>
                    <div><label class="block text-sm font-medium text-gray-700">Due Time</label>
                        <input type="time" name="due_time" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Assign To</label>
                    <select name="assigned_to" class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="">Unassigned</option>@foreach($users as $u)<option value="{{ $u->id }}">{{ $u->name }}</option>@endforeach
                    </select></div>
                <div><label class="block text-sm font-medium text-gray-700">Animal</label>
                    <select name="animal_id" class="mt-1 block w-full rounded-lg border-gray-300">
                        <option value="">None</option>@foreach($animals as $a)<option value="{{ $a->id }}">{{ $a->tag_id }}</option>@endforeach
                    </select></div>
                <div><label class="block text-sm font-medium text-gray-700">Pen Location</label>
                    <input type="text" name="pen_location" class="mt-1 block w-full rounded-lg border-gray-300"></div>
                <div class="flex items-center gap-4">
                    <div class="flex items-center gap-2">
                        <input type="hidden" name="is_recurring" value="0">
                        <input type="checkbox" name="is_recurring" value="1" id="recurring" class="rounded border-gray-300 text-green-600">
                        <label for="recurring" class="text-sm text-gray-700">Recurring Task</label>
                    </div>
                    <select name="recurrence_pattern" class="rounded-lg border-gray-300 text-sm">
                        <option value="">Select Pattern</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
                    </select>
                </div>
                <div><label class="block text-sm font-medium text-gray-700">Notes</label>
                    <textarea name="notes" rows="2" class="mt-1 block w-full rounded-lg border-gray-300"></textarea></div>
            </div>
            <div class="mt-6 flex gap-4">
                <button type="submit" class="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700">Create Task</button>
                <a href="{{ route('tasks.index') }}" class="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400">Cancel</a>
            </div>
        </form>
    </div>
</x-app-layout>
