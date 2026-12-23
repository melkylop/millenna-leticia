// Base compartilhada por build.mjs, serve.mjs e check.mjs.
// Fonte única de verdade para: o que é público, e quais cabeçalhos HTTP o site envia (_headers).

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Lista de PERMISSÃO (allowlist): somente isto pode ir ao ar ou ser servido pelo servidor local.
// Tudo o mais (AGENTS.txt, README.txt, SEGURANCA.txt, package.json, scripts/, _originais/, pastas ocultas...) é interno.
export const PUBLIC_FILES = [
    "index.html", "privacidade.html", "404.html",
    "styles.css", "boot.js", "script.js", "sw.js",
    "site.webmanifest", "favicon.svg", "favicon.ico",
    "robots.txt", "sitemap.xml", "_headers"
];
export const PUBLIC_DIRS = ["assets", ".well-known"];

export const isPublicPath = (rel) =>
    PUBLIC_FILES.includes(rel) || PUBLIC_DIRS.some((d) => rel.startsWith(d + "/"));

export const MIME = {
    ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8", ".xml": "application/xml; charset=utf-8",
    ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml", ".ico": "image/x-icon",
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
    ".woff2": "font/woff2", ".mp4": "video/mp4"
};

// ---------- _headers (formato Netlify / Cloudflare Pages) ----------
export function parseHeaders(text) {
    const rules = [];
    let current = null;
    for (const raw of text.split(/\r?\n/)) {
        if (!raw.trim() || raw.trim().startsWith("#")) continue;
        if (!/^\s/.test(raw)) {
            current = { path: raw.trim(), headers: [] };
            rules.push(current);
        } else if (current) {
            const i = raw.indexOf(":");
            if (i > 0) current.headers.push([raw.slice(0, i).trim(), raw.slice(i + 1).trim()]);
        }
    }
    return rules;
}

const pathToRegex = (p) =>
    new RegExp("^" + p.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");

// Cabeçalhos que se aplicam a um caminho (regras posteriores sobrescrevem as anteriores)
export function headersFor(rules, urlPath) {
    const out = new Map();
    for (const rule of rules) {
        if (pathToRegex(rule.path).test(urlPath)) for (const [k, v] of rule.headers) out.set(k, v);
    }
    return out;
}

// ---------- Conversores para outras hospedagens ----------
export function toApache(rules) {
    const q = (v) => v.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const lines = [
        "# Gerado a partir do _headers por scripts/build.mjs (--target=apache). Não edite à mão.",
        "# Requer mod_headers e AllowOverride All.",
        "Options -Indexes",
        "ServerSignature Off",
        "ErrorDocument 404 /404.html",
        "",
        "<IfModule mod_headers.c>"
    ];
    for (const rule of rules) {
        const scoped = rule.path !== "/*";
        let open = "", close = "";
        if (scoped) {
            const cond = rule.path.endsWith("*")
                ? `%{REQUEST_URI} =~ m#^${rule.path.slice(0, -1).replace(/[.+?^${}()|[\]\\#]/g, "\\$&")}#`
                : `%{REQUEST_URI} == '${rule.path}'`;
            open = `  <If "${cond}">`;
            close = "  </If>";
        }
        if (open) lines.push(open);
        for (const [k, v] of rule.headers) {
            const verb = k.toLowerCase() === "cache-control" ? "set" : "always set";
            lines.push(`${scoped ? "    " : "  "}Header ${verb} ${k} "${q(v)}"`);
        }
        if (close) lines.push(close);
    }
    lines.push(
        "</IfModule>",
        "",
        "# Defesa em profundidade: se a raiz do projeto for publicada por engano, arquivos internos respondem 403.",
        '<FilesMatch "^\\.">',
        "  Require all denied",
        "</FilesMatch>",
        '<FilesMatch "^(AGENTS\\.txt|README\\.txt|SEGURANCA\\.txt|package\\.json|serve\\.log)$">',
        "  Require all denied",
        "</FilesMatch>",
        ""
    );
    return lines.join("\n");
}

export function toVercel(rules) {
    const source = (p) => (p === "/*" ? "/(.*)" : p.endsWith("*") ? p.slice(0, -1) + "(.*)" : p);
    return JSON.stringify({
        cleanUrls: false,
        headers: rules.map((r) => ({
            source: source(r.path),
            headers: r.headers.map(([key, value]) => ({ key, value }))
        }))
    }, null, 2) + "\n";
}
