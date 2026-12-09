<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'razorpay' => [
        'key_id'     => env('RAZORPAY_KEY_ID', ''),
        'key_secret' => env('RAZORPAY_KEY_SECRET', ''),
    ],

    'nvidia' => [
        'key'          => env('NVIDIA_NIM_API_KEY', env('NVIDIA_API_KEY', '')),
        'base_url'     => env('NVIDIA_NIM_BASE_URL', 'https://integrate.api.nvidia.com/v1/chat/completions'),
        'model'        => env('NVIDIA_NIM_MODEL', 'meta/llama-3.2-11b-vision-instruct'),
        'vision_model' => env('NVIDIA_NIM_VISION_MODEL', 'meta/llama-3.2-11b-vision-instruct'),
    ],

    'groq' => [
        'key'   => env('GROQ_API_KEY', ''),
        'model' => env('GROQ_MODEL', 'openai/gpt-oss-120b'),
    ],

    'media' => [
        'driver' => env('MEDIA_STORAGE_DRIVER', 'auto'),
    ],

    'cloudinary' => [
        'url'        => env('CLOUDINARY_URL', ''),
        'cloud_name' => env('CLOUDINARY_CLOUD_NAME', ''),
        'api_key'    => env('CLOUDINARY_API_KEY', ''),
        'api_secret' => env('CLOUDINARY_API_SECRET', ''),
    ],

    'imagekit' => [
        'public_key'   => env('IMAGEKIT_PUBLIC_KEY', ''),
        'private_key'  => env('IMAGEKIT_PRIVATE_KEY', ''),
        'url_endpoint' => env('IMAGEKIT_URL_ENDPOINT', ''),
    ],

    'webpush' => [
        'subject'     => env('VAPID_SUBJECT', env('APP_URL', 'mailto:support@metrivita.in')),
        'public_key'  => env('VAPID_PUBLIC_KEY', ''),
        'private_key' => env('VAPID_PRIVATE_KEY', ''),
    ],

    'emailjs' => [
        'service_id'  => env('EMAILJS_SERVICE_ID', ''),
        'template_id' => env('EMAILJS_TEMPLATE_ID', ''),
        'public_key'  => env('EMAILJS_PUBLIC_KEY', ''),
        'private_key' => env('EMAILJS_PRIVATE_KEY', ''),
    ],

];
