<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\LoginLog;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Laravel\Socialite\Facades\Socialite;
use Illuminate\Support\Str;
use GuzzleHttp\Client;

class GoogleAuthController extends Controller
{
    /**
     * Redirect to Google OAuth
     */
    public function redirect(Request $request): \Symfony\Component\HttpFoundation\RedirectResponse
    {
        // Store the frontend URL in cache using a unique state token
        $state = Str::random(40);
        $redirectUrl = $request->get('redirect_url', env('FRONTEND_URL', 'http://localhost:3000'));
        
        // Store in cache for 10 minutes
        Cache::put("oauth_redirect_{$state}", $redirectUrl, now()->addMinutes(10));
        
        // Use stateless mode to avoid session requirements
        // Configure Guzzle to disable SSL verification in development
        $guzzleConfig = [];
        if (config('app.env') !== 'production') {
            $guzzleConfig['verify'] = false;
        }
        
        return Socialite::driver('google')
            ->stateless()
            ->setHttpClient(new Client($guzzleConfig))
            ->scopes(['email', 'profile'])
            ->with(['state' => $state])
            ->redirect();
    }

    /**
     * Handle Google OAuth callback
     */
    public function callback(Request $request)
    {
        try {
            // Use stateless mode to avoid session requirements
            // Configure Guzzle to disable SSL verification in development
            $guzzleConfig = [];
            if (config('app.env') !== 'production') {
                $guzzleConfig['verify'] = false;
            }
            
            $googleUser = Socialite::driver('google')
                ->stateless()
                ->setHttpClient(new Client($guzzleConfig))
                ->user();

            // Find or create user
            $user = User::where('email', $googleUser->email)->first();

            if (!$user) {
                // Create new user
                $user = User::create([
                    'name' => $googleUser->name,
                    'email' => $googleUser->email,
                    'google_id' => $googleUser->id,
                    'avatar' => $googleUser->avatar,
                    'email_verified_at' => now(), // Google emails are verified
                ]);
            } else {
                // Update existing user with Google info if needed
                if (!$user->google_id) {
                    $user->update([
                        'google_id' => $googleUser->id,
                        'avatar' => $googleUser->avatar ?? $user->avatar,
                    ]);
                }
            }

            // Create token for API
            $token = $user->createToken('auth-token')->plainTextToken;

            // Log the login
            LoginLog::create([
                'user_id' => $user->id,
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'login_method' => 'google',
                'logged_in_at' => now(),
            ]);

            // Get redirect URL from cache using state parameter
            $state = $request->get('state');
            $redirectUrl = $state ? Cache::get("oauth_redirect_{$state}", env('FRONTEND_URL', 'http://localhost:3000')) : env('FRONTEND_URL', 'http://localhost:3000');
            
            // Clean up cache
            if ($state) {
                Cache::forget("oauth_redirect_{$state}");
            }

            // Redirect to frontend with token
            // Ensure redirectUrl doesn't already contain /auth/callback
            $callbackUrl = $redirectUrl;
            if (!str_ends_with($redirectUrl, '/auth/callback')) {
                $callbackUrl = rtrim($redirectUrl, '/') . '/auth/callback';
            }
            
            return redirect($callbackUrl . '?token=' . urlencode($token) . '&user=' . urlencode(base64_encode(json_encode($user))));
        } catch (\Exception $e) {
            // Log the full error for debugging
            \Log::error('Google OAuth Error', [
                'message' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
                'file' => $e->getFile(),
                'line' => $e->getLine(),
            ]);
            
            return response()->json([
                'success' => false,
                'message' => 'Google authentication failed: ' . ($e->getMessage() ?: 'Unknown error'),
                'error_type' => get_class($e),
            ], 400);
        }
    }
}

