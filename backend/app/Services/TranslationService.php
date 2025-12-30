<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use GuzzleHttp\Client;
use GuzzleHttp\Pool;
use GuzzleHttp\Psr7\Request;
use GuzzleHttp\Promise;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Handler\CurlMultiHandler;

class TranslationService
{
    private string $primaryService;
    private ?string $googleApiKey;
    private ?string $deeplApiKey;
    private ?string $azureTranslatorKey;
    private ?string $azureTranslatorRegion;
    private ?string $azureTranslatorEndpoint;
    
    // ⚡ HYPER-OPTIMISÉ: Configuration pour vitesse MAXIMALE
    private const TIMEOUT_SECONDS = 1.5;        // ⚡ Réduit à 1.5 secondes (était 3s)
    private const CONNECT_TIMEOUT = 0.5;        // ⚡ Timeout connexion: 500ms
    private const MAX_RETRIES = 1;              // ⚡ 1 seul retry (vitesse > fiabilité)
    
    // Client HTTP persistant (réutilise les connexions)
    private static ?Client $httpClient = null;
    private static ?Client $deeplClient = null;
    private static ?Client $googleClient = null;
    private static ?Client $azureClient = null;

    public function __construct()
    {
        $this->primaryService = config('services.translation.driver', 'deepl');
        $this->googleApiKey = config('services.translation.google_api_key');
        $this->deeplApiKey = config('services.translation.deepl_api_key');
        $this->azureTranslatorKey = config('services.translation.azure_translator_key');
        $this->azureTranslatorRegion = config('services.translation.azure_translator_region', 'global');
        $this->azureTranslatorEndpoint = config('services.translation.azure_translator_endpoint', 'https://api.cognitive.microsofttranslator.com');
        
        // Initialiser les clients HTTP persistants une seule fois
        $this->initializeClients();
    }

    /**
     * ⚡ OPTIMISATION CRITIQUE: Clients HTTP persistants avec connexions keep-alive
     * Réutilise les connexions TCP/SSL pour éliminer le handshake à chaque requête
     */
    private function initializeClients(): void
    {
        if (self::$httpClient === null) {
            // Handler optimisé pour connexions parallèles
            $handler = new CurlMultiHandler();
            $stack = HandlerStack::create($handler);
            
            self::$httpClient = new Client([
                'handler' => $stack,
                'timeout' => self::TIMEOUT_SECONDS,
                'connect_timeout' => self::CONNECT_TIMEOUT,
                'verify' => config('app.env') === 'production',
                'http_errors' => false,
                'headers' => [
                    'Connection' => 'keep-alive',
                    'Accept-Encoding' => 'gzip, deflate',
                ],
                // Options cURL pour performance maximale
                'curl' => [
                    CURLOPT_TCP_KEEPALIVE => 1,
                    CURLOPT_TCP_KEEPIDLE => 60,
                    CURLOPT_TCP_KEEPINTVL => 30,
                    CURLOPT_TCP_NODELAY => 1,           // Désactive Nagle's algorithm
                    CURLOPT_FRESH_CONNECT => 0,         // Réutilise les connexions
                    CURLOPT_FORBID_REUSE => 0,          // Ne ferme pas les connexions
                    CURLOPT_DNS_CACHE_TIMEOUT => 3600,  // Cache DNS 1 heure
                    CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4, // Force IPv4 (plus rapide)
                ],
            ]);
        }

        // Client DeepL optimisé
        if (self::$deeplClient === null && $this->deeplApiKey) {
            $isFreeKey = str_contains($this->deeplApiKey, ':fx');
            $baseUri = $isFreeKey 
                ? 'https://api-free.deepl.com'
                : 'https://api.deepl.com';
            
            self::$deeplClient = new Client([
                'base_uri' => $baseUri,
                'timeout' => self::TIMEOUT_SECONDS,
                'connect_timeout' => self::CONNECT_TIMEOUT,
                'verify' => config('app.env') === 'production',
                'http_errors' => false,
                'headers' => [
                    'Authorization' => "DeepL-Auth-Key {$this->deeplApiKey}",
                    'Content-Type' => 'application/x-www-form-urlencoded',
                    'Connection' => 'keep-alive',
                    'Accept-Encoding' => 'gzip, deflate',
                ],
                'curl' => [
                    CURLOPT_TCP_KEEPALIVE => 1,
                    CURLOPT_TCP_NODELAY => 1,
                    CURLOPT_FRESH_CONNECT => 0,
                    CURLOPT_FORBID_REUSE => 0,
                    CURLOPT_DNS_CACHE_TIMEOUT => 3600,
                    CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
                ],
            ]);
        }

        // Client Google optimisé
        if (self::$googleClient === null && $this->googleApiKey) {
            self::$googleClient = new Client([
                'base_uri' => 'https://translation.googleapis.com',
                'timeout' => self::TIMEOUT_SECONDS,
                'connect_timeout' => self::CONNECT_TIMEOUT,
                'verify' => config('app.env') === 'production',
                'http_errors' => false,
                'headers' => [
                    'Connection' => 'keep-alive',
                    'Accept-Encoding' => 'gzip, deflate',
                ],
                'curl' => [
                    CURLOPT_TCP_KEEPALIVE => 1,
                    CURLOPT_TCP_NODELAY => 1,
                    CURLOPT_FRESH_CONNECT => 0,
                    CURLOPT_FORBID_REUSE => 0,
                    CURLOPT_DNS_CACHE_TIMEOUT => 3600,
                    CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
                ],
            ]);
        }

        // Client Microsoft Azure Translator optimisé (pour l'arabe libanais)
        if (self::$azureClient === null && $this->azureTranslatorKey) {
            self::$azureClient = new Client([
                'base_uri' => $this->azureTranslatorEndpoint,
                'timeout' => self::TIMEOUT_SECONDS,
                'connect_timeout' => self::CONNECT_TIMEOUT,
                'verify' => config('app.env') === 'production',
                'http_errors' => false,
                'headers' => [
                    'Ocp-Apim-Subscription-Key' => $this->azureTranslatorKey,
                    'Ocp-Apim-Subscription-Region' => $this->azureTranslatorRegion,
                    'Content-Type' => 'application/json',
                    'Connection' => 'keep-alive',
                    'Accept-Encoding' => 'gzip, deflate',
                ],
                'curl' => [
                    CURLOPT_TCP_KEEPALIVE => 1,
                    CURLOPT_TCP_NODELAY => 1,
                    CURLOPT_FRESH_CONNECT => 0,
                    CURLOPT_FORBID_REUSE => 0,
                    CURLOPT_DNS_CACHE_TIMEOUT => 3600,
                    CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
                ],
            ]);
        }
    }

