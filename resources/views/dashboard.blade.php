<x-app-layout>
    @section('page-title', 'Dashboard')

    <x-slot name="header">
        <h2 class="font-semibold text-xl text-gray-800 leading-tight">Dashboard</h2>
    </x-slot>

    <!-- Stats Cards -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <div class="bg-white rounded-lg shadow p-6">
            <div class="flex items-center">
                <div class="p-3 bg-green-100 rounded-full">
                    <svg class="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 10l-2 1m0 0l-2-1m2 1v2.5M20 7l-2 1m2-1l-2-1m2 1v2.5M14 4l-2-1-2 1M4 7l2-1M4 7l2 1M4 7v2.5M12 21l-2-1m2 1l2-1m-2 1v-2.5M6 18l-2-1v-2.5M18 18l2-1v-2.5"/>
                    </svg>
                </div>
                <div class="ml-4">
                    <p class="text-sm text-gray-500">Total Animals</p>
                    <p class="text-2xl font-bold text-gray-800">{{ $totalAnimals }}</p>
                </div>
            </div>
            <div class="mt-3 text-xs text-gray-500">
                @foreach($totalByType as $type => $count)
                    <span class="inline-block mr-2">{{ ucfirst($type) }}: {{ $count }}</span>
                @endforeach
            </div>
        </div>

        <div class="bg-white rounded-lg shadow p-6">
            <div class="flex items-center">
                <div class="p-3 bg-red-100 rounded-full">
                    <svg class="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6 6 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/>
                    </svg>
                </div>
                <div class="ml-4">
                    <p class="text-sm text-gray-500">Active Alerts</p>
                    <p class="text-2xl font-bold text-red-600">{{ $activeAlerts }}</p>
                </div>
            </div>
        </div>

        <div class="bg-white rounded-lg shadow p-6">
            <div class="flex items-center">
                <div class="p-3 bg-blue-100 rounded-full">
                    <svg class="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/>
                    </svg>
                </div>
                <div class="ml-4">
                    <p class="text-sm text-gray-500">Pending Tasks</p>
                    <p class="text-2xl font-bold text-blue-600">{{ $pendingTasks }}</p>
                </div>
            </div>
        </div>

        <div class="bg-white rounded-lg shadow p-6">
            <div class="flex items-center">
                <div class="p-3 bg-yellow-100 rounded-full">
                    <svg class="w-6 h-6 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
                    </svg>
                </div>
                <div class="ml-4">
                    <p class="text-sm text-gray-500">Monthly Profit</p>
                    <p class="text-2xl font-bold {{ ($monthlyIncome - $monthlyExpense) >= 0 ? 'text-green-600' : 'text-red-600' }}">
                        {{ number_format($monthlyIncome - $monthlyExpense, 2) }}
                    </p>
                </div>
            </div>
        </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Upcoming Vaccinations -->
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold text-gray-800 mb-4">Upcoming Vaccinations</h3>
            @forelse($upcomingVaccinations as $vax)
                <div class="flex items-center justify-between py-2 border-b last:border-0">
                    <div>
                        <span class="font-medium text-gray-800">{{ $vax->animal->tag_id }}</span>
                        <span class="text-sm text-gray-500 ml-2">{{ $vax->vaccine_name }}</span>
                    </div>
                    <span class="text-sm text-orange-600">{{ $vax->next_due_date->diffForHumans() }}</span>
                </div>
            @empty
                <p class="text-gray-500 text-sm">No upcoming vaccinations</p>
            @endforelse
            <a href="{{ route('health.vaccinations') }}" class="block mt-3 text-sm text-green-600 hover:text-green-800">View all &rarr;</a>
        </div>

        <!-- Pregnant Animals -->
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold text-gray-800 mb-4">Pregnant Animals</h3>
            @forelse($pregnantAnimals as $breeding)
                <div class="flex items-center justify-between py-2 border-b last:border-0">
                    <div>
                        <span class="font-medium text-gray-800">{{ $breeding->dam->tag_id }}</span>
                        <span class="text-sm text-gray-500 ml-2">x {{ $breeding->sire->tag_id }}</span>
                    </div>
                    <span class="text-sm text-blue-600">
                        @if($breeding->expected_birth_date)
                            Due {{ $breeding->expected_birth_date->diffForHumans() }}
                        @else
                            Date TBD
                        @endif
                    </span>
                </div>
            @empty
                <p class="text-gray-500 text-sm">No pregnant animals</p>
            @endforelse
            <a href="{{ route('breeding.index') }}" class="block mt-3 text-sm text-green-600 hover:text-green-800">View all &rarr;</a>
        </div>

        <!-- Recent Tasks -->
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold text-gray-800 mb-4">Pending Tasks</h3>
            @forelse($recentTasks as $task)
                <div class="flex items-center justify-between py-2 border-b last:border-0">
                    <div>
                        <span class="font-medium text-gray-800">{{ $task->title }}</span>
                        @if($task->assignedUser)
                            <span class="text-sm text-gray-500 ml-2">{{ $task->assignedUser->name }}</span>
                        @endif
                    </div>
                    <span class="text-sm px-2 py-1 rounded-full
                        {{ $task->priority === 'urgent' ? 'bg-red-100 text-red-600' : '' }}
                        {{ $task->priority === 'high' ? 'bg-orange-100 text-orange-600' : '' }}
                        {{ $task->priority === 'medium' ? 'bg-yellow-100 text-yellow-600' : '' }}
                        {{ $task->priority === 'low' ? 'bg-gray-100 text-gray-600' : '' }}
                    ">{{ ucfirst($task->priority) }}</span>
                </div>
            @empty
                <p class="text-gray-500 text-sm">No pending tasks</p>
            @endforelse
            <a href="{{ route('tasks.index') }}" class="block mt-3 text-sm text-green-600 hover:text-green-800">View all &rarr;</a>
        </div>

        <!-- Low Stock Alerts -->
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold text-gray-800 mb-4">Inventory Alerts</h3>
            @if($lowStockItems->count() > 0)
                <p class="text-sm font-medium text-red-600 mb-2">Low Stock:</p>
                @foreach($lowStockItems as $item)
                    <div class="flex items-center justify-between py-1">
                        <span class="text-sm text-gray-800">{{ $item->name }}</span>
                        <span class="text-sm text-red-600">{{ $item->quantity }} {{ $item->unit }}</span>
                    </div>
                @endforeach
            @endif
            @if($expiringItems->count() > 0)
                <p class="text-sm font-medium text-orange-600 mb-2 mt-3">Expiring Soon:</p>
                @foreach($expiringItems as $item)
                    <div class="flex items-center justify-between py-1">
                        <span class="text-sm text-gray-800">{{ $item->name }}</span>
                        <span class="text-sm text-orange-600">{{ $item->expiration_date->format('M d, Y') }}</span>
                    </div>
                @endforeach
            @endif
            @if($lowStockItems->count() === 0 && $expiringItems->count() === 0)
                <p class="text-gray-500 text-sm">All inventory levels normal</p>
            @endif
            <a href="{{ route('inventory.index') }}" class="block mt-3 text-sm text-green-600 hover:text-green-800">View inventory &rarr;</a>
        </div>
    </div>
</x-app-layout>
