<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Session;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Cache;

class PresentationController extends Controller
{
    public function updateControls(Request $request, string $code): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'action' => 'required|in:pause,resume,previous,font_size',
            'font_size' => 'required_if:action,font_size|in:small,medium,large,xlarge',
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

        $cacheKey = "presentation_controls:{$code}";
        $controls = Cache::get($cacheKey, [
            'paused' => false,
            'current_sequence' => null,
            'font_size' => 'large',
        ]);

        switch ($request->action) {
            case 'pause':
                $controls['paused'] = true;
                break;
            case 'resume':
                $controls['paused'] = false;
                break;
            case 'previous':
                // Get previous translation sequence
                $lastTranslation = $session->translations()
                    ->orderBy('sequence', 'desc')
                    ->first();
                if ($lastTranslation) {
                    $previousTranslation = $session->translations()
                        ->where('sequence', '<', $lastTranslation->sequence)
                        ->orderBy('sequence', 'desc')
                        ->first();
                    if ($previousTranslation) {
                        $controls['current_sequence'] = $previousTranslation->sequence;
                    }
                }
                break;
            case 'font_size':
                $controls['font_size'] = $request->font_size;
                break;
        }

        // Store controls in cache (expires in 24 hours)
        Cache::put($cacheKey, $controls, now()->addHours(24));

        return response()->json([
            'success' => true,
            'data' => $controls
        ]);
    }

    public function getControls(string $code): JsonResponse
    {
        $session = Session::where('code', $code)->first();

        if (!$session) {
            return response()->json([
                'success' => false,
                'message' => 'Session not found'
            ], 404);
        }

        $cacheKey = "presentation_controls:{$code}";
        $controls = Cache::get($cacheKey, [
            'paused' => false,
            'current_sequence' => null,
            'font_size' => 'large',
        ]);

        return response()->json([
            'success' => true,
            'data' => $controls
        ]);
    }
}