    /**
     * ⚡ HYPER-OPTIMISÉ: Traduction batch parallèle avec connexions persistantes
     * Traduit vers PLUSIEURS langues EN PARALLÈLE (OPTIMISATION CRITIQUE)
     */
    public function translateBatch(string $text, string $sourceLanguage, array $targetLanguages): array
    {
        $startTime = microtime(true);
        $text = trim($text);
        
        if (empty($text) || empty($targetLanguages)) {
            return [];
        }

        $results = [];
        $toTranslate = [];

        // 1. Vérifier le cache REDIS ultra-rapide (< 1ms)
        foreach ($targetLanguages as $targetLang) {
            if ($targetLang === $sourceLanguage) {
                $results[$targetLang] = $text;
                continue;
            }

            $cacheKey = $this->getCacheKey($text, $sourceLanguage, $targetLang);
            $cached = Cache::get($cacheKey);
            
            if ($cached !== null) {
                $results[$targetLang] = $cached;
            } else {
                $toTranslate[$targetLang] = $cacheKey;
            }
        }

        // 2. Si toutes les traductions sont en cache, retourner IMMÉDIATEMENT
        if (empty($toTranslate)) {
            $duration = round((microtime(true) - $startTime) * 1000, 2);
            Log::debug("⚡ CACHE HIT: Toutes traductions en cache ({$duration}ms)");
            return $results;
        }

        // 3. Traduire en PARALLÈLE avec connexions persistantes
        $parallelTranslations = $this->translateInParallelUltraFast($text, $sourceLanguage, array_keys($toTranslate));

        // 4. Mettre en cache et ajouter aux résultats
        foreach ($parallelTranslations as $lang => $translation) {
            $cacheKey = $toTranslate[$lang];
            // Cache 30 jours avec écriture asynchrone si possible
            Cache::put($cacheKey, $translation, now()->addDays(30));
            $results[$lang] = $translation;
        }

        $duration = round((microtime(true) - $startTime) * 1000, 2);
        Log::info("⚡ Traduction batch terminée en {$duration}ms pour " . count($toTranslate) . " langue(s)");

        return $results;
    }

