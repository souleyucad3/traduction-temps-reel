<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Listener extends Model
{
    use HasFactory;

    protected $fillable = [
        'session_id',
        'socket_id',
        'target_language',
        'connected_at',
        'disconnected_at',
    ];

    protected $casts = [
        'session_id' => 'integer',
        'connected_at' => 'datetime',
        'disconnected_at' => 'datetime',
    ];

    public function session(): BelongsTo
    {
        return $this->belongsTo(Session::class);
    }

    public function isConnected(): bool
    {
        return $this->disconnected_at === null;
    }
}
