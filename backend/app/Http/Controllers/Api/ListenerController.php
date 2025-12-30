<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Session;
use App\Models\Listener;
use App\Events\ListenerJoined;
use App\Events\ListenerLeft;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Validator;

class ListenerController extends Controller
{
    public function join(Request $request, string $code): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'socket_id' => 'nullable|string|max:100',
            'target_language' => 'required|string|min:2|max:10',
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

        if ($session->isEnded()) {
            return response()->json([
                'success' => false,
                'message' => 'Session has ended'
            ], 400);
        }

        // Gérer le socket_id - vérifier s'il existe déjà globalement
        $socketId = $request->socket_id ?: uniqid('listener_', true);
        
        // Vérifier si ce socket_id existe déjà (globalement, pas seulement pour cette session)
        $existingListenerGlobal = Listener::where('socket_id', $socketId)->first();
        
        if ($existingListenerGlobal) {
            // Si le listener existe déjà et est connecté à cette session
            if ($existingListenerGlobal->session_id === $session->id && $existingListenerGlobal->disconnected_at === null) {
                // Mettre à jour la langue cible si elle a changé
                $existingListenerGlobal->target_language = $request->target_language;
                $existingListenerGlobal->save();
                
                return response()->json([
                    'success' => true,
                    'data' => [
                        'listener' => $existingListenerGlobal,
                        'session' => $session
                    ],
                    'message' => 'Already connected, language updated'
                ], 200);
            }
            
            // Si le listener existe mais est déconnecté, le réutiliser
            if ($existingListenerGlobal->disconnected_at !== null) {
                $existingListenerGlobal->session_id = $session->id;
                $existingListenerGlobal->target_language = $request->target_language;
                $existingListenerGlobal->connected_at = now();
                $existingListenerGlobal->disconnected_at = null;
                $existingListenerGlobal->save();
                
                $session->incrementListeners();
                
                return response()->json([
                    'success' => true,
                    'data' => [
                        'listener' => $existingListenerGlobal,
                        'session' => $session
                    ],
                    'message' => 'Listener reconnected'
                ], 200);
            }
            
            // Si le listener existe et est connecté à une autre session, générer un nouveau socket_id
            $socketId = uniqid('listener_', true) . '_' . time();
        }

        // Créer un nouveau listener
        $listener = Listener::create([
            'session_id' => $session->id,
            'socket_id' => $socketId,
            'target_language' => $request->target_language,
            'connected_at' => now(),
        ]);

        $session->incrementListeners();

        // Broadcast disabled temporarily
        // broadcast(new ListenerJoined($session, $listener))->toOthers();

        return response()->json([
            'success' => true,
            'data' => [
                'listener' => $listener,
                'session' => $session
            ]
        ], 201);
    }

    public function leave(Request $request, string $code): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'socket_id' => 'required|string',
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

        $listener = Listener::where('session_id', $session->id)
            ->where('socket_id', $request->socket_id)
            ->whereNull('disconnected_at')
            ->first();

        if (!$listener) {
            return response()->json([
                'success' => false,
                'message' => 'Listener not found'
            ], 404);
        }

        $listener->disconnected_at = now();
        $listener->save();

        $session->decrementListeners();

        // Broadcast disabled temporarily
        // broadcast(new ListenerLeft($session, $listener))->toOthers();

        return response()->json([
            'success' => true,
            'message' => 'Listener disconnected'
        ]);
    }

    public function updateLanguage(Request $request, string $code): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'socket_id' => 'nullable|string|max:100',
            'target_language' => 'required|string|min:2|max:10',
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

        $listener = Listener::where('session_id', $session->id)
            ->where('socket_id', $request->socket_id)
            ->whereNull('disconnected_at')
            ->first();

        if (!$listener) {
            return response()->json([
                'success' => false,
                'message' => 'Listener not found'
            ], 404);
        }

        $listener->target_language = $request->target_language;
        $listener->save();

        return response()->json([
            'success' => true,
            'data' => $listener
        ]);
    }
}