    /**
     * ⚡ ULTRA-FAST: Traduction parallèle optimisée avec Promises
     * Utilise Azure pour l'arabe libanais (apc), DeepL/Google pour le reste
     */
    private function translateInParallelUltraFast(string $text, string $sourceLanguage, array $targetLanguages): array
    {
        $results = [];
        
        // ⚡ Séparer les langues qui nécessitent Azure (arabe libanais) des autres
        $azureLanguages = [];
        $standardLanguages = [];
        
        foreach ($targetLanguages as $lang) {
            if ($lang === 'apc' && self::$azureClient) {
                // L'arabe libanais nécessite Azure Translator
                $azureLanguages[] = $lang;
            } else {
                $standardLanguages[] = $lang;
            }
        }
        
        // ⚡ Traduire vers l'arabe libanais avec Azure (en parallèle)
        if (!empty($azureLanguages)) {
            $azureResults = $this->translateWithAzureUltraFast($text, $sourceLanguage, $azureLanguages);
            $results = array_merge($results, $azureResults);
            Log::info("⚡ Azure Translator utilisé pour: " . implode(', ', $azureLanguages));
        }
        
        // ⚡ Traduire les autres langues avec DeepL ou Google (en parallèle)
        if (!empty($standardLanguages)) {
            $service = $this->getAvailableServices()[0] ?? 'deepl';

            if ($service === 'deepl' && self::$deeplClient) {
                $standardResults = $this->translateWithDeepLUltraFast($text, $sourceLanguage, $standardLanguages);
            } else if (self::$googleClient) {
                $standardResults = $this->translateWithGoogleUltraFast($text, $sourceLanguage, $standardLanguages);
            } else {
                $standardResults = [];
            }
            
            $results = array_merge($results, $standardResults);
        }

        return $results;
    }

    /**
     * ⚡ DeepL ULTRA-FAST avec Promise/Pool et connexions persistantes
     */
    private function translateWithDeepLUltraFast(string $text, string $sourceLanguage, array $targetLanguages): array
    {
        if (!self::$deeplClient) {
            return [];
        }

        $results = [];
        $promises = [];

        // Créer toutes les requêtes en parallèle
        foreach ($targetLanguages as $targetLang) {
            $promises[$targetLang] = self::$deeplClient->postAsync('/v2/translate', [
                'form_params' => [
                    'text' => $text,
                    'source_lang' => strtoupper($sourceLanguage),
                    'target_lang' => strtoupper($targetLang === 'en' ? 'EN-US' : $targetLang),
                ],
            ]);
        }

        // Exécuter toutes les requêtes simultanément
        $responses = Promise\Utils::settle($promises)->wait();

        // Traiter les résultats
        foreach ($responses as $targetLang => $response) {
            if ($response['state'] === 'fulfilled') {
                $body = json_decode($response['value']->getBody(), true);
                if (isset($body['translations'][0]['text'])) {
                    $results[$targetLang] = $body['translations'][0]['text'];
                } else {
                    $results[$targetLang] = $text;
                }
            } else {
                Log::warning("DeepL async failed for {$targetLang}: " . ($response['reason'] ?? 'Unknown'));
                $results[$targetLang] = $text;
            }
        }

        return $results;
    }

    /**
     * ⚡ Google Translate ULTRA-FAST avec Promise/Pool et connexions persistantes
     */
    private function translateWithGoogleUltraFast(string $text, string $sourceLanguage, array $targetLanguages): array
    {
        if (!self::$googleClient || empty($this->googleApiKey)) {
            return [];
        }

        $results = [];
        $promises = [];

        foreach ($targetLanguages as $targetLang) {
            $promises[$targetLang] = self::$googleClient->postAsync('/language/translate/v2', [
                'query' => [
                    'key' => $this->googleApiKey,
                ],
                'form_params' => [
                    'q' => $text,
                    'source' => $sourceLanguage,
                    'target' => $targetLang,
                    'format' => 'text',
                ],
            ]);
        }

        $responses = Promise\Utils::settle($promises)->wait();

        foreach ($responses as $targetLang => $response) {
            if ($response['state'] === 'fulfilled') {
                $body = json_decode($response['value']->getBody(), true);
                if (isset($body['data']['translations'][0]['translatedText'])) {
                    $results[$targetLang] = $body['data']['translations'][0]['translatedText'];
                } else {
                    $results[$targetLang] = $text;
                }
            } else {
                Log::warning("Google async failed for {$targetLang}: " . ($response['reason'] ?? 'Unknown'));
                $results[$targetLang] = $text;
            }
        }

        return $results;
    }

