<x-app-layout>
    @section('page-title', 'Health Monitoring')

    <x-slot name="header">
        <h2 class="font-semibold text-xl text-gray-800">Smart Animal Health Monitoring</h2>
    </x-slot>

    <!-- Quick Links -->
    <div class="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
        <a href="{{ route('health.vaccinations') }}" class="bg-white rounded-lg shadow p-4 text-center hover:bg-green-50">
            <p class="text-2xl font-bold text-green-600">{{ \App\Models\Vaccination::count() }}</p>
            <p class="text-sm text-gray-500">Vaccinations</p>
        </a>
        <a href="{{ route('health.dewormings') }}" class="bg-white rounded-lg shadow p-4 text-center hover:bg-green-50">
            <p class="text-2xl font-bold text-blue-600">{{ \App\Models\Deworming::count() }}</p>
            <p class="text-sm text-gray-500">Dewormings</p>
        </a>
        <a href="{{ route('health.medicines') }}" class="bg-white rounded-lg shadow p-4 text-center hover:bg-green-50">
            <p class="text-2xl font-bold text-purple-600">{{ \App\Models\MedicineRecord::count() }}</p>
            <p class="text-sm text-gray-500">Medicine Records</p>
        </a>
        <a href="{{ route('health.diseases') }}" class="bg-white rounded-lg shadow p-4 text-center hover:bg-green-50">
            <p class="text-2xl font-bold text-red-600">{{ \App\Models\DiseaseRecord::count() }}</p>
            <p class="text-sm text-gray-500">Disease Records</p>
        </a>
        <a href="{{ route('health.vet-visits') }}" class="bg-white rounded-lg shadow p-4 text-center hover:bg-green-50">
            <p class="text-2xl font-bold text-yellow-600">{{ \App\Models\VetVisit::count() }}</p>
            <p class="text-sm text-gray-500">Vet Visits</p>
        </a>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Upcoming Vaccinations -->
        <div class="bg-white rounded-lg shadow p-6">
            <div class="flex justify-between items-center mb-4">
                <h3 class="text-lg font-semibold">Upcoming Vaccinations</h3>
                <a href="{{ route('health.vaccinations.create') }}" class="text-sm bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700">+ Add</a>
            </div>
            @forelse($upcomingVaccinations as $vax)
                <div class="flex items-center justify-between py-2 border-b last:border-0">
                    <div>
                        <a href="{{ route('animals.show', $vax->animal) }}" class="font-medium text-green-600 hover:underline">{{ $vax->animal->tag_id }}</a>
                        <span class="text-sm text-gray-500 ml-2">{{ $vax->vaccine_name }}</span>
                    </div>
                    <span class="text-sm px-2 py-1 rounded-full bg-orange-100 text-orange-600">{{ $vax->next_due_date->diffForHumans() }}</span>
                </div>
            @empty
                <p class="text-gray-500 text-sm">No upcoming vaccinations in the next 30 days</p>
            @endforelse
        </div>

        <!-- Upcoming Dewormings -->
        <div class="bg-white rounded-lg shadow p-6">
            <div class="flex justify-between items-center mb-4">
                <h3 class="text-lg font-semibold">Upcoming Dewormings</h3>
                <a href="{{ route('health.dewormings.create') }}" class="text-sm bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700">+ Add</a>
            </div>
            @forelse($upcomingDewormings as $dw)
                <div class="flex items-center justify-between py-2 border-b last:border-0">
                    <div>
                        <a href="{{ route('animals.show', $dw->animal) }}" class="font-medium text-green-600 hover:underline">{{ $dw->animal->tag_id }}</a>
                        <span class="text-sm text-gray-500 ml-2">{{ $dw->product_name }}</span>
                    </div>
                    <span class="text-sm px-2 py-1 rounded-full bg-blue-100 text-blue-600">{{ $dw->next_due_date->diffForHumans() }}</span>
                </div>
            @empty
                <p class="text-gray-500 text-sm">No upcoming dewormings in the next 30 days</p>
            @endforelse
        </div>

        <!-- Active Diseases -->
        <div class="bg-white rounded-lg shadow p-6">
            <div class="flex justify-between items-center mb-4">
                <h3 class="text-lg font-semibold">Active Diseases</h3>
                <a href="{{ route('health.diseases.create') }}" class="text-sm bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700">+ Add</a>
            </div>
            @forelse($activeDiseases as $disease)
                <div class="flex items-center justify-between py-2 border-b last:border-0">
                    <div>
                        <a href="{{ route('animals.show', $disease->animal) }}" class="font-medium text-green-600 hover:underline">{{ $disease->animal->tag_id }}</a>
                        <span class="text-sm text-gray-500 ml-2">{{ $disease->disease_name }}</span>
                    </div>
                    <span class="text-sm px-2 py-1 rounded-full
                        {{ $disease->severity === 'critical' ? 'bg-red-100 text-red-600' : '' }}
                        {{ $disease->severity === 'severe' ? 'bg-orange-100 text-orange-600' : '' }}
                        {{ $disease->severity === 'moderate' ? 'bg-yellow-100 text-yellow-600' : '' }}
                        {{ $disease->severity === 'mild' ? 'bg-green-100 text-green-600' : '' }}
                    ">{{ ucfirst($disease->severity) }}</span>
                </div>
            @empty
                <p class="text-gray-500 text-sm">No active diseases</p>
            @endforelse
        </div>

        <!-- Recent Alerts -->
        <div class="bg-white rounded-lg shadow p-6">
            <div class="flex justify-between items-center mb-4">
                <h3 class="text-lg font-semibold">Recent Health Alerts</h3>
                <a href="{{ route('health.alerts') }}" class="text-sm text-green-600 hover:text-green-800">View all &rarr;</a>
            </div>
            @forelse($recentAlerts as $alert)
                <div class="flex items-center justify-between py-2 border-b last:border-0">
                    <div>
                        <p class="text-sm font-medium text-gray-800">{{ $alert->title }}</p>
                        <p class="text-xs text-gray-500">{{ $alert->message }}</p>
                    </div>
                    <span class="text-xs px-2 py-1 rounded-full
                        {{ $alert->priority === 'critical' ? 'bg-red-100 text-red-600' : '' }}
                        {{ $alert->priority === 'high' ? 'bg-orange-100 text-orange-600' : '' }}
                        {{ $alert->priority === 'medium' ? 'bg-yellow-100 text-yellow-600' : '' }}
                        {{ $alert->priority === 'low' ? 'bg-gray-100 text-gray-600' : '' }}
                    ">{{ ucfirst($alert->priority) }}</span>
                </div>
            @empty
                <p class="text-gray-500 text-sm">No recent alerts</p>
            @endforelse
        </div>
    </div>
</x-app-layout>
