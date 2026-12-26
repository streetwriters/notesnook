<?php
/**
 * Plugin Name: Appojournal Portal
 * Description: Pubblica Appojournal e il suo codice sorgente nel percorso /software/appojournal/.
 * Version: 1.23.0
 * License: GPL-3.0-or-later
 */

if (!defined('ABSPATH')) {
    exit;
}

// Intercetta soltanto il percorso del progetto. Il resto di WordPress mantiene
// il normale instradamento, comprese le pagine e l'amministrazione.
add_action('template_redirect', function () {
    $target = rtrim((string) wp_parse_url(home_url('/software/appojournal/'), PHP_URL_PATH), '/');
    $path = rtrim((string) wp_parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH), '/');
    if ($path !== $target) {
        return;
    }

    $base = home_url('/software/appojournal/');
    $download = isset($_GET['download']) && is_string($_GET['download']) ? $_GET['download'] : '';
    if ($download === 'source') {
        $file = __DIR__ . '/source.zip';
        if (!is_readable($file)) {
            status_header(404);
            exit('Archivio non disponibile.');
        }
        // Lo streaming evita di caricare l'intero archivio nella memoria PHP.
        status_header(200);
        nocache_headers();
        header('Content-Type: application/zip');
        header('Content-Disposition: attachment; filename="appojournal-1.23-source.zip"');
        header('Content-Length: ' . filesize($file));
        header('X-Content-Type-Options: nosniff');
        readfile($file);
        exit;
    }

    status_header(200);
    nocache_headers();
    header('Content-Type: text/html; charset=UTF-8');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
    header('X-Frame-Options: DENY');

    if (isset($_GET['app']) && $_GET['app'] === '1') {
        $file = __DIR__ . '/dist/index.html';
        if (!is_readable($file)) {
            status_header(503);
            exit('Applicazione non disponibile.');
        }
        // La build locale non registra service worker e non usa il database HQ.
        // I file con hash sono serviti dalla cartella del plugin.
        header("Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self' data: blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
        $assets = esc_url(plugins_url('dist/', __FILE__));
        $html = file_get_contents($file);
        // Vite genera riferimenti relativi. La pagina pubblica e i file statici
        // hanno percorsi diversi, quindi si risolvono rispetto al plugin.
        echo str_replace('="./', '="' . $assets, $html);
        exit;
    }

    $app = add_query_arg('app', '1', $base);
    $source = add_query_arg('download', 'source', $base);
    ?>
<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Appojournal — Software</title>
<link rel="canonical" href="<?php echo esc_url($base); ?>">
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f6fa;color:#172c42;font:17px/1.6 system-ui,sans-serif}
main{max-width:880px;margin:auto;padding:clamp(20px,5vw,60px) 20px}
header{background:#102a43;color:#fff;border-radius:22px;padding:clamp(24px,5vw,48px)}
small{letter-spacing:.08em;text-transform:uppercase;font-weight:650}h1{font-size:clamp(2rem,6vw,3.8rem);line-height:1.08;margin:.35em 0}
h2{line-height:1.25}p{margin:.65em 0}section{margin-top:22px;background:#fff;border:1px solid #dce5ee;border-radius:16px;padding:22px}
nav{display:flex;flex-wrap:wrap;gap:12px;margin:22px 0 0}a{color:#145c85}
nav a,.button{display:inline-block;padding:11px 16px;border-radius:9px;font-weight:650;text-decoration:none;background:#fff;color:#102a43}
nav a:nth-child(2){background:#b9e8d8}nav a:hover,.button:hover{text-decoration:underline}
footer{padding:18px 0;color:#43566a;font-size:.95rem}li{margin:.35em 0}
</style>
</head>
<body><main>
<header>
<small>Software · Versione 1.23 Gioia</small>
<h1>Appojournal</h1>
<p>Un diario ad albero con quaderni cifrati, esportazione e schema APPO.</p>
<nav aria-label="Accessi ad Appojournal">
<a href="<?php echo esc_url($app); ?>">Apri il diario locale</a>
<a href="https://hq.digireale.com/hq?app=1&amp;release=1.23">Apri il diario online HQ</a>
</nav>
</header>
<section>
<h2>Codice e manutenzione</h2>
<p>Scarica il sorgente commentato, la guida di sviluppo, le istruzioni di compilazione e la licenza.</p>
<a class="button" style="background:#e5f1f8" href="<?php echo esc_url($source); ?>">Scarica il codice sorgente ZIP</a>
</section>
<section>
<h2>Come usare i due accessi</h2>
<ul>
<li>Il diario locale conserva i dati cifrati nel browser di questo sito. Esporta regolarmente un backup.</li>
<li>Il diario online su HQ usa gli account autorizzati, la sincronizzazione e la condivisione.</li>
<li>I dati locali di questo sito e quelli di HQ sono separati. Per trasferirli usa esportazione e importazione del quaderno.</li>
</ul>
</section>
<footer>Derivato da <a href="https://github.com/streetwriters/notesnook">Notesnook</a>. Distribuito con licenza GNU GPL v3 o successiva.</footer>
</main></body></html>
    <?php
    exit;
}, 0);
