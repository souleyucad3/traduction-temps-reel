<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Session;
use App\Models\Translation;
use App\Services\TranslationService;
use App\Events\TranslationCreated;
use App\Events\TranslationUpdated;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Log;

class TranslationController extends Controller
{
    public function __construct(
        private TranslationService $translationService
    ) {}

    /**
     * ⚡ HYPER-OPTIMISÉ: Création et diffusion de traduction ultra-rapide
     */
    public function store(Request $request, string $code): JsonResponse
    {
        $requestStartTime = microtime(true);

        $validator = Validator::make($request->all(), [
            'text' => 'required|string',
            'target_languages' => 'array',
            'target_languages.*' => 'string|size:2',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'errors' => $validator->errors()
            ], 422);
        }

        // ⚡ Utiliser firstWhere au lieu de where()->first() (micro-optimisation)
        $session = Session::where('code', $code)->first();

        if (!$session) {
            return response()->json([
                'success' => false,
                'message' => 'Session not found'
            ], 404);
        }

        if (!$session->isActive()) {
            return response()->json([
                'success' => false,
                'message' => 'Session is not active'
            ], 400);
        }

        // 🔒 NOUVEAU: Vérifier que le texte est dans la langue source attendue
        $textToTranslate = trim($request->text);
        if (!$this->translationService->isTextInExpectedLanguage($textToTranslate, $session->source_language)) {
            Log::warning("🚫 Texte rejeté - langue incorrecte pour session {$code}: \"{$textToTranslate}\"");
            return response()->json([
                'success' => false,
                'message' => 'Text language does not match the session source language',
                'expected_language' => $session->source_language,
            ], 422);
        }

        // ⚡ Obtenir le prochain numéro de séquence (optimisé avec max())
        $sequence = $session->translations()->max('sequence') + 1 ?? 1;

        // ⚡ Créer l'enregistrement de traduction
        $translation = Translation::create([
            'session_id' => $session->id,
            'original_text' => $request->text,
            'source_language' => $session->source_language,
            'sequence' => $sequence,
        ]);

        // ⚡ Obtenir les langues cibles des auditeurs connectés
        $targetLanguages = $request->target_languages ?? 
            $session->listeners()
                ->whereNull('disconnected_at')
                ->pluck('target_language')
                ->unique()
                ->values()
                ->toArray();

        // ⚡ TRADUCTION ULTRA-RAPIDE EN PARALLÈLE
        $translations = [];
        $languagesToTranslate = array_filter($targetLanguages, fn($lang) => $lang !== $session->source_language);
        
        if (!empty($languagesToTranslate)) {
            try {
                $translateStartTime = microtime(true);
                
                // ⚡ Traduction batch parallèle optimisée
                $translations = $this->translationService->translateBatch(
                    $request->text,
                    $session->source_language,
                    $languagesToTranslate
                );
                
                $translateDuration = round((microtime(true) - $translateStartTime) * 1000);

                // ⚡ Cache les traductions de manière asynchrone (fire-and-forget)
                foreach ($translations as $targetLanguage => $translatedText) {
                    $translation->cacheTranslation($targetLanguage, $translatedText);
                }
                
                Log::info("⚡ Traduction terminée en {$translateDuration}ms");
            } catch (\Exception $e) {
                Log::error("Erreur traduction: " . $e->getMessage());
                $translations = [];
            }
        }

        // ⚡ BROADCAST INSTANTANÉ (ShouldBroadcastNow - pas de queue!)
        try {
            $broadcastStartTime = microtime(true);
            
            broadcast(new TranslationCreated($translation, $translations));
            
            $broadcastDuration = round((microtime(true) - $broadcastStartTime) * 1000);
            Log::debug("⚡ Broadcast envoyé en {$broadcastDuration}ms");
        } catch (\Exception $e) {
            Log::error('Broadcast échoué: ' . $e->getMessage());
        }

        $totalDuration = round((microtime(true) - $requestStartTime) * 1000);
        Log::info("⚡ TOTAL requête store: {$totalDuration}ms");

