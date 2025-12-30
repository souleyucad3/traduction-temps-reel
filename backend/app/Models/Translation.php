<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Translation extends Model
{
    use HasFactory;

    protected $fillable = [
        'session_id',
        'original_text',
        'source_language',
        'sequence',
    ];

    protected $casts = [
        'session_id' => 'integer',
        'sequence' => 'integer',
    ];

    public function session(): BelongsTo
    {
        return $this->belongsTo(Session::class);
    }

    public function cache(): HasMany
    {
        return $this->hasMany(TranslationCache::class);
    }

    public function getCachedTranslation(string $targetLanguage): ?string
    {
        $cached = $this->cache()
            ->where('target_language', $targetLanguage)
            ->first();

        return $cached?->translated_text;
    }

    public function cacheTranslation(string $targetLanguage, string $translatedText): void
    {
        $this->cache()->updateOrCreate(
            ['target_language' => $targetLanguage],
            ['translated_text' => $translatedText]
        );
    }
}
