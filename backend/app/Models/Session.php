<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Session extends Model
{
    use HasFactory;

    protected $fillable = [
        'code',
        'user_id',
        'presenter_name',
        'title',
        'status',
        'source_language',
        'connected_listeners',
        'started_at',
        'ended_at',
    ];

    protected $casts = [
        'started_at' => 'datetime',
        'ended_at' => 'datetime',
        'connected_listeners' => 'integer',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function translations(): HasMany
    {
        return $this->hasMany(Translation::class);
    }

    public function listeners(): HasMany
    {
        return $this->hasMany(Listener::class);
    }

    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    public function isPaused(): bool
    {
        return $this->status === 'paused';
    }

    public function isEnded(): bool
    {
        return $this->status === 'ended';
    }

    public static function generateUniqueCode(): string
    {
        do {
            $code = strtoupper(substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'), 0, 6));
        } while (self::where('code', $code)->exists());

        return $code;
    }

    public function incrementListeners(): void
    {
        $this->increment('connected_listeners');
    }

    public function decrementListeners(): void
    {
        $this->decrement('connected_listeners');
    }

    /**
     * Get the most recent active session
     */
    public static function getActiveSession(): ?self
    {
        return self::where('status', 'active')
            ->orderBy('started_at', 'desc')
            ->first();
    }

    /**
     * Get recent translations for presentation mode (last 4-5)
     */
    public function getRecentTranslations(int $limit = 5): \Illuminate\Database\Eloquent\Collection
    {
        return $this->translations()
            ->orderBy('sequence', 'desc')
            ->limit($limit)
            ->get()
            ->reverse()
            ->values();
    }
}
