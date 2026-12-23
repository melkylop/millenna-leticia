// Verificação estática do site (sem dependências). Rode antes de publicar: npm run check
// Falha (exit 1) em erros reais; avisos (⚠) não bloqueiam.
//
// Cobre: links/recursos quebrados, IDs duplicados, ARIA apontando para o nada, imagens sem alt,
// links externos sem rel, JSON-LD/manifest inválidos, Service Worker apontando para arquivo
// inexistente, CSP da <meta> divergente do _headers, sintaxe de JS, balanceamento de CSS,
// e contraste WCAG dos pares de cores principais.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { headersFor, parseHeaders } from "./lib.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];
const warns = [];
const err = (m) => errors.push(m);
const warn = (m) => warns.push(m);
const read = (p) => readFileSync(join(ROOT, p), "utf8");

const PAGES = ["index.html", "privacidade.html", "404.html"];
const SCRIPTS = ["boot.js", "script.js", "sw.js"];

// ---------- HTML ----------
for (const page of PAGES) {
    const html = read(page);
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    if (dupes.length) err(`${page}: ids duplicados: ${[...new Set(dupes)].join(", ")}`);

    for (const m of html.matchAll(/aria-(?:labelledby|controls)="([^"]+)"/g)) {
        for (const id of m[1].split(/\s+/)) if (!ids.includes(id)) err(`${page}: aria aponta para #${id}, que não existe`);
    }
    for (const m of html.matchAll(/href="#([^"]+)"/g)) {
        if (!ids.includes(m[1])) err(`${page}: âncora #${m[1]} sem destino`);
    }

    // recursos locais
    const refs = [...html.matchAll(/\b(?:href|src|poster|data-src|srcset)="([^"]+)"/g)].map((m) => m[1]);
    for (const ref of refs) {
        if (/^(#|mailto:|tel:|data:|https?:|\/\/)/.test(ref)) continue;
        const clean = ref.split(/[?#]/)[0].split(/\s+/)[0];
        if (!clean || clean === "./") continue;
        const target = clean.startsWith("/") ? join(ROOT, clean) : join(ROOT, dirname(page), clean);
        if (!existsSync(target)) err(`${page}: recurso inexistente "${ref}"`);
    }

    for (const tag of html.match(/<img\b[^>]*>/g) || []) {
        if (!/\salt="/.test(tag)) err(`${page}: <img> sem alt → ${tag.slice(0, 80)}`);
    }
    for (const tag of html.match(/<video\b[^>]*>/g) || []) {
        if (!/aria-label=/.test(tag)) warn(`${page}: <video> sem aria-label`);
    }
    for (const tag of html.match(/<a\b[^>]*target="_blank"[^>]*>/g) || []) {
        if (!/rel="[^"]*noopener/.test(tag)) err(`${page}: target=_blank sem rel="noopener" → ${tag.slice(0, 80)}`);
    }
    if (/\sstyle="/.test(html)) warn(`${page}: atributo style="" inline (exigiria 'unsafe-inline' na CSP)`);
    if (/<script(?![^>]*\bsrc=)(?![^>]*ld\+json)[^>]*>/.test(html)) err(`${page}: <script> inline (bloqueado pela CSP)`);
    if (/fonts\.googleapis|cdnjs\.cloudflare|googletagmanager|facebook\.net/.test(html)) err(`${page}: referência a terceiro (LGPD/CSP)`);

    const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    if (ld) {
        try { JSON.parse(ld[1]); } catch (e) { err(`${page}: JSON-LD inválido (${e.message})`); }
    }
    if (!/<title>[^<]{10,}<\/title>/.test(html)) err(`${page}: <title> ausente/curto`);
    if (!/<meta name="description"/.test(html) && page !== "404.html") err(`${page}: meta description ausente`);
    const h1 = (html.match(/<h1\b/g) || []).length;
    if (h1 !== 1) err(`${page}: esperado 1 <h1>, encontrado ${h1}`);
}

// ---------- CSP: <meta> x _headers ----------
const normCsp = (s) => s.split(";").map((d) => d.trim()).filter((d) => d && !d.startsWith("frame-ancestors")).sort().join("; ");
const headerCsp = (read("_headers").match(/Content-Security-Policy:\s*(.+)/) || [])[1];
for (const page of PAGES) {
    const metaCsp = (read(page).match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/) || [])[1];
    if (!metaCsp) err(`${page}: sem CSP`);
    else if (headerCsp && normCsp(metaCsp) !== normCsp(headerCsp)) err(`${page}: CSP da <meta> diverge do _headers`);
}

// ---------- manifest / sitemap / SW ----------
try {
    const manifest = JSON.parse(read("site.webmanifest"));
    for (const icon of manifest.icons || []) if (!existsSync(join(ROOT, icon.src))) err(`manifest: ícone inexistente ${icon.src}`);
} catch (e) { err(`site.webmanifest inválido (${e.message})`); }

const sw = read("sw.js");
const core = (sw.match(/CORE_ASSETS\s*=\s*\[([\s\S]*?)\]/) || [])[1] || "";
for (const m of core.matchAll(/'([^']+)'/g)) {
    const p = m[1] === "./" ? "index.html" : m[1];
    if (!existsSync(join(ROOT, p))) err(`sw.js: pré-cache aponta para arquivo inexistente ${m[1]}`);
}

const sitemap = read("sitemap.xml");
for (const m of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const path = new URL(m[1]).pathname.replace(/^\//, "") || "index.html";
    if (!existsSync(join(ROOT, path))) err(`sitemap: ${m[1]} não existe no projeto`);
}

// ---------- JS (sintaxe) ----------
for (const f of SCRIPTS) {
    try { new vm.Script(read(f), { filename: f }); } catch (e) { err(`${f}: erro de sintaxe — ${e.message}`); }
}

// ---------- Mídia que o script.js busca (um nome errado aqui só apareceria com o site no ar) ----------
{
    const js = read("script.js");
    for (const m of js.matchAll(/'((?:images|posters|videos)\/[^'`$]+)'/g)) {
        if (!existsSync(join(ROOT, "assets", m[1]))) err(`script.js: arquivo inexistente assets/${m[1]}`);
    }
    const three = (js.match(/THREE_URL = '([^']+)'/) || [])[1];
    if (!three || !three.startsWith("./assets/vendor/") || !existsSync(join(ROOT, three))) err(`script.js: three.js fora de assets/vendor/ ou inexistente (${three})`);
    const reel = (js.match(/\bpost: '/g) || []).length;
    for (let i = 1; i <= reel; i++) {
        for (const f of [`assets/videos/video${i}.mp4`, `assets/posters/video${i}.webp`]) if (!existsSync(join(ROOT, f))) err(`script.js: vídeo ${i} do carrossel sem ${f}`);
    }
    // o carrossel (script.js) e a versão parada (index.html) precisam levar aos mesmos posts
    const html = read("index.html");
    for (const m of js.matchAll(/\bpost: '([^']+)'/g)) if (!html.includes(`https://www.${m[1]}`)) err(`index.html: falta em .reel-fallback o link ${m[1]}`);
    for (const m of html.matchAll(/data-foto="([^"]+)"/g)) {
        if (!existsSync(join(ROOT, `assets/images/fotos/${m[1]}-g.webp`))) err(`index.html: foto "${m[1]}" sem a versão grande (-g.webp)`);
    }
}

// ---------- CSS ----------
const css = read("styles.css");
{
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
    let depth = 0;
    for (const c of stripped) { if (c === "{") depth++; if (c === "}") depth--; if (depth < 0) break; }
    if (depth !== 0) err("styles.css: chaves desbalanceadas");
    for (const m of stripped.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
        if (/^(data:|https?:)/.test(m[1])) continue;
        if (!existsSync(join(ROOT, m[1]))) err(`styles.css: url() inexistente ${m[1]}`);
    }
}

// ---------- Contraste WCAG (pares de texto principais) ----------
const tokens = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const t = (n) => tokens[n];
const PAIRS = [
    // [descrição, texto, fundo, mínimo]
    ["seções claras: títulos e destaques", t("tinta"), t("lilas"), 4.5],
    ["seções claras: parágrafos", t("cinza"), t("lilas"), 4.5],
    ["seções claras: assinatura e citação", t("cobre-escuro"), t("lilas"), 4.5],
    ["política de privacidade: links", t("roxo"), t("lilas"), 4.5],
    ["fundo escuro: nome e títulos", t("creme"), t("ameixa"), 4.5],
    ["menu: links", "#eadff2", t("ameixa"), 4.5],
    ["menu: seção atual", t("ouro"), t("ameixa"), 4.5],
    ["botão cheio", t("ameixa-2"), t("creme"), 4.5],
    ["vídeos: palavra em destaque (texto grande)", t("cobre"), t("ameixa-2"), 3],
    ["vídeos: abas", "#a996ba", t("ameixa-2"), 4.5],
    ["vídeos: link para o post", t("ouro"), t("ameixa-2"), 4.5],
    ["vídeos: botão Assistir", t("tinta"), "#ffffff", 4.5],
    ["galeria: nome da foto", t("creme"), t("ameixa"), 4.5],
    ["números: valores", t("ouro"), t("roxo-fundo"), 4.5],
    ["números: legendas", "#eadff2", t("roxo-fundo"), 4.5],
    ["números: texto de apoio e redes", "#e1d0f2", t("roxo-fundo"), 4.5],
    ["contato: texto", "#e6dcee", t("ameixa"), 4.5],
    ["rodapé: textos", "#c9bbd6", "#12081b", 4.5],
    ["rodapé: caixa do estúdio, texto", "#dccdea", t("ameixa-2"), 4.5],
    ["rodapé: caixa do estúdio, nome", t("ouro"), t("ameixa-2"), 4.5]
];
for (const [name, fg, bg, min] of PAIRS) {
    if (!fg || !bg) { warn(`contraste: token ausente para "${name}"`); continue; }
    const r = ratio(fg, bg);
    if (r < min) err(`contraste ${r.toFixed(2)}:1 < ${min}:1 — ${name}`);
}

// ---------- Peso dos ativos / placeholders ----------
const walk = (dir) => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
});
for (const f of walk(join(ROOT, "assets"))) {
    const mb = statSync(f).size / 1048576;
    if (/\.mp4$/.test(f) && mb > 4) warn(`vídeo pesado (${mb.toFixed(1)} MB): ${f.split(sep).slice(-2).join("/")}`);
    else if (!/\.mp4$/.test(f) && mb > 0.5) warn(`imagem/arquivo pesado (${mb.toFixed(2)} MB): ${f.split(sep).slice(-2).join("/")}`);
}
const placeholderPhotos = walk(join(ROOT, "assets/images/fotos")).filter((f) => statSync(f).size < 8192).length;
if (placeholderPhotos) warn(`${placeholderPhotos} foto(s) em assets/images/fotos/ ainda parecem placeholders (< 8 KB)`);

const placeholderDomain = PAGES.concat(["sitemap.xml", "robots.txt"]).filter((p) => read(p).includes("https://millennaleticia.com"));
if (placeholderDomain.length) warn(`domínio placeholder ainda presente (${placeholderDomain.join(", ")}) — use: npm run build -- --domain=https://SEU-DOMINIO`);

// ============================================================
// SEGURANÇA (OWASP Top 10:2025) — guarda contra regressões
// ============================================================

// A02 Security Misconfiguration: cabeçalhos obrigatórios presentes no _headers
const secRules = parseHeaders(read("_headers"));
const globalHeaders = headersFor(secRules, "/index.html");
const REQUIRED_HEADERS = [
    "X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy",
    "Strict-Transport-Security", "Content-Security-Policy",
    "Cross-Origin-Opener-Policy", "Cross-Origin-Resource-Policy"
];
for (const h of REQUIRED_HEADERS) {
    if (!globalHeaders.has(h)) err(`[A02] _headers: cabeçalho de segurança ausente: ${h}`);
}
if (!/nosniff/i.test(globalHeaders.get("X-Content-Type-Options") || "")) err("[A02] X-Content-Type-Options deve ser nosniff");
if (!/max-age=(\d{7,})/.test(globalHeaders.get("Strict-Transport-Security") || "")) err("[A02/A04] HSTS com max-age curto ou ausente");

// A02/A05: CSP sem relaxamentos e com as diretivas essenciais
{
    const csp = globalHeaders.get("Content-Security-Policy") || "";
    const directives = Object.fromEntries(csp.split(";").map((d) => d.trim()).filter(Boolean).map((d) => {
        const [name, ...values] = d.split(/\s+/);
        return [name, values];
    }));
    for (const [name, values] of Object.entries(directives)) {
        for (const v of values) {
            if (v === "'unsafe-inline'" || v === "'unsafe-eval'" || v === "'unsafe-hashes'") err(`[A05] CSP ${name}: ${v} é proibido`);
            if (v === "*" || /^https?:/.test(v) || v === "data:" && name === "script-src") err(`[A05] CSP ${name}: origem permissiva "${v}" (o site não usa terceiros)`);
        }
    }
    for (const d of ["default-src", "script-src", "style-src", "object-src", "base-uri", "frame-ancestors", "form-action"]) {
        if (!directives[d]) err(`[A02] CSP sem a diretiva ${d}`);
    }
    if (directives["object-src"] && directives["object-src"][0] !== "'none'") err("[A05] CSP object-src deve ser 'none'");
    if (!directives["require-trusted-types-for"]) err("[A05] CSP sem require-trusted-types-for 'script' (defesa contra DOM XSS)");
    if (directives["trusted-types"] && directives["trusted-types"].some((p) => !["sw-url", "'none'"].includes(p))) {
        err("[A05] CSP trusted-types permite política não prevista (apenas sw-url)");
    }
    if (!directives["upgrade-insecure-requests"]) err("[A04] CSP sem upgrade-insecure-requests");
}

// A05 Injection: nenhum "sink" perigoso no JavaScript próprio
{
    const SINKS = [
        [/\.(innerHTML|outerHTML)\s*[+]?=/, "atribuição a innerHTML/outerHTML"],
        [/insertAdjacentHTML|createContextualFragment|document\.write(ln)?\s*\(/, "inserção de HTML por string"],
        [/\beval\s*\(|new\s+Function\s*\(/, "eval / new Function"],
        [/set(Timeout|Interval)\s*\(\s*['"`]/, "setTimeout/setInterval com string"],
        [/\.setAttribute\(\s*['"](on\w+|style|srcdoc)['"]/i, "setAttribute de atributo executável (on*, style, srcdoc)"],
        [/document\.cookie|localStorage|indexedDB/, "armazenamento persistente (exige consentimento/LGPD)"],
        // endereço só pode nascer de um texto fixo ('...' ou `assets/${x}`), nunca de uma variável no começo
        [/\.(href|src|action)\s*=(?!=)(?!\s*(?:['"]|`(?!\$\{)))/, "atribuição dinâmica de URL"],
        [/jsdelivr|unpkg|cdnjs|googleapis|gstatic|googletagmanager|facebook\.net/i, "referência a terceiro (LGPD/CSP)"],
        [/location\.(href|assign|replace)\s*=|window\.open\s*\(/, "navegação controlada por script"]
    ];
    for (const file of SCRIPTS) {
        read(file).split("\n").forEach((line, i) => {
            const code = line.replace(/\/\/.*$/, "");
            for (const [re, label] of SINKS) if (re.test(code)) err(`[A05] ${file}:${i + 1} ${label}`);
        });
    }
}

// A05/A04: esquemas de URL perigosos ou inseguros nas páginas
for (const page of PAGES) {
    const html = read(page);
    if (/(?:href|src|action|formaction|srcdoc)=["']\s*(javascript|vbscript):/i.test(html)) err(`[A05] ${page}: URL javascript:/vbscript:`);
    if (/\son[a-z]+=["']/i.test(html)) err(`[A05] ${page}: manipulador de evento inline (on*=)`);
    const insecure = [...html.matchAll(/(?:href|src|action|poster|data-src)=["'](http:\/\/[^"']+)/gi)].map((m) => m[1]);
    if (insecure.length) err(`[A04] ${page}: recurso via http:// (conteúdo misto): ${insecure.join(", ")}`);
    if (/<form\b/i.test(html)) warn(`[A04/A06] ${page}: <form> adicionado — exige CSP form-action, HTTPS, validação no servidor e atualização da política de privacidade`);
}

// A03/A08 Supply chain & integridade: dependências de terceiros copiadas e conferidas por hash
{
    try {
        const listed = Object.assign({}, ...JSON.parse(read("assets/vendor/INTEGRITY.json")).bibliotecas.map((b) => b.arquivos));
        for (const [path, integrity] of Object.entries(listed)) {
            const actual = "sha384-" + createHash("sha384").update(readFileSync(join(ROOT, path))).digest("base64");
            if (actual !== integrity) err(`[A03/A08] ${path} foi ALTERADO (hash difere do INTEGRITY.json)`);
        }
        for (const f of walk(join(ROOT, "assets/vendor"))) {
            const path = f.slice(ROOT.length + 1).split(sep).join("/");
            if (/\.m?js$/.test(path) && !listed[path]) err(`[A03] ${path} não está no INTEGRITY.json`);
        }
    } catch (e) { err(`[A03] INTEGRITY.json ausente/ilegível (${e.message})`); }

    const pkg = JSON.parse(read("package.json"));
    if (pkg.dependencies && Object.keys(pkg.dependencies).length) warn("[A03] package.json tem dependencies: rode npm audit e fixe versões");
    if (/\bnpx\b/.test(JSON.stringify(pkg.scripts || {}))) err("[A03] script npm usa npx (baixa código não fixado a cada execução)");
    if (!pkg.private) err("[A03] package.json deve ter \"private\": true (evita publicação acidental no npm)");
}

// A01/A02 Vazamento por metadados: GPS/EXIF em fotos, localização/IDs em vídeos
{
    const readTiff = (buf, t) => {
        const le = buf.toString("latin1", t, t + 2) === "II";
        const u16 = (o) => (le ? buf.readUInt16LE(t + o) : buf.readUInt16BE(t + o));
        const u32 = (o) => (le ? buf.readUInt32LE(t + o) : buf.readUInt32BE(t + o));
        const ifd = u32(4);
        const n = u16(ifd);
        let gps = false;
        for (let k = 0; k < n; k++) if (u16(ifd + 2 + k * 12) === 0x8825) gps = true;
        return gps;
    };
    const jpegMeta = (buf) => {
        let i = 2;
        let exif = false, gps = false;
        while (i + 4 < buf.length && buf[i] === 0xff) {
            const marker = buf[i + 1];
            const len = buf.readUInt16BE(i + 2);
            if (marker === 0xe1 && buf.toString("latin1", i + 4, i + 8) === "Exif") { exif = true; try { gps = readTiff(buf, i + 10); } catch { /* EXIF truncado */ } }
            if (marker === 0xda) break;
            i += 2 + len;
        }
        return { exif, gps };
    };
    const walkAssets = (dir) => readdirSync(dir).flatMap((n) => {
        const p = join(dir, n);
        return statSync(p).isDirectory() ? walkAssets(p) : [p];
    });
    const rel = (f) => f.slice(ROOT.length + 1);
    for (const f of walkAssets(join(ROOT, "assets"))) {
        const buf = readFileSync(f);
        if (/\.jpe?g$/i.test(f) && buf[0] === 0xff && buf[1] === 0xd8) {
            const m = jpegMeta(buf);
            if (m.gps) err(`[A01] ${rel(f)} contém GPS no EXIF (revela localização). Remova: exiftool -all= arquivo.jpg`);
            else if (m.exif) warn(`${rel(f)} contém metadados EXIF (câmera/data). Recomendado remover: exiftool -all= arquivo.jpg`);
        }
        if (/\.(png|webp)$/i.test(f) && (buf.includes("eXIf") || buf.includes("EXIF") || buf.includes("XML:com.adobe.xmp"))) {
            warn(`${rel(f)} contém metadados embutidos (EXIF/XMP). Recomendado remover.`);
        }
        if (/\.mp4$/i.test(f)) {
            if (buf.includes(Buffer.from([0xa9, 0x78, 0x79, 0x7a])) || buf.includes("ISO6709")) err(`[A01] ${rel(f)} contém localização (©xyz/ISO6709). Remova: ffmpeg -i in.mp4 -c copy -map_metadata -1 out.mp4`);
            if (buf.includes("vid:") || buf.includes("vid_md5") || buf.includes("aigc_info")) warn(`${rel(f)} traz IDs internos da plataforma de origem nos metadados. Remova: -map_metadata -1`);
        }
    }
}

// A06 Insecure Design: canal de divulgação de vulnerabilidades válido (RFC 9116)
{
    try {
        const sec = read(".well-known/security.txt");
        const exp = (sec.match(/^Expires:\s*(.+)$/m) || [])[1];
        if (!/^Contact:/m.test(sec)) err("[A06] security.txt sem Contact");
        if (!exp) err("[A06] security.txt sem Expires");
        else {
            const days = (new Date(exp).getTime() - Date.now()) / 86400000;
            if (Number.isNaN(days)) err("[A06] security.txt: Expires inválido");
            else if (days < 0) err("[A06] security.txt EXPIRADO — atualize a data Expires");
            else if (days < 30) warn(`[A06] security.txt expira em ${Math.floor(days)} dias — renove a data Expires`);
        }
    } catch { err("[A06] .well-known/security.txt ausente"); }
}

// A10 Mishandling of Exceptional Conditions: páginas de erro e fallbacks existem
if (!existsSync(join(ROOT, "404.html"))) err("[A10] 404.html ausente");
if (!/Response\.error\(\)|catch\s*\(/.test(read("sw.js"))) err("[A10] sw.js sem tratamento de falha de rede");
// Sem JavaScript, sem WebGL ou com biblioteca fora do ar, o site aparece na versão parada (classe "static")
if (!/<html[^>]*class="static"/.test(read("index.html"))) err('[A10] index.html: <html> precisa nascer com class="static" (site sem JavaScript)');
for (const f of ["boot.js", "script.js"]) if (!/classList\.add\('static'\)/.test(read(f))) err(`[A10] ${f} sem a volta para a versão parada quando algo falha`);

// ---------- Resultado ----------
for (const w of warns) console.warn("⚠ " + w);
for (const e of errors) console.error("✖ " + e);
console.log(errors.length ? `\n✖ ${errors.length} erro(s), ${warns.length} aviso(s)` : `\n✔ Nenhum erro (${warns.length} aviso(s))`);
process.exit(errors.length ? 1 : 0);
