<?php

namespace App\Events;

use App\Models\Session;
use App\Models\Listener;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ListenerLeft implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public Session $session,
        public Listener $listener
    ) {}

    public function broadcastOn(): array
    {
        return [
            new Channel('session.' . $this->session->code),
        ];
    }

    public function broadcastWith(): array
    {
        return [
            'listener_count' => $this->session->connected_listeners,
            'listener' => [
                'id' => $this->listener->id,
                'disconnected_at' => $this->listener->disconnected_at,
            ],
        ];
    }
}
