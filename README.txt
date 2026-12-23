SITE UGC MILLENNA LETÍCIA
=========================

SOBRE O PROJETO
---------------
Código-fonte do site oficial da criadora de conteúdo Millenna Letícia: um portfólio dinâmico e
premium focado em maquiagem, skincare e cuidados capilares. Site estático (HTML/CSS/JS puros),
sem requisição a terceiros.

COMO EXECUTAR LOCALMENTE
------------------------
1. Tenha o Node.js 18+ instalado.
2. Na pasta do projeto:   npm run dev
3. Abra o endereço mostrado no terminal (geralmente http://localhost:3000).

COMANDOS
--------
  npm run dev      Servidor local que se comporta como a produção: aplica os cabeçalhos do _headers
                   (CSP etc.), serve só arquivos públicos e bloqueia path traversal. Sem dependências.
  npm run preview  Igual ao dev, mas servindo o dist/ (exatamente o que será publicado).
  npm run check    Verificação estática: links/recursos quebrados, ids duplicados, ARIA, CSP,
                   JSON-LD, sintaxe de JS/CSS, contraste WCAG e PORTÃO DE SEGURANÇA (OWASP):
                   cabeçalhos, CSP, sinks de injeção, integridade do GSAP, GPS/EXIF em fotos e
                   vídeos, security.txt. Veja SEGURANCA.txt.
  npm run build    Roda o check (aborta se houver erro) e gera a pasta dist/ com SOMENTE os arquivos públicos.
                   npm run build -- --domain=https://www.seudominio.com.br
                   (troca o domínio placeholder em canonical, OG, JSON-LD, sitemap, robots e security.txt)
                   npm run build -- --target=apache     (gera .htaccess com os cabeçalhos de segurança)
                   npm run build -- --target=vercel     (gera vercel.json com os cabeçalhos de segurança)
                   (Netlify / Cloudflare Pages: o _headers já vale, não precisa de --target)

ESTRUTURA
---------
  index.html, privacidade.html, 404.html   Páginas.
  styles.css / script.js / sw.js            Estilos, lógica (GSAP) e Service Worker.
  assets/fonts, assets/vendor/gsap          Fontes e GSAP autohospedados (nada vem de CDN).
  assets/images, assets/posters, assets/videos   Mídia otimizada.
  _headers                                  Cabeçalhos de segurança/cache (fonte única; vira .htaccess/vercel.json no build).
  .well-known/security.txt                  Canal para reportar vulnerabilidades (RFC 9116) — renovar o "Expires".
  scripts/                                  lib.mjs, serve.mjs, build.mjs e check.mjs.
  AGENTS.txt                                Contexto técnico completo para desenvolvedores e IAs.
  SEGURANCA.txt                             Matriz OWASP Top 10:2025, controles e ações que dependem de você.
  _originais/                               Vídeos/imagens originais (backup local; NÃO publicar).

PUBLICAÇÃO (CHECKLIST)
----------------------
1. npm run check                                       (deve terminar sem erros)
2. npm run build -- --domain=https://SEU-DOMINIO       (gera dist/)
3. Publique a pasta dist/  — NUNCA a raiz do projeto (ela contém arquivos internos).
4. Confirme o e-mail de contato (contato@millennaleticia.com) — ele não é trocado pelo --domain.
5. Fotos: substitua assets/images/fotos/foto1.jpg ... foto12.jpg pelas fotos reais (proporção 3:4,
   ~1200x1600, JPG até ~250 KB), mantendo os nomes. Nenhum código precisa mudar.
   ATENÇÃO (privacidade): fotos de celular trazem GPS/EXIF. Remova antes de usar — o `npm run check`
   BLOQUEIA o build se achar GPS:   exiftool -all= -overwrite_original foto.jpg
   (sem exiftool: ffmpeg -i foto.jpg -map_metadata -1 -q:v 2 saida.jpg). O mesmo vale para vídeos
   novos: ffmpeg -i in.mp4 -c copy -map_metadata -1 out.mp4
6. Cabeçalhos de segurança: Netlify/Cloudflare Pages leem o _headers. Apache: use
   --target=apache (gera .htaccess). Vercel: --target=vercel (gera vercel.json). Nginx: replique
   cada linha do _headers com add_header ... always;  Sem esses cabeçalhos a hospedagem fica sem
   HSTS/X-Frame-Options (a CSP continua valendo pela <meta>, mas frame-ancestors só via cabeçalho).
7. Depois de publicar: registre o site no Google Search Console e envie o sitemap.xml.
8. HSTS: o _headers usa "Strict-Transport-Security: max-age=31536000". Só adicione
   "includeSubDomains; preload" depois de confirmar que TODOS os subdomínios têm HTTPS.

ATUALIZAÇÕES / CACHE
--------------------
O Service Worker usa rede-primeiro para HTML/CSS/JS: quem tiver internet sempre recebe a versão
nova. Só é preciso incrementar VERSION em sw.js se a lista de arquivos pré-cacheados (CORE_ASSETS)
mudar. Imagens trocadas com o mesmo nome aparecem em até 1 hora (cache) e na visita seguinte;
 para testar na hora, use Ctrl+Shift+R.

PRIVACIDADE / LGPD
------------------
O site não usa cookies, analytics nem pixels, e não envia dados do visitante a terceiros
(fontes e GSAP são locais). A política está em privacidade.html (revisão jurídica recomendada).
Ao adotar Google Analytics, Meta/TikTok Pixel ou similares: implemente consentimento ANTES,
libere os domínios na CSP (_headers e <meta>) e atualize a política.

COMO REOTIMIZAR UM VÍDEO NOVO
-----------------------------
Padrão do projeto: H.264, sem áudio, 480x600 (4:5), ≤ ~3 MB, faststart, + poster WebP:
  ffmpeg -i original.mp4 -an -vf "scale=480:-2,crop=480:600,fps=30,format=yuv420p" \
    -c:v libx264 -profile:v high -preset slow -crf 31 -maxrate 700k -bufsize 1400k \
    -movflags +faststart assets/videos/videoN.mp4
  ffmpeg -ss 1.2 -i original.mp4 -frames:v 1 -vf "scale=480:-2,crop=480:600" poster.png
  cwebp -q 76 poster.png -o assets/posters/videoN.webp

OTIMIZAÇÕES APLICADAS
---------------------
- Vídeos: 25 MB -> ~10 MB (H.264, sem áudio, recortados em 4:5) + posters; carregam sob demanda
  e não são baixados com "economia de dados" ou "reduzir movimento".
- Fontes e GSAP autohospedados (sem DNS/TLS extra, sem CDN, CSP estrita).
- Preloader de ~1s, uma vez por sessão (antes ~3,5s a cada visita).
- Acessibilidade: WCAG AA de contraste, skip link, landmarks, menu com Esc/foco preso,
  prefers-reduced-motion, rótulos em vídeos e links externos.
- SEO: JSON-LD (WebSite + ProfilePage + Person), OG/Twitter completos, sitemap com lastmod, 404.
- PWA: manifest com ícones "any" e "maskable", apple-touch-icon sem transparência.
