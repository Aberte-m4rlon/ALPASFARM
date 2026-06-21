<x-app-layout>
    @section('page-title', 'Farm Tasks')
    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">Farm Task Management</h2>
            <a href="{{ route('tasks.create') }}" class="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">+ New Task</a>
        </div>
    </x-slot>

    <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div class="bg-white rounded-lg shadow p-4 text-center">
            <p class="text-2xl font-bold text-yellow-600">{{ $pendingCount }}</p><p class="text-sm text-gray-500">Pending</p>
        </div>
        <div class="bg-white rounded-lg shadow p-4 text-center">
            <p class="text-2xl font-bold text-blue-600">{{ $inProgressCount }}</p><p class="text-sm text-gray-500">In Progress</p>
        </div>
        <div class="bg-white rounded-lg shadow p-4 text-center">
            <p class="text-2xl font-bold text-green-600">{{ $completedCount }}</p><p class="text-sm text-gray-500">Completed</p>
        </div>
        <div class="bg-white rounded-lg shadow p-4 text-center">
            <p class="text-2xl font-bold text-red-600">{{ $overdueCount }}</p><p class="text-sm text-gray-500">Overdue</p>
        </div>
    </div>

    <!-- Filters -->
    <div class="bg-white rounded-lg shadow p-4 mb-6">
        <form method="GET" class="flex flex-wrap gap-4">
            <select name="status" class="rounded-lg border-gray-300 text-sm">
                <option value="">All Status</option>
                @foreach(['pending','in_progress','completed','cancelled'] as $s)
                    <option value="{{ $s }}" {{ request('status') === $s ? 'selected' : '' }}>{{ ucfirst(str_replace('_',' ',$s)) }}</option>
                @endforeach
            </select>
            <select name="priority" class="rounded-lg border-gray-300 text-sm">
                <option value="">All Priority</option>
                @foreach(['low','medium','high','urgent'] as $p)
                    <option value="{{ $p }}" {{ request('priority') === $p ? 'selected' : '' }}>{{ ucfirst($p) }}</option>
                @endforeach
            </select>
            <button type="submit" class="bg-green-600 text-white px-4 py-2 rounded-lg text-sm">Filter</button>
        </form>
    </div>

    <div class="space-y-4">
        @forelse($tasks as $task)
        <div class="bg-white rounded-lg shadow p-4 flex items-center justify-between border-l-4
            {{ $task->priority === 'urgent' ? 'border-red-500' : '' }}
            {{ $task->priority === 'high' ? 'border-orange-500' : '' }}
            {{ $task->priority === 'medium' ? 'border-yellow-500' : '' }}
            {{ $task->priority === 'low' ? 'border-gray-400' : '' }}
        ">
            <div class="flex-1">
                <div class="flex items-center gap-3">
                    <h4 class="font-semibold text-gray-800">{{ $task->title }}</h4>
                    <span class="px-2 py-0.5 rounded-full text-xs {{ $task->status === 'completed' ? 'bg-green-100 text-green-600' : ($task->status === 'in_progress' ? 'bg-blue-100 text-blue-600' : 'bg-yellow-100 text-yellow-600') }}">{{ ucfirst(str_replace('_',' ',$task->status)) }}</span>
                    <span class="px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-600">{{ ucfirst(str_replace('_',' ',$task->category)) }}</span>
                </div>
                <p class="text-sm text-gray-500 mt-1">
                    Due: {{ $task->due_date->format('M d, Y') }} {{ $task->due_time ?? '' }}
                    @if($task->assignedUser) | Assigned to: {{ $task->assignedUser->name }} @endif
                    @if($task->animal) | Animal: {{ $task->animal->tag_id }} @endif
                </p>
            </div>
            <div class="flex items-center gap-2">
                @if($task->status !== 'completed')
                <form method="POST" action="{{ route('tasks.status', $task) }}">
                    @csrf
                    <select name="status" onchange="this.form.submit()" class="text-sm rounded border-gray-300">
                        <option value="pending" {{ $task->status === 'pending' ? 'selected' : '' }}>Pending</option>
                        <option value="in_progress" {{ $task->status === 'in_progress' ? 'selected' : '' }}>In Progress</option>
                        <option value="completed" {{ $task->status === 'completed' ? 'selected' : '' }}>Completed</option>
                    </select>
                </form>
                @endif
                <form method="POST" action="{{ route('tasks.destroy', $task) }}">@csrf @method('DELETE')
                    <button type="submit" class="text-red-500 hover:text-red-700 text-sm" onclick="return confirm('Delete?')">Delete</button>
                </form>
            </div>
        </div>
        @empty
        <div class="bg-white rounded-lg shadow p-8 text-center text-gray-500">No tasks found.</div>
        @endforelse
        <div>{{ $tasks->links() }}</div>
    </div>
</x-app-layout>
