<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TranslationCache extends Model
{
    use HasFactory;

    protected $table = 'translation_cache';

    protected $fillable = [
        'translation_id',
        'target_language',
        'translated_text',
    ];

    protected $casts = [
        'translation_id' => 'integer',
    ];

    public function translation(): BelongsTo
    {
        return $this->belongsTo(Translation::class);
    }
}
