<x-app-layout>
    @section('page-title', 'Animal Profile')

    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">{{ $animal->tag_id }} {{ $animal->name ? "- $animal->name" : '' }}</h2>
            <div class="flex gap-2">
                <a href="{{ route('animals.qrcode', $animal) }}" class="bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 text-sm">QR Code</a>
                <a href="{{ route('animals.edit', $animal) }}" class="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm">Edit</a>
                <a href="{{ route('lineage.show', $animal) }}" class="bg-yellow-600 text-white px-4 py-2 rounded-lg hover:bg-yellow-700 text-sm">Lineage</a>
            </div>
        </div>
    </x-slot>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- Basic Info -->
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Basic Information</h3>
            <dl class="space-y-3">
                <div class="flex justify-between"><dt class="text-gray-500">Type</dt><dd class="font-medium">{{ ucfirst($animal->type) }}</dd></div>
                <div class="flex justify-between"><dt class="text-gray-500">Breed</dt><dd class="font-medium">{{ $animal->breed ?? '-' }}</dd></div>
                <div class="flex justify-between"><dt class="text-gray-500">Gender</dt><dd class="font-medium">{{ ucfirst($animal->gender) }}</dd></div>
                <div class="flex justify-between"><dt class="text-gray-500">Age</dt><dd class="font-medium">{{ $animal->age ?? '-' }}</dd></div>
                <div class="flex justify-between"><dt class="text-gray-500">Weight</dt><dd class="font-medium">{{ $animal->current_weight ? $animal->current_weight . ' kg' : '-' }}</dd></div>
                <div class="flex justify-between"><dt class="text-gray-500">Color</dt><dd class="font-medium">{{ $animal->color ?? '-' }}</dd></div>
                <div class="flex justify-between"><dt class="text-gray-500">Pen</dt><dd class="font-medium">{{ $animal->pen_location ?? '-' }}</dd></div>
                <div class="flex justify-between">
                    <dt class="text-gray-500">Status</dt>
                    <dd><span class="px-2 py-1 rounded-full text-xs {{ $animal->status === 'alive' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700' }}">{{ ucfirst($animal->status) }}</span></dd>
                </div>
                <div class="flex justify-between"><dt class="text-gray-500">Father</dt><dd class="font-medium">
                    @if($animal->father) <a href="{{ route('animals.show', $animal->father) }}" class="text-green-600 hover:underline">{{ $animal->father->tag_id }}</a> @else - @endif
                </dd></div>
                <div class="flex justify-between"><dt class="text-gray-500">Mother</dt><dd class="font-medium">
                    @if($animal->mother) <a href="{{ route('animals.show', $animal->mother) }}" class="text-green-600 hover:underline">{{ $animal->mother->tag_id }}</a> @else - @endif
                </dd></div>
            </dl>
        </div>

        <!-- Health Summary -->
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Health Summary</h3>
            <div class="space-y-4">
                <div>
                    <p class="text-sm text-gray-500 mb-1">Vaccinations ({{ $animal->vaccinations->count() }})</p>
                    @foreach($animal->vaccinations->take(3) as $vax)
                        <p class="text-sm">{{ $vax->vaccine_name }} - {{ $vax->date_administered->format('M d, Y') }}</p>
                    @endforeach
                </div>
                <div>
                    <p class="text-sm text-gray-500 mb-1">Dewormings ({{ $animal->dewormings->count() }})</p>
                    @foreach($animal->dewormings->take(3) as $dw)
                        <p class="text-sm">{{ $dw->product_name }} - {{ $dw->date_administered->format('M d, Y') }}</p>
                    @endforeach
                </div>
                <div>
                    <p class="text-sm text-gray-500 mb-1">Diseases ({{ $animal->diseaseRecords->count() }})</p>
                    @foreach($animal->diseaseRecords->take(3) as $disease)
                        <p class="text-sm">{{ $disease->disease_name }} - <span class="text-{{ $disease->outcome === 'recovered' ? 'green' : 'red' }}-600">{{ ucfirst($disease->outcome) }}</span></p>
                    @endforeach
                </div>
            </div>
        </div>

        <!-- Weight History -->
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">Weight History</h3>
            @if($animal->weightRecords->count() > 0)
                <canvas id="weightChart" height="200"></canvas>
                <a href="{{ route('weight.show', $animal) }}" class="block mt-3 text-sm text-green-600 hover:text-green-800">View details & predictions &rarr;</a>
            @else
                <p class="text-gray-500 text-sm">No weight records yet.</p>
                <a href="{{ route('weight.create') }}" class="text-sm text-green-600 hover:underline">Add weight record</a>
            @endif
        </div>
    </div>

    <!-- Offspring -->
    @php $children = $animal->children; @endphp
    @if($children->count() > 0)
    <div class="mt-6 bg-white rounded-lg shadow p-6">
        <h3 class="text-lg font-semibold mb-4">Offspring ({{ $children->count() }})</h3>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
            @foreach($children as $child)
                <a href="{{ route('animals.show', $child) }}" class="p-3 border rounded-lg hover:bg-gray-50">
                    <p class="font-medium text-green-600">{{ $child->tag_id }}</p>
                    <p class="text-sm text-gray-500">{{ ucfirst($child->type) }} - {{ ucfirst($child->gender) }}</p>
                </a>
            @endforeach
        </div>
    </div>
    @endif

    @if($animal->weightRecords->count() > 0)
    @push('scripts')
    <script>
        const ctx = document.getElementById('weightChart').getContext('2d');
        new Chart(ctx, {
            type: 'line',
            data: {
                labels: {!! json_encode($animal->weightRecords->pluck('recorded_date')->map(fn($d) => $d->format('M d'))) !!},
                datasets: [{
                    label: 'Weight (kg)',
                    data: {!! json_encode($animal->weightRecords->pluck('weight')) !!},
                    borderColor: '#16a34a',
                    backgroundColor: 'rgba(22, 163, 74, 0.1)',
                    fill: true,
                    tension: 0.3
                }]
            },
            options: { responsive: true, scales: { y: { beginAtZero: false } } }
        });
    </script>
    @endpush
    @endif
</x-app-layout>
