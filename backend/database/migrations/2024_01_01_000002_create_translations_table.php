<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('translations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('session_id')->constrained()->onDelete('cascade');
            $table->text('original_text');
            $table->string('source_language', 10);
            $table->integer('sequence')->default(0);
            $table->timestamps();
            
            $table->index('session_id');
            $table->index(['session_id', 'sequence']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('translations');
    }
};
