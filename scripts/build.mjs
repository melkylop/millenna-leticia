// Gera a pasta dist/ com SOMENTE o que deve ir ao ar.
//
// Por quê: a pasta do projeto contém arquivos internos (AGENTS.txt, README.txt, SEGURANCA.txt, package.json,
// scripts/, _originais/, pastas ocultas, logs...). Publicar a pasta inteira os expõe na internet.
// Publique sempre a pasta dist/, nunca a raiz do projeto.
//
// Uso:
//   npm run build
//   npm run build -- --domain=https://www.seudominio.com.br        (troca o domínio placeholder)
//   npm run build -- --target=apache                                (gera .htaccess com os cabeçalhos)
//   npm run build -- --target=vercel                                (gera vercel.json com os cabeçalhos)
//   npm run build -- --target=github --domain=https://usuario.github.io/projeto
//                                                                   (GitHub Pages, que fica em subpasta e não lê o _headers)
//   (padrão/netlify/cloudflare: o próprio _headers já vale)
//
// O build só roda se "npm run check" passar (nenhum erro de segurança/qualidade chega ao dist/).

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { PUBLIC_DIRS, PUBLIC_FILES, ROOT, parseHeaders, toApache, toVercel } from "./lib.mjs";

const PLACEHOLDER = "https://millennaleticia.com";
const TEXT_EXT = /\.(html|xml|txt|webmanifest|json)$/i;
const TARGETS = ["netlify", "cloudflare", "apache", "vercel", "github"];

const args = Object.fromEntries(
    process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => {
        const [k, ...v] = a.slice(2).split("=");
        return [k, v.join("=") || true];
    })
);

const outName = typeof args.out === "string" ? args.out : "dist";
const OUT = resolve(ROOT, outName);
if (OUT === ROOT || !OUT.startsWith(ROOT + sep)) {
    console.error(`✖ --out inválido: "${outName}" precisa ser uma subpasta do projeto.`);
    process.exit(1);
}

const target = typeof args.target === "string" ? args.target : "netlify";
if (!TARGETS.includes(target)) {
    console.error(`✖ --target inválido: "${target}". Use: ${TARGETS.join(", ")}.`);
    process.exit(1);
}

let domain = null;
let base = ""; // subpasta em que o site fica, ex.: "/projeto" (vazio = raiz do domínio)
if (args.domain) {
    try {
        const u = new URL(String(args.domain));
        if (u.protocol !== "https:" && u.hostname !== "localhost") throw new Error("use https");
        base = u.pathname.replace(/\/+$/, "");
        if (base && target !== "github") throw new Error("subpasta só é aceita com --target=github");
        if (!/^(\/[\w.-]+)*$/.test(base)) throw new Error("subpasta com caractere não permitido");
        domain = u.origin + base;
    } catch (e) {
        console.error(`✖ --domain inválido: "${args.domain}" (${e.message}). Exemplo: --domain=https://www.seudominio.com.br`);
        process.exit(1);
    }
}

// Portão de qualidade: sem erros no check, sem build.
const gate = spawnSync(process.execPath, [join(ROOT, "scripts", "check.mjs")], { stdio: "inherit" });
if (gate.status !== 0) {
    console.error("\n✖ Build abortado: corrija os erros do check acima.");
    process.exit(1);
}
console.log("");

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

for (const f of PUBLIC_FILES) {
    const src = join(ROOT, f);
    if (!existsSync(src)) {
        console.error(`✖ Arquivo obrigatório ausente: ${f}`);
        process.exit(1);
    }
    cpSync(src, join(OUT, f));
}
for (const d of PUBLIC_DIRS) {
    if (existsSync(join(ROOT, d))) cpSync(join(ROOT, d), join(OUT, d), { recursive: true });
}

// Cabeçalhos para hospedagens que não leem o _headers
const rules = parseHeaders(readFileSync(join(ROOT, "_headers"), "utf8"));
if (target === "apache") writeFileSync(join(OUT, ".htaccess"), toApache(rules));
if (target === "vercel") writeFileSync(join(OUT, "vercel.json"), toVercel(rules));
if (target === "github") rmSync(join(OUT, "_headers")); // seria só um arquivo solto: o GitHub Pages não o lê

// O 404.html usa caminhos absolutos (responde em qualquer endereço); em subpasta eles ganham o prefixo dela
if (base) {
    const page = join(OUT, "404.html");
    writeFileSync(page, readFileSync(page, "utf8").replace(/\b(href|src)="\/(?!\/)/g, `$1="${base}/`));
}

// Troca o domínio placeholder pelo real (canonical, OG, JSON-LD, sitemap, robots, security.txt)
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]
);
const files = walk(OUT);
const isText = (f) => TEXT_EXT.test(f) || f.endsWith("_headers");

let replaced = 0;
if (domain) {
    for (const file of files.filter(isText)) {
        const before = readFileSync(file, "utf8");
        if (!before.includes(PLACEHOLDER)) continue;
        replaced += before.split(PLACEHOLDER).length - 1;
        writeFileSync(file, before.split(PLACEHOLDER).join(domain));
    }
}

// Auditoria de saída: nada interno pode ter vazado para o dist/
const FORBIDDEN = [/AGENTS/i, /README/i, /SEGURANCA/i, /package(-lock)?\.json$/, /(^|[\\/])\.(?!well-known[\\/]|htaccess$)/, /_originais/, /\.log$/, /(^|[\\/])scripts[\\/]/, /\.gitignore/, /node_modules/, /\.git([\\/]|$)/, /\.env/];
const leaked = files.map((f) => relative(OUT, f)).filter((f) => FORBIDDEN.some((re) => re.test(f)));
if (leaked.length) {
    console.error("✖ Arquivos internos no dist/:\n  " + leaked.join("\n  "));
    rmSync(OUT, { recursive: true, force: true });
    process.exit(1);
}

const bytes = files.reduce((s, f) => s + statSync(f).size, 0);
console.log(`✔ ${relative(ROOT, OUT)}/ gerado: ${files.length} arquivos, ${(bytes / 1048576).toFixed(1)} MB (alvo: ${target})`);
if (target === "apache") console.log("✔ .htaccess gerado com os cabeçalhos de segurança (requer mod_headers).");
if (target === "vercel") console.log("✔ vercel.json gerado com os cabeçalhos de segurança.");
if (target === "github") console.log("✔ GitHub Pages: vale a CSP da <meta>; os demais cabeçalhos do _headers não existem lá (ver SEGURANCA.txt).");
if (domain) {
    console.log(`✔ Domínio ${domain} aplicado (${replaced} ocorrências substituídas)`);
} else {
    const left = files.filter((f) => TEXT_EXT.test(f)).filter((f) => readFileSync(f, "utf8").includes(PLACEHOLDER)).length;
    console.warn(`⚠ Domínio placeholder (${PLACEHOLDER}) ainda presente em ${left} arquivos.`);
    console.warn("  Rode: npm run build -- --domain=https://SEU-DOMINIO  (antes de publicar)");
}
console.log(`→ Publique a pasta ${relative(ROOT, OUT)}/ (nunca a raiz do projeto).`);
