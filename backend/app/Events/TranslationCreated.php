<?php

namespace App\Events;

use App\Models\Translation;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * ⚡ OPTIMISATION: Utilise ShouldBroadcastNow au lieu de ShouldBroadcast
 * Cela diffuse IMMÉDIATEMENT sans passer par la queue de Laravel
 * Gain de temps: ~100-500ms selon la charge de la queue
 */
class TranslationCreated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public Translation $translation,
        public array $translations
    ) {}

    public function broadcastOn(): array
    {
        return [
            new Channel('session.' . $this->translation->session->code),
        ];
    }

    public function broadcastAs(): string
    {
        return 'TranslationCreated';
    }

    /**
     * ⚡ OPTIMISATION: Données minimales pour broadcast ultra-rapide
     */
    public function broadcastWith(): array
    {
        return [
            'id' => $this->translation->id,
            'original_text' => $this->translation->original_text,
            'source_language' => $this->translation->source_language,
            'sequence' => $this->translation->sequence,
            'translations' => $this->translations,
            'created_at' => $this->translation->created_at->toISOString(),
            // ⚡ Timestamp pour mesurer la latence côté client
            'broadcast_at' => now()->toISOString(),
        ];
    }

    /**
     * ⚡ Désactiver la sérialisation du modèle pour performance
     */
    public function __serialize(): array
    {
        return [
            'translation_id' => $this->translation->id,
            'translation_data' => [
                'id' => $this->translation->id,
                'original_text' => $this->translation->original_text,
                'source_language' => $this->translation->source_language,
                'sequence' => $this->translation->sequence,
                'session_code' => $this->translation->session->code,
            'created_at' => $this->translation->created_at,
            ],
            'translations' => $this->translations,
        ];
    }
}
