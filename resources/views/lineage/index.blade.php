<x-app-layout>
    @section('page-title', 'Genetic Lineage')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Genetic Lineage Visualization</h2></x-slot>

    <div class="bg-white rounded-lg shadow p-6 mb-6">
        <h3 class="text-lg font-semibold mb-4">Select Animal to View Family Tree</h3>
        <div class="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
            @foreach($animals as $animal)
            <a href="{{ route('lineage.show', $animal) }}" class="p-3 border rounded-lg hover:bg-green-50 hover:border-green-300 transition">
                <p class="font-medium text-green-600">{{ $animal->tag_id }}</p>
                <p class="text-xs text-gray-500">{{ ucfirst($animal->type) }} - {{ ucfirst($animal->gender) }}</p>
                <p class="text-xs text-gray-400">{{ $animal->breed ?? '' }}</p>
            </a>
            @endforeach
        </div>
        <div class="mt-4">{{ $animals->links() }}</div>
    </div>
</x-app-layout>
