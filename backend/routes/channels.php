<?php

use Illuminate\Support\Facades\Broadcast;

// Les channels publics (session.{code}) n'ont pas besoin d'être définis ici
// Ils sont accessibles directement via new Channel() dans les événements

// Channel privé pour les sessions (si nécessaire plus tard)
// Broadcast::channel('session.{code}', function ($user, $code) {
//     return true;
// });
