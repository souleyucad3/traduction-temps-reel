<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('translation_cache', function (Blueprint $table) {
            $table->id();
            $table->foreignId('translation_id')->constrained()->onDelete('cascade');
            $table->string('target_language', 10);
            $table->text('translated_text');
            $table->timestamps();
            
            $table->unique(['translation_id', 'target_language']);
            $table->index('translation_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('translation_cache');
    }
};
