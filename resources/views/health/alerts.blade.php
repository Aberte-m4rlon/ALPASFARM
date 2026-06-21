<x-app-layout>
    @section('page-title', 'Health Alerts')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Health Alerts</h2></x-slot>
    <div class="space-y-4">
        @forelse($alerts as $alert)
        <div class="bg-white rounded-lg shadow p-4 flex items-center justify-between border-l-4
            {{ $alert->priority === 'critical' ? 'border-red-500' : '' }}
            {{ $alert->priority === 'high' ? 'border-orange-500' : '' }}
            {{ $alert->priority === 'medium' ? 'border-yellow-500' : '' }}
            {{ $alert->priority === 'low' ? 'border-gray-400' : '' }}
        ">
            <div>
                <h4 class="font-semibold text-gray-800">{{ $alert->title }}</h4>
                <p class="text-sm text-gray-600">{{ $alert->message }}</p>
                <div class="flex items-center gap-4 mt-1 text-xs text-gray-500">
                    @if($alert->animal)<a href="{{ route('animals.show', $alert->animal) }}" class="text-green-600 hover:underline">{{ $alert->animal->tag_id }}</a>@endif
                    @if($alert->due_date)<span>Due: {{ $alert->due_date->format('M d, Y') }}</span>@endif
                    <span class="px-2 py-0.5 rounded-full {{ $alert->priority === 'critical' ? 'bg-red-100 text-red-600' : 'bg-yellow-100 text-yellow-600' }}">{{ ucfirst($alert->priority) }}</span>
                </div>
            </div>
            <div class="flex gap-2">
                @if(!$alert->is_read)
                <form method="POST" action="{{ route('health.alerts.read', $alert) }}">@csrf
                    <button type="submit" class="text-sm text-blue-600 hover:text-blue-800">Mark Read</button>
                </form>
                @endif
                <form method="POST" action="{{ route('health.alerts.dismiss', $alert) }}">@csrf
                    <button type="submit" class="text-sm text-red-600 hover:text-red-800">Dismiss</button>
                </form>
            </div>
        </div>
        @empty
        <div class="bg-white rounded-lg shadow p-8 text-center text-gray-500">No active alerts.</div>
        @endforelse
        <div>{{ $alerts->links() }}</div>
    </div>
</x-app-layout>
