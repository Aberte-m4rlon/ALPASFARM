<x-app-layout>
    @section('page-title', 'QR Code')

    <x-slot name="header">
        <h2 class="font-semibold text-xl text-gray-800">QR Code - {{ $animal->tag_id }}</h2>
    </x-slot>

    <div class="bg-white rounded-lg shadow p-8 max-w-md mx-auto text-center">
        <h3 class="text-2xl font-bold text-gray-800 mb-2">{{ $animal->tag_id }}</h3>
        <p class="text-gray-500 mb-6">{{ ucfirst($animal->type) }} {{ $animal->name ? "- $animal->name" : '' }}</p>

        <div class="inline-block p-4 bg-white border-2 border-gray-200 rounded-lg mb-6">
            {!! $qr !!}
        </div>

        <p class="text-sm text-gray-500 mb-4">Scan this QR code to view this animal's profile, health records, breeding history, and more.</p>

        <div class="flex justify-center gap-4">
            <a href="{{ route('animals.show', $animal) }}" class="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">Back to Profile</a>
            <button onclick="window.print()" class="bg-gray-600 text-white px-4 py-2 rounded-lg hover:bg-gray-700">Print QR Code</button>
        </div>
    </div>
</x-app-layout>