    /**
     * ⚡ Microsoft Azure Translator ULTRA-FAST avec Promise/Pool et connexions persistantes
     * Spécialement optimisé pour l'arabe libanais (apc)
     */
    private function translateWithAzureUltraFast(string $text, string $sourceLanguage, array $targetLanguages): array
    {
        if (!self::$azureClient || empty($this->azureTranslatorKey)) {
            return [];
        }

        $results = [];
        $promises = [];

        // Microsoft Translator API v3 - format des codes de langue
        $azureSourceLang = $this->mapToAzureLanguageCode($sourceLanguage);

        foreach ($targetLanguages as $targetLang) {
            $azureTargetLang = $this->mapToAzureLanguageCode($targetLang);
            
            $promises[$targetLang] = self::$azureClient->postAsync('/translate', [
                'query' => [
                    'api-version' => '3.0',
                    'from' => $azureSourceLang,
                    'to' => $azureTargetLang,
                ],
                'json' => [
                    ['text' => $text]
                ],
            ]);
        }

        $responses = Promise\Utils::settle($promises)->wait();

        foreach ($responses as $targetLang => $response) {
            if ($response['state'] === 'fulfilled') {
                $body = json_decode($response['value']->getBody(), true);
                if (isset($body[0]['translations'][0]['text'])) {
                    $results[$targetLang] = $body[0]['translations'][0]['text'];
                } else {
                    $results[$targetLang] = $text;
                }
            } else {
                Log::warning("Azure Translator async failed for {$targetLang}: " . ($response['reason'] ?? 'Unknown'));
                $results[$targetLang] = $text;
            }
        }

        return $results;
    }

    /**
     * Mapper les codes de langue vers les codes Microsoft Azure
     */
    private function mapToAzureLanguageCode(string $languageCode): string
    {
        return match($languageCode) {
            'apc' => 'apc',  // Arabe levantin nord (libanais)
            'ar' => 'ar',    // Arabe standard
            'en' => 'en',    // Anglais
            'fr' => 'fr',    // Français
            'fa' => 'fa',    // Farsi/Persan
            'ur' => 'ur',    // Urdu
            'zh' => 'zh-Hans', // Chinois simplifié
            default => $languageCode
        };
    }

    /**
     * ⚡ Traduction simple optimisée (pour une seule langue)
     */
    public function translate(string $text, string $sourceLanguage, string $targetLanguage): string
    {
        $text = trim($text);
        if (empty($text)) {
            return $text;
        }

        // Vérifier le cache
        $cacheKey = $this->getCacheKey($text, $sourceLanguage, $targetLanguage);
        $cached = Cache::get($cacheKey);
        if ($cached !== null) {
            return $cached;
        }

        // Traduire (utilise le batch même pour une seule langue pour profiter des optimisations)
        $results = $this->translateBatch($text, $sourceLanguage, [$targetLanguage]);
        
        return $results[$targetLanguage] ?? $text;
    }

    /**
     * Obtenir les services disponibles par ordre de priorité
     */
    private function getAvailableServices(): array
    {
        $services = [];
        
        if ($this->isServiceConfigured($this->primaryService)) {
            $services[] = $this->primaryService;
        }

        $fallbackService = $this->primaryService === 'google' ? 'deepl' : 'google';
        if ($this->isServiceConfigured($fallbackService) && !in_array($fallbackService, $services)) {
            $services[] = $fallbackService;
        }

        return $services;
    }

    /**
     * Vérifier si un service est configuré
     */
    private function isServiceConfigured(string $service): bool
    {
        return match($service) {
            'google' => !empty($this->googleApiKey) && $this->googleApiKey !== 'your-google-translate-api-key',
            'deepl' => !empty($this->deeplApiKey) && $this->deeplApiKey !== 'your-deepl-api-key',
            default => false
        };
    }

    /**
     * Générer la clé de cache
     */
    private function getCacheKey(string $text, string $sourceLanguage, string $targetLanguage): string
    {
        return 'translation:' . md5($text) . ":{$sourceLanguage}:{$targetLanguage}";
    }

    public function getSupportedLanguages(): array
    {
        return [
            'apc' => 'العربية اللبنانية',  // Arabe libanais
            'ar' => 'العربية',              // Arabe standard
            'en' => 'English',
            'fa' => 'فارسی',
            'fr' => 'Français',
            'ur' => 'اردو',
            'zh' => '中文',
        ];
    }

