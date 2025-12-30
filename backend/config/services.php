<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services - ⚡ OPTIMISÉ POUR PERFORMANCE MAXIMALE
    |--------------------------------------------------------------------------
    */

    'translation' => [
        // ⚡ DeepL comme service par défaut (plus rapide et précis)
        'driver' => env('TRANSLATION_SERVICE', 'deepl'),
        'google_api_key' => env('GOOGLE_TRANSLATE_API_KEY'),
        'deepl_api_key' => env('DEEPL_API_KEY'),
        
        // Microsoft Azure Translator (pour l'arabe libanais)
        'azure_translator_key' => env('AZURE_TRANSLATOR_KEY'),
        'azure_translator_region' => env('AZURE_TRANSLATOR_REGION', 'global'),
        'azure_translator_endpoint' => env('AZURE_TRANSLATOR_ENDPOINT', 'https://api.cognitive.microsofttranslator.com'),
        
        // ⚡ Configuration de performance
        'timeout' => 1.5,           // Timeout 1.5 secondes max
        'connect_timeout' => 0.5,   // Connexion 500ms max
        'retries' => 1,             // 1 seul retry
    ],

    'speech_to_text' => [
        'driver' => env('SPEECH_TO_TEXT_SERVICE', 'google'),
        'google_api_key' => env('GOOGLE_CLOUD_API_KEY'),
    ],

    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
        'redirect' => env('GOOGLE_REDIRECT_URI', env('APP_URL') . '/api/auth/google/callback'),
        // Désactiver la vérification SSL en développement
        'guzzle' => [
            'verify' => env('APP_ENV') === 'production',
        ],
    ],

];
