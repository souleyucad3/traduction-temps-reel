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
 * Diffusion IMMÉDIATE sans passer par la queue
 */
class TranslationUpdated implements ShouldBroadcastNow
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
        return 'TranslationUpdated';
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
            'updated_at' => $this->translation->updated_at->toISOString(),
            // ⚡ Timestamp pour mesurer la latence côté client
            'broadcast_at' => now()->toISOString(),
        ];
    }
}
