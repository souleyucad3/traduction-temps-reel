<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Session;
use App\Events\SessionCreated;
use App\Events\SessionStatusChanged;
use App\Services\TranslationService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Validator;

class SessionController extends Controller
{
    public function __construct(
        private TranslationService $translationService
    ) {}
    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'presenter_name' => 'nullable|string|max:255',
            'title' => 'nullable|string|max:255',
            'source_language' => 'required|string|min:2|max:10',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'errors' => $validator->errors()
            ], 422);
        }

        $session = Session::create([
            'code' => Session::generateUniqueCode(),
            'user_id' => $request->user()->id,
            'presenter_name' => $request->presenter_name ?? $request->user()->name ?? 'Anonymous',
            'title' => $request->title ?? 'Translation Session',
            'source_language' => $request->source_language,
            'status' => 'active',
            'started_at' => now(),
        ]);

        // Broadcast disabled temporarily - will be enabled when Reverb server is running
        // broadcast(new SessionCreated($session))->toOthers();

        return response()->json([
            'success' => true,
            'data' => $session
        ], 201);
    }

    public function show(string $code): JsonResponse
    {
        $session = Session::where('code', $code)->first();

        if (!$session) {
            return response()->json([
                'success' => false,
                'message' => 'Session not found'
            ], 404);
        }

        return response()->json([
            'success' => true,
            'data' => $session
        ]);
    }

    public function updateStatus(Request $request, string $code): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'status' => 'required|in:active,paused,ended',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'errors' => $validator->errors()
            ], 422);
        }

        $session = Session::where('code', $code)->first();

        if (!$session) {
            return response()->json([
                'success' => false,
                'message' => 'Session not found'
            ], 404);
        }

        $oldStatus = $session->status;
        $session->status = $request->status;

        if ($request->status === 'ended') {
            $session->ended_at = now();
        }

        $session->save();

        try {
            broadcast(new SessionStatusChanged($session, $oldStatus))->toOthers();
        } catch (\Exception $e) {
            // Logger l'erreur mais ne pas bloquer la réponse
            \Log::warning('Broadcasting failed: ' . $e->getMessage());
        }

        return response()->json([
            'success' => true,
            'data' => $session
        ]);
    }

    public function getListeners(string $code): JsonResponse
    {
        $session = Session::where('code', $code)
            ->with(['listeners' => function ($query) {
                $query->whereNull('disconnected_at');
            }])
            ->first();

        if (!$session) {
            return response()->json([
                'success' => false,
                'message' => 'Session not found'
            ], 404);
        }

        return response()->json([
            'success' => true,
            'data' => [
                'count' => $session->listeners->count(),
                'listeners' => $session->listeners
            ]
        ]);
    }

    public function getTranslations(string $code, Request $request): JsonResponse
    {
        $session = Session::where('code', $code)
            ->with('translations')
            ->first();

        if (!$session) {
            return response()->json([
                'success' => false,
                'message' => 'Session not found'
            ], 404);
        }

        // Si une langue cible est demandée, charger aussi les traductions en cache
        $targetLanguage = $request->query('target_language');
        $limit = $request->query('limit'); // Support pour limiter le nombre de traductions
        $recent = $request->query('recent', false); // Si true, retourner les N dernières traductions
        
        if ($targetLanguage) {
            $query = $session->translations()
                ->with(['cache' => function ($query) use ($targetLanguage) {
                    $query->where('target_language', $targetLanguage);
                }]);
            
            // Si recent=true, prendre les N dernières traductions
            if ($recent && $limit) {
                $query->orderBy('sequence', 'desc')->limit((int)$limit);
                $translations = $query->get()->reverse()->values();
            } else {
                $query->orderBy('sequence');
                if ($limit) {
                    $query->limit((int)$limit);
                }
                $translations = $query->get();
            }

            // Retourner immédiatement les traductions avec cache (les autres seront générées côté frontend)
            $translationsWithCache = $translations->map(function ($translation) use ($targetLanguage) {
                $cachedTranslation = $translation->cache->first();
                
                return [
                    'id' => $translation->id,
                    'original_text' => $translation->original_text,
                    'source_language' => $translation->source_language,
                    'sequence' => $translation->sequence,
                    'created_at' => $translation->created_at,
                    'translated_text' => $cachedTranslation ? $cachedTranslation->translated_text : null,
                ];
            });

            return response()->json([
                'success' => true,
                'data' => $translationsWithCache,
                'total' => $session->translations()->count() // Retourner le total pour savoir combien charger en arrière-plan
            ]);
        }

        $query = $session->translations()->orderBy('sequence');
        if ($limit) {
            $query->limit((int)$limit);
        }

        return response()->json([
            'success' => true,
            'data' => $query->get(),
            'total' => $session->translations()->count()
        ]);
    }

    public function getPresentationData(string $code): JsonResponse
    {
        $session = Session::where('code', $code)->first();

        if (!$session) {
            return response()->json([
                'success' => false,
                'message' => 'Session not found'
            ], 404);
        }

        // Get last 5 translations with eager loading of cache
        $recentTranslations = $session->translations()
            ->with('cache')
            ->orderBy('sequence', 'desc')
            ->limit(5)
            ->get()
            ->reverse()
            ->values();

        // Load cached translations for all target languages
        $translationsWithCache = [];
        foreach ($recentTranslations as $translation) {
            $translationData = [
                'id' => $translation->id,
                'original_text' => $translation->original_text,
                'source_language' => $translation->source_language,
                'sequence' => $translation->sequence,
                'created_at' => $translation->created_at,
                'translations' => []
            ];

            // Get all cached translations for this translation
            foreach ($translation->cache as $cache) {
                $translationData['translations'][$cache->target_language] = $cache->translated_text;
            }

            $translationsWithCache[] = $translationData;
        }

        return response()->json([
            'success' => true,
            'data' => [
                'session' => [
                    'code' => $session->code,
                    'title' => $session->title,
                    'presenter_name' => $session->presenter_name,
                    'source_language' => $session->source_language,
                    'status' => $session->status,
                ],
                'translations' => $translationsWithCache
            ]
        ]);
    }

    public function getActiveSession(): JsonResponse
    {
        $session = Session::getActiveSession();

        if (!$session) {
            return response()->json([
                'success' => false,
                'message' => 'No active session found'
            ], 404);
        }

        return response()->json([
            'success' => true,
            'data' => $session
        ]);
    }

    /**
     * Get the two most recent active sessions for the authenticated user
     */
    public function getMyActiveSession(Request $request): JsonResponse
    {
        $sessions = Session::where('user_id', $request->user()->id)
            ->where('status', 'active')
            ->orderBy('started_at', 'desc')
            ->limit(2)
            ->get();

        if ($sessions->isEmpty()) {
            return response()->json([
                'success' => false,
                'message' => 'No active session found for this user'
            ], 404);
        }

        // Si une seule session, retourner l'objet directement pour la compatibilité
        // Sinon retourner un tableau
        if ($sessions->count() === 1) {
            return response()->json([
                'success' => true,
                'data' => $sessions->first(),
                'isMultiple' => false
            ]);
        }

        return response()->json([
            'success' => true,
            'data' => $sessions,
            'isMultiple' => true
        ]);
    }

    public function getMySessions(Request $request): JsonResponse
    {
        $sessions = Session::where('user_id', $request->user()->id)
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $sessions
        ]);
    }

    /**
     * Delete a session permanently (only for the session owner)
     */
    public function destroy(Request $request, string $code): JsonResponse
    {
        $session = Session::where('code', $code)->first();

        if (!$session) {
            return response()->json([
                'success' => false,
                'message' => 'Session not found'
            ], 404);
        }

        // Vérifier que l'utilisateur est le propriétaire de la session
        if ($session->user_id !== $request->user()->id) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: You can only delete your own sessions'
            ], 403);
        }

        // Supprimer la session et toutes ses relations (cascades)
        $session->delete();

        return response()->json([
            'success' => true,
            'message' => 'Session deleted successfully'
        ]);
    }
}
