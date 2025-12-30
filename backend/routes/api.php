<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\SessionController;
use App\Http\Controllers\Api\TranslationController;
use App\Http\Controllers\Api\ListenerController;
use App\Http\Controllers\Api\PresentationController;
use App\Http\Controllers\Auth\AuthenticatedSessionController;
use App\Http\Controllers\Auth\RegisteredUserController;
use App\Http\Controllers\Auth\GoogleAuthController;

// Authentication Routes
Route::prefix('auth')->group(function () {
    Route::post('/register', [RegisteredUserController::class, 'store'])->middleware('guest');
    Route::post('/login', [AuthenticatedSessionController::class, 'store'])->middleware('guest');
    Route::post('/logout', [AuthenticatedSessionController::class, 'destroy'])->middleware('auth:sanctum');
    
    // Google OAuth - Using cache instead of sessions
    Route::get('/google', [GoogleAuthController::class, 'redirect'])->middleware('guest');
    Route::get('/google/callback', [GoogleAuthController::class, 'callback'])->middleware('guest');
});

// Protected User Route
Route::middleware(['auth:sanctum'])->get('/user', function (Request $request) {
    return response()->json([
        'success' => true,
        'data' => $request->user()
    ]);
});

// Session Routes
Route::prefix('sessions')->group(function () {
    // Protected routes - require authentication
    Route::post('/', [SessionController::class, 'store'])->middleware('auth:sanctum');
    Route::get('/my/active', [SessionController::class, 'getMyActiveSession'])->middleware('auth:sanctum');
    Route::get('/my/all', [SessionController::class, 'getMySessions'])->middleware('auth:sanctum');
    Route::patch('/{code}/status', [SessionController::class, 'updateStatus'])->middleware('auth:sanctum');
    Route::delete('/{code}', [SessionController::class, 'destroy'])->middleware('auth:sanctum');
    
    // Public routes - no authentication required
    Route::get('/{code}', [SessionController::class, 'show']);
    Route::get('/{code}/listeners', [SessionController::class, 'getListeners']);
    Route::get('/{code}/translations', [SessionController::class, 'getTranslations']);
    Route::get('/{code}/presentation', [SessionController::class, 'getPresentationData']);
});

// Presentation Routes
Route::prefix('presentation')->group(function () {
    Route::get('/', [SessionController::class, 'getActiveSession']);
});

Route::prefix('sessions/{code}/presentation')->group(function () {
    Route::get('/controls', [PresentationController::class, 'getControls']);
    Route::patch('/controls', [PresentationController::class, 'updateControls']);
});

// Translation Routes
Route::prefix('sessions/{code}/translations')->group(function () {
    Route::post('/', [TranslationController::class, 'store']);
    Route::get('/recent/{targetLanguage}', [TranslationController::class, 'getRecentTranslations']);
    Route::get('/{translationId}/{targetLanguage}', [TranslationController::class, 'getTranslation']);
    Route::patch('/{translationId}', [TranslationController::class, 'update'])->middleware('auth:sanctum');
});

// Listener Routes
Route::prefix('sessions/{code}/listeners')->group(function () {
    Route::post('/join', [ListenerController::class, 'join']);
    Route::post('/leave', [ListenerController::class, 'leave']);
    Route::patch('/language', [ListenerController::class, 'updateLanguage']);
});

// Health check
Route::get('/health', function () {
    return response()->json([
        'status' => 'ok',
        'timestamp' => now()->toIso8601String()
    ]);
});