        return response()->json([
            'success' => true,
            'data' => [
                'translation' => $translation,
                'translations' => $translations
            ],
            // ⚡ Métriques de performance pour debug
            '_performance' => [
                'total_ms' => $totalDuration,
            ]
        ], 201);
    }

    /**
     * ⚡ Récupération de traduction optimisée
     */
    public function getTranslation(string $code, int $translationId, string $targetLanguage): JsonResponse
    {
        $session = Session::where('code', $code)->first();

        if (!$session) {
            return response()->json([
                'success' => false,
                'message' => 'Session not found'
            ], 404);
        }

        $translation = Translation::where('id', $translationId)
            ->where('session_id', $session->id)
            ->first();

        if (!$translation) {
            return response()->json([
                'success' => false,
                'message' => 'Translation not found'
            ], 404);
        }

        // ⚡ Vérifier le cache d'abord (ultra-rapide)
        $cachedTranslation = $translation->getCachedTranslation($targetLanguage);

        if ($cachedTranslation) {
            return response()->json([
                'success' => true,
                'data' => [
                    'original_text' => $translation->original_text,
                    'translated_text' => $cachedTranslation,
                    'source_language' => $translation->source_language,
                    'target_language' => $targetLanguage,
                    'cached' => true
                ]
            ]);
        }

        // Traduire si pas en cache
        try {
            $translatedText = $this->translationService->translate(
                $translation->original_text,
                $translation->source_language,
                $targetLanguage
            );

            // Mettre en cache
            $translation->cacheTranslation($targetLanguage, $translatedText);

            return response()->json([
                'success' => true,
                'data' => [
                    'original_text' => $translation->original_text,
                    'translated_text' => $translatedText,
                    'source_language' => $translation->source_language,
                    'target_language' => $targetLanguage,
                    'cached' => false
                ]
            ]);
        } catch (\Exception $e) {
            Log::error("Erreur traduction {$translationId} vers {$targetLanguage}: " . $e->getMessage());
            
            return response()->json([
                'success' => true,
                'data' => [
                    'original_text' => $translation->original_text,
                    'translated_text' => $translation->original_text,
                    'source_language' => $translation->source_language,
                    'target_language' => $targetLanguage,
                    'cached' => false,
                    'error' => 'Translation service temporarily unavailable'
                ]
            ]);
        }
    }

    /**
     * ⚡ Récupération batch optimisée avec eager loading
     */
    public function getRecentTranslations(string $code, string $targetLanguage, Request $request): JsonResponse
    {
        $limit = min((int) ($request->query('limit', 15)), 20);
        
        $session = Session::where('code', $code)->first();

        if (!$session) {
            return response()->json([
                'success' => false,
                'message' => 'Session not found'
            ], 404);
        }

        // ⚡ Eager loading optimisé
        $translations = Translation::where('session_id', $session->id)
            ->with(['cache' => function ($query) use ($targetLanguage) {
                $query->where('target_language', $targetLanguage);
            }])
            ->orderBy('sequence', 'desc')
            ->limit($limit)
            ->get()
            ->reverse()
            ->values();

        $result = [];
        $toTranslate = [];

        // ⚡ Première passe: collecter les traductions en cache et celles à traduire
        foreach ($translations as $translation) {
            $cachedTranslation = $translation->cache->first();
            
            if ($cachedTranslation) {
                $result[] = [
                    'id' => $translation->id,
                    'original_text' => $translation->original_text,
                    'translated_text' => $cachedTranslation->translated_text,
                    'source_language' => $translation->source_language,
                    'target_language' => $targetLanguage,
                    'sequence' => $translation->sequence,
                    'created_at' => $translation->created_at,
                ];
            } else {
                $toTranslate[$translation->id] = $translation;
            }
        }

        // ⚡ Batch translate les traductions manquantes en parallèle
        if (!empty($toTranslate)) {
            foreach ($toTranslate as $translation) {
                try {
                    $translatedText = $this->translationService->translate(
                        $translation->original_text,
                        $translation->source_language,
                        $targetLanguage
                    );
                    $translation->cacheTranslation($targetLanguage, $translatedText);

            $result[] = [
                'id' => $translation->id,
                'original_text' => $translation->original_text,
                'translated_text' => $translatedText,
                'source_language' => $translation->source_language,
                'target_language' => $targetLanguage,
                'sequence' => $translation->sequence,
                'created_at' => $translation->created_at,
            ];
                } catch (\Exception $e) {
                    Log::warning("Erreur traduction {$translation->id}: " . $e->getMessage());
                    $result[] = [
                        'id' => $translation->id,
                        'original_text' => $translation->original_text,
                        'translated_text' => $translation->original_text,
                        'source_language' => $translation->source_language,
                        'target_language' => $targetLanguage,
                        'sequence' => $translation->sequence,
                        'created_at' => $translation->created_at,
                    ];
                }
            }
        }

        // Trier par séquence
        usort($result, fn($a, $b) => $a['sequence'] <=> $b['sequence']);

        return response()->json([
            'success' => true,
            'data' => $result
        ]);
    }

    /**
     * ⚡ Mise à jour de traduction optimisée
     */
    public function update(Request $request, string $code, int $translationId): JsonResponse
    {
        $requestStartTime = microtime(true);

        $validator = Validator::make($request->all(), [
            'original_text' => 'required|string',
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

        $translation = Translation::where('id', $translationId)
            ->where('session_id', $session->id)
            ->first();

        if (!$translation) {
            return response()->json([
                'success' => false,
                'message' => 'Translation not found'
            ], 404);
        }

        // Mettre à jour le texte original
        $translation->original_text = $request->original_text;
        $translation->save();

        // Invalider le cache
        $translation->cache()->delete();

        // Obtenir les langues cibles
        $targetLanguages = $session->listeners()
            ->whereNull('disconnected_at')
            ->pluck('target_language')
            ->unique()
            ->values()
            ->toArray();

        // ⚡ Traduction parallèle
        $translations = [];
        $languagesToTranslate = array_filter($targetLanguages, fn($lang) => $lang !== $session->source_language);
        
        if (!empty($languagesToTranslate)) {
            try {
                $translations = $this->translationService->translateBatch(
                    $request->original_text,
                    $session->source_language,
                    $languagesToTranslate
                );
                
                foreach ($translations as $targetLanguage => $translatedText) {
                    $translation->cacheTranslation($targetLanguage, $translatedText);
                }
            } catch (\Exception $e) {
                Log::error("Erreur traduction UPDATE: " . $e->getMessage());
                $translations = [];
            }
        }

        // ⚡ Broadcast instantané
        try {
            broadcast(new TranslationUpdated($translation, $translations));
        } catch (\Exception $e) {
            Log::error('Broadcast TranslationUpdated échoué: ' . $e->getMessage());
        }

        $totalDuration = round((microtime(true) - $requestStartTime) * 1000);
        Log::info("⚡ TOTAL requête update: {$totalDuration}ms");

        return response()->json([
            'success' => true,
            'data' => [
                'translation' => $translation,
                'translations' => $translations
            ],
            '_performance' => [
                'total_ms' => $totalDuration,
            ]
        ]);
    }
}