    /**
     * ⚡ Pré-chauffer les connexions (appeler au démarrage de session)
     */
    public function warmupConnections(): void
    {
        // Faire une requête légère pour établir les connexions
        try {
            if (self::$deeplClient) {
                self::$deeplClient->get('/v2/usage', ['timeout' => 1]);
            }
            if (self::$googleClient) {
                self::$googleClient->get('/language/translate/v2/languages', [
                    'query' => ['key' => $this->googleApiKey, 'target' => 'en'],
                    'timeout' => 1
                ]);
            }
            if (self::$azureClient) {
                self::$azureClient->get('/languages', [
                    'query' => ['api-version' => '3.0'],
                    'timeout' => 1
                ]);
            }
            Log::debug('⚡ Connexions API de traduction pré-chauffées');
        } catch (\Exception $e) {
            // Ignorer les erreurs de warmup
        }
    }

    /**
     * 🔒 Détecter la langue d'un texte avec Azure Translator
     * Retourne le code de langue détecté et le score de confiance
     */
    public function detectLanguage(string $text): ?array
    {
        if (!$this->azureTranslatorKey || empty(trim($text))) {
            return null;
        }

        try {
            $response = self::$azureClient->post('/detect', [
                'query' => ['api-version' => '3.0'],
                'headers' => [
                    'Ocp-Apim-Subscription-Key' => $this->azureTranslatorKey,
                    'Ocp-Apim-Subscription-Region' => $this->azureTranslatorRegion,
                    'Content-Type' => 'application/json',
                ],
                'json' => [['Text' => $text]],
                'timeout' => 2.0,
            ]);

            $data = json_decode($response->getBody()->getContents(), true);
            
            if (!empty($data) && isset($data[0]['language'])) {
                $detectedLang = $data[0]['language'];
                $confidence = $data[0]['score'] ?? 0;
                
                Log::debug("🔍 Langue détectée: {$detectedLang} (confiance: " . round($confidence * 100) . "%)");
                
                return [
                    'language' => $detectedLang,
                    'confidence' => $confidence,
                ];
            }
        } catch (\Exception $e) {
            Log::warning("Détection de langue échouée: " . $e->getMessage());
        }

        return null;
    }

    /**
     * 🔒 Vérifier si le texte correspond à la langue source attendue
     * Retourne true si le texte est dans la bonne langue (ou si la détection échoue)
     */
    public function isTextInExpectedLanguage(string $text, string $expectedLanguage): bool
    {
        $detection = $this->detectLanguage($text);
        
        if ($detection === null) {
            // Si la détection échoue, accepter le texte (fail-open)
            Log::debug("🔍 Détection de langue échouée, texte accepté par défaut");
            return true;
        }

        $detectedLang = $detection['language'];
        $confidence = $detection['confidence'];
        
        // Mapping des variantes de langues
        $languageGroups = [
            'ar' => ['ar', 'apc', 'ar-LB', 'ar-SA', 'ar-EG', 'ar-MA'],  // Variantes arabes
            'apc' => ['ar', 'apc', 'ar-LB'],  // Arabe levantin
            'zh' => ['zh', 'zh-Hans', 'zh-Hant', 'zh-CN', 'zh-TW'],  // Variantes chinoises
            'en' => ['en', 'en-US', 'en-GB'],  // Variantes anglaises
            'fr' => ['fr', 'fr-FR', 'fr-CA'],  // Variantes françaises
            'fa' => ['fa', 'fa-IR'],  // Persan
            'ur' => ['ur', 'ur-PK'],  // Urdu
        ];

        // Obtenir le groupe de langues acceptables pour la langue attendue
        $acceptedLanguages = $languageGroups[$expectedLanguage] ?? [$expectedLanguage];
        
        // Vérifier si la langue détectée est dans le groupe accepté
        $isMatch = in_array($detectedLang, $acceptedLanguages) || 
                   strpos($detectedLang, $expectedLanguage) === 0 ||
                   strpos($expectedLanguage, $detectedLang) === 0;

        // 🔒 LOGIQUE STRICTE:
        // - Si la langue correspond → ACCEPTER
        // - Si la langue NE correspond PAS → REJETER (peu importe la confiance)
        
        if ($isMatch) {
            Log::debug("✅ Langue correcte: {$detectedLang} correspond à {$expectedLanguage} (confiance: " . round($confidence * 100) . "%)");
            return true;
        }
        
        // La langue ne correspond pas → REJETER
        Log::info("🚫 Texte REJETÉ - langue incorrecte. Attendu: {$expectedLanguage}, Détecté: {$detectedLang} (confiance: " . round($confidence * 100) . "%): \"{$text}\"");
        return false;
    }
}
