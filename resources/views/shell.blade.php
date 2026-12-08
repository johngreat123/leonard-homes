<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{ $meta['title'] }}</title>
<meta name="description" content="{{ $meta['description'] }}">
@if($meta['noindex'])<meta name="robots" content="noindex, nofollow">
@else<link rel="canonical" href="{{ $meta['url'] }}">
<meta name="robots" content="index, follow, max-image-preview:large">
@endif
<meta property="og:site_name" content="Leonards Homes">
<meta property="og:locale" content="en_GH">
<meta property="og:type" content="{{ $meta['type'] }}">
<meta property="og:title" content="{{ $meta['title'] }}">
<meta property="og:description" content="{{ $meta['description'] }}">
<meta property="og:url" content="{{ $meta['url'] }}">
@if($meta['image'])<meta property="og:image" content="{{ $meta['image'] }}">
<meta name="twitter:image" content="{{ $meta['image'] }}">
@endif
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{{ $meta['title'] }}">
<meta name="twitter:description" content="{{ $meta['description'] }}">
<meta name="theme-color" content="#1592e6">
<meta name="lh-base" content="{{ $base }}">
<meta name="csrf-token" content="{{ csrf_token() }}">
@if(\App\Support\Captcha::enabled())<meta name="lh-captcha" content="{{ \App\Support\Captcha::siteKey() }}">
@endif
@if($favicon)<link rel="icon" href="{{ $favicon }}">
@endif
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="{{ $fonts }}">
@if($meta['preload'])<link rel="preload" as="image" href="{{ $meta['preload'] }}" fetchpriority="high">
@endif
<link rel="stylesheet" href="{{ $appearanceCss }}" id="lh-appearance">
@foreach($jsonld as $j)<script type="application/ld+json">{!! $j !!}</script>
@endforeach
@if($meta['fallback'] !== '')<style>.seo-fallback{max-width:1100px;margin:0 auto;padding:24px 16px;font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:#0c2d48}.seo-fallback nav ul{display:flex;flex-wrap:wrap;gap:6px 18px;list-style:none;padding:0;margin:0 0 20px}.seo-fallback a{color:#0f5c96}.seo-fallback img{max-width:100%;height:auto;border-radius:12px}.seo-fallback h1{font-size:1.8rem;line-height:1.25}</style>
@endif
@if(is_file(public_path('build/manifest.json')) || is_file(public_path('hot')))
<meta name="lh-build" content="{{ \App\Http\Controllers\PublicController::buildId() }}">
@vite(['resources/js/' . $entry . '/main.jsx'])
@endif
</head>
<body>
<div id="root">@if(!is_file(public_path('build/manifest.json')) && !is_file(public_path('hot')))<p style="font-family:sans-serif;padding:40px;text-align:center">The website files have not been built yet. In the project folder run <code>npm run build</code>, then refresh.</p>@else{!! $meta['fallback'] !!}@endif</div>
<noscript>Please turn on JavaScript to use the full Leonards Homes website, or call +233 30 254 4708.</noscript>
</body>
</html>
