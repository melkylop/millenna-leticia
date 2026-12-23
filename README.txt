SITE DA MILLENNA LETÍCIA
========================

Portfólio da criadora de conteúdo Millenna Letícia: beleza, maquiagem, skincare e cuidados capilares.
Site estático (HTML, CSS e JavaScript puros) com um palco 3D, rolagem suave e vídeos em carrossel,
sem nenhuma requisição a terceiros.

No ar: https://melkylop.github.io/millenna-leticia/

Site exclusivo, criado por Iwakatech. Todos os direitos reservados: fotos, vídeos, textos e código não
podem ser reutilizados sem autorização.

COMO EXECUTAR LOCALMENTE
------------------------
1. Tenha o Node.js 18+ instalado.
2. Na pasta do projeto:   npm run dev
3. Abra o endereço mostrado no terminal (geralmente http://127.0.0.1:3000).

COMO PUBLICAR UMA MUDANÇA
-------------------------
1. Crie uma branch, faça a mudança e rode   npm run check   (precisa terminar sem erros).
2. Envie a branch e abra um pull request. O GitHub roda a mesma verificação.
3. Ao juntar na main, o site vai ao ar sozinho em 1 ou 2 minutos (.github/workflows/publicar.yml).
   O navegador de quem já visitou pode levar até 10 minutos para mostrar a versão nova.

COMANDOS
--------
  npm run dev      Servidor local que se comporta como a produção: aplica os cabeçalhos do _headers
                   (CSP etc.), serve só arquivos públicos e bloqueia path traversal. Sem dependências.
  npm run preview  Igual ao dev, mas servindo o dist/ (exatamente o que será publicado).
                   Em subpasta: npm run preview -- --base=/millenna-leticia
  npm run check    Verificação estática: links/recursos quebrados, ids duplicados, ARIA, CSP, JSON-LD,
                   sintaxe de JS/CSS, contraste WCAG e PORTÃO DE SEGURANÇA (OWASP): cabeçalhos, CSP,
                   sinks de injeção, integridade das bibliotecas, GPS/EXIF em fotos e vídeos,
                   security.txt. Veja SEGURANCA.txt.
  npm run build    Roda o check (aborta se houver erro) e gera a pasta dist/ com SOMENTE os arquivos
                   públicos. O --domain troca o endereço em canonical, OG, JSON-LD, sitemap e robots:
                   npm run build -- --target=github --domain=https://melkylop.github.io/millenna-leticia
                   npm run build -- --domain=https://www.seudominio.com.br   (Netlify / Cloudflare Pages)
                   npm run build -- --target=apache ...   (gera .htaccess com os cabeçalhos)
                   npm run build -- --target=vercel ...   (gera vercel.json com os cabeçalhos)

ESTRUTURA
---------
  index.html, privacidade.html, 404.html   Páginas.
  styles.css                                Estilos das três páginas.
  boot.js / script.js / sw.js               Escolha da versão, lógica e 3D, service worker.
  assets/fonts                              Fontes (Mona Sans larga e Plus Jakarta Sans).
  assets/vendor                             GSAP, Lenis e three.js, com hash em INTEGRITY.json.
  assets/images/abertura                    Retrato da abertura, mapas de relevo, sombras e folhas.
  assets/images/fotos                       Galeria: fotoN.webp (miniatura) e fotoN-g.webp (grande).
  assets/images/marcas                      Logos das marcas.
  assets/posters, assets/videos             Capas e vídeos do carrossel.
  _headers                                  Cabeçalhos de segurança/cache (Netlify e Cloudflare; vira
                                            .htaccess/vercel.json no build; o GitHub Pages não lê).
  .well-known/security.txt                  Canal para reportar vulnerabilidades: renovar o "Expires".
  .github/workflows/publicar.yml            Verificação e publicação automática.
  scripts/                                  lib.mjs, serve.mjs, build.mjs e check.mjs.
  AGENTS.txt                                Contexto técnico completo, decisões de visual e pendências.
  SEGURANCA.txt                             Matriz OWASP Top 10:2025, limites e ações que dependem de você.
  _originais/                               Vídeos/imagens originais e versões antigas (só no computador).

DOMÍNIO PRÓPRIO
---------------
Nos arquivos, https://millennaleticia.com é só um marcador que o build troca pelo endereço real; esse
domínio ainda não está registrado. Quando houver um domínio:
1. Aponte o domínio em Settings > Pages do repositório e no DNS.
2. Troque o endereço do --domain em .github/workflows/publicar.yml.
3. Registre o site no Google Search Console e envie o sitemap.xml.

FOTOS E VÍDEOS NOVOS
--------------------
Fotos de celular trazem GPS/EXIF. Remova antes de usar (o check BLOQUEIA o build se achar GPS):
  exiftool -all= -overwrite_original foto.jpg
  (sem exiftool: ffmpeg -i foto.jpg -map_metadata -1 -q:v 2 saida.jpg)

Galeria: miniatura em 640x800 e versão grande em 9:16, as duas em WebP.

Vídeos: H.264, sem áudio, 480x600 (4:5), até uns 3 MB, com capa em WebP:
  ffmpeg -i original.mp4 -an -map_metadata -1 -vf "scale=480:-2,crop=480:600,fps=30,format=yuv420p" \
    -c:v libx264 -profile:v high -preset slow -crf 31 -maxrate 700k -bufsize 1400k \
    -movflags +faststart assets/videos/videoN.mp4
  ffmpeg -ss 1.2 -i original.mp4 -frames:v 1 -vf "scale=480:-2,crop=480:600" poster.png
  cwebp -q 76 poster.png -o assets/posters/videoN.webp

A foto da abertura tem um mapa de relevo próprio (hero-mapa.webp). Trocar a foto exige refazer o mapa.

ATUALIZAÇÕES / CACHE
--------------------
O service worker usa rede-primeiro para HTML/CSS/JS: quem tiver internet recebe a versão nova. Só é
preciso incrementar VERSION em sw.js se a lista de arquivos pré-guardados (CORE_ASSETS) mudar. Para
testar uma imagem trocada na hora, use Ctrl+Shift+R.

PRIVACIDADE / LGPD
------------------
O site não usa cookies, analytics nem pixels, e não busca nada em outros serviços. A política está em
privacidade.html (revisão jurídica recomendada). Ao adotar Google Analytics, Meta/TikTok Pixel ou
similares: implemente consentimento ANTES, libere os domínios na CSP (_headers e <meta>) e atualize a
política.
