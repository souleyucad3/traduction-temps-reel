<?php

namespace App\Events;

use App\Models\Session;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class SessionStatusChanged implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public Session $session,
        public string $oldStatus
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
            'session' => $this->session,
            'old_status' => $this->oldStatus,
        ];
    }
}
