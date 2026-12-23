// Servidor estático local, sem dependências, que se comporta como a produção:
//  - aplica os cabeçalhos do _headers (CSP, HSTS, cache...), então violações de CSP aparecem já no desenvolvimento;
//  - serve SOMENTE arquivos da lista pública (AGENTS.txt, package.json, scripts/, _originais/... dão 404);
//  - só aceita GET/HEAD, bloqueia path traversal, sem listagem de diretório, escuta apenas em 127.0.0.1;
//  - suporta Range (necessário para vídeo) e responde 404.html com status 404.
//
// Uso:  npm run dev                       (serve a raiz do projeto)
//       npm run preview                   (serve dist/, exatamente o que será publicado)
//       node scripts/serve.mjs --port=8080 --dir=dist
//       node scripts/serve.mjs --dir=dist --base=/projeto    (site em subpasta, como no GitHub Pages)

import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, posix, resolve, sep } from "node:path";
import { MIME, ROOT, headersFor, isPublicPath, parseHeaders } from "./lib.mjs";

const args = Object.fromEntries(
    process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => {
        const [k, ...v] = a.slice(2).split("=");
        return [k, v.join("=") || true];
    })
);

const BASE = resolve(ROOT, typeof args.dir === "string" ? args.dir : ".");
if (BASE !== ROOT && !BASE.startsWith(ROOT + sep)) {
    console.error("✖ --dir precisa ser a raiz do projeto ou uma subpasta dela.");
    process.exit(1);
}
if (!existsSync(join(BASE, "index.html"))) {
    console.error(`✖ ${BASE} não tem index.html (rode "npm run build" antes de usar --dir=dist).`);
    process.exit(1);
}

const PORT = Number(args.port) || 3000;
const HOST = typeof args.host === "string" ? args.host : "127.0.0.1";
const PREFIX = typeof args.base === "string" ? "/" + args.base.replace(/^\/+|\/+$/g, "") : "";
const headersFile = [join(BASE, "_headers"), join(ROOT, "_headers")].find(existsSync);
const RULES = parseHeaders(readFileSync(headersFile, "utf8"));

function send(res, status, headers, body) {
    res.writeHead(status, headers);
    res.end(body);
}

function notFound(req, res, extra) {
    const file = join(BASE, "404.html");
    const h = { ...extra, "Content-Type": MIME[".html"] };
    if (!existsSync(file) || req.method === "HEAD") return send(res, 404, h, req.method === "HEAD" ? undefined : "404 Not Found");
    res.writeHead(404, h);
    createReadStream(file).pipe(res);
}

const server = createServer((req, res) => {
    const started = Date.now();
    res.on("finish", () => console.log(`${req.method} ${res.statusCode} ${req.url} ${Date.now() - started}ms`));

    // Cabeçalhos de segurança valem para TODA resposta (inclusive erros)
    let urlPath;
    try {
        urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    } catch {
        return send(res, 400, { "Content-Type": "text/plain; charset=utf-8" }, "400 Bad Request");
    }
    if (PREFIX && urlPath === PREFIX) return send(res, 301, { Location: PREFIX + "/" });
    const outside = PREFIX && !urlPath.startsWith(PREFIX + "/");
    if (PREFIX && !outside) urlPath = urlPath.slice(PREFIX.length);
    const baseHeaders = Object.fromEntries(headersFor(RULES, urlPath));

    if (req.method !== "GET" && req.method !== "HEAD") {
        return send(res, 405, { ...baseHeaders, Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" }, "405 Method Not Allowed");
    }
    if (outside || urlPath.includes("\0") || urlPath.includes("\\")) return notFound(req, res, baseHeaders);

    const normalized = posix.normalize(urlPath);
    const rel = normalized === "/" ? "index.html" : normalized.replace(/^\/+/, "");

    // 1) allowlist  2) confinamento no diretório base  3) tem que ser arquivo regular
    if (rel.split("/").includes("..") || !isPublicPath(rel)) return notFound(req, res, baseHeaders);
    const file = resolve(BASE, rel);
    if (!file.startsWith(BASE + sep) || !existsSync(file) || !statSync(file).isFile()) return notFound(req, res, baseHeaders);

    const size = statSync(file).size;
    const headers = {
        ...baseHeaders,
        "Content-Type": MIME[extname(file).toLowerCase()] || "application/octet-stream",
        "Accept-Ranges": "bytes"
    };

    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    if (range && (range[1] || range[2])) {
        let start = range[1] ? Number(range[1]) : size - Number(range[2]);
        let end = range[1] && range[2] ? Number(range[2]) : size - 1;
        start = Math.max(0, start);
        end = Math.min(end, size - 1);
        if (start > end || start >= size) {
            return send(res, 416, { ...headers, "Content-Range": `bytes */${size}` });
        }
        res.writeHead(206, { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
        return req.method === "HEAD" ? res.end() : createReadStream(file, { start, end }).pipe(res);
    }

    res.writeHead(200, { ...headers, "Content-Length": size });
    if (req.method === "HEAD") return res.end();
    createReadStream(file).pipe(res);
});

server.listen(PORT, HOST, () => {
    console.log(`Servindo ${BASE === ROOT ? "a raiz do projeto" : BASE.slice(ROOT.length + 1) + "/"} em http://${HOST}:${PORT}${PREFIX ? PREFIX + "/" : ""}`);
    console.log(`Cabeçalhos aplicados a partir de ${headersFile.slice(ROOT.length + 1)} (CSP incluída).`);
});
