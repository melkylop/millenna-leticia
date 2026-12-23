// Site da Millenna Letícia: rolagem suave (Lenis), animações (GSAP) e palco 3D (three.js).
// Sem WebGL, com "reduzir movimento", sem JavaScript ou se uma biblioteca falhar, a classe `static`
// no <html> mostra a versão parada, com o mesmo conteúdo.
//
// Segurança: a CSP só aceita arquivos do próprio site e exige Trusted Types. Todo endereço montado
// aqui começa por um texto fixo (assets/... ou https://www.), nunca por um valor vindo de fora.

// Abertura: a foto tem um mapa de relevo (normal + profundidade). Com ele o rosto se desloca em 3D,
// recebe a luz da hora escolhida e a sombra da palmeira dobra sobre a pele.
// Para pesar pouco, são três desenhos por quadro: a luz do rosto e a parede (suaves) em tamanho
// reduzido, e só a foto em tamanho cheio.
const SOL_VERT = `
varying vec2 vP;
flat varying vec3 vSol, vAmb, vBase, vL, vH, vA, vB;
flat varying float vNoite;
uniform vec2 uPont;
uniform float uHora;
void main(){
    vP = vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5);
    gl_Position = vec4(position.xy, 0.0, 1.0);
    float h = uHora;
    vNoite = smoothstep(0.62, 0.95, h);
    vSol = mix(vec3(1.02, 0.97, 0.90), vec3(1.22, 0.92, 0.64), smoothstep(0.05, 0.48, h));
    vSol = mix(vSol, vec3(1.30, 0.46, 0.22), smoothstep(0.55, 0.85, h)) * (1.0 - smoothstep(0.60, 0.90, h));
    vAmb = mix(mix(vec3(0.50, 0.46, 0.54), vec3(0.36, 0.25, 0.33), smoothstep(0.0, 0.5, h)), vec3(0.085, 0.055, 0.150), vNoite);
    vBase = mix(mix(vec3(0.264, 0.145, 0.326), vec3(0.400, 0.115, 0.060), smoothstep(0.05, 0.5, h)), vec3(0.10, 0.045, 0.17), vNoite);
    vL = normalize(vec3(mix(-0.85, 0.85, clamp(h / 0.7, 0.0, 1.0)) + uPont.x * 0.35, mix(0.75, 0.28, h) - uPont.y * 0.30, 0.72));
    vH = normalize(vL + vec3(0.0, 0.0, 1.0));
    // à noite entram duas luzes de estúdio, violeta e coral
    vA = normalize(vec3(-0.95 + uPont.x * 0.5, 0.25 - uPont.y * 0.4, 0.38));
    vB = normalize(vec3(0.95 + uPont.x * 0.5, -0.10 - uPont.y * 0.4, 0.30));
}`;

const SOL_COMUM = `
varying vec2 vP;
flat varying vec3 vSol, vAmb, vBase, vL, vH, vA, vB;
flat varying float vNoite;
uniform vec2 uTam;
uniform float uTempo, uSobe;
vec2 gira(vec2 p, float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c) * p; }
float amostra(sampler2D t, vec2 u, float b){ vec2 e = smoothstep(vec2(0.0), vec2(0.04), u) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - u); return mix(1.0, texture2D(t, u, b).r, e.x * e.y); }
`;

// Luz que chega em cada ponto do rosto (rgb) e brilho da pele (a), nas coordenadas da foto
const ROSTO_FRAG = SOL_COMUM + `
uniform sampler2D uMapa, uF3;
uniform vec4 uJanela;
void main(){
    vec2 g = uJanela.xy + vP * uJanela.zw;
    vec3 m = texture2D(uMapa, g).rgb;
    vec3 N = vec3(m.rg * 2.0 - 1.0, 0.0);
    N.z = sqrt(max(0.05, 1.0 - dot(N.xy, N.xy)));
    vec2 u = gira(vec2(g.x, g.y * 1.7778) - vec2(1.04, 0.52), 0.06 + sin(uTempo * 0.38 + 2.0) * 0.030 + sin(uTempo * 0.71) * 0.012) / 1.06 + vec2(1.0, 0.0);
    float s = amostra(uF3, u - vL.xy * (m.b - 0.5) * vec2(0.20, -0.16) + vec2(0.06 - vL.x * 0.10, 0.0), 0.0);
    float dl = clamp((dot(N, vL) + 0.30) / 1.30, 0.0, 1.0);
    vec3 luz = vAmb * 1.20 + vSol * dl * mix(0.24, 1.0, s) * 1.44;
    luz += vNoite * (vec3(0.62, 0.22, 1.0) * pow(clamp(dot(N, vA), 0.0, 1.0), 1.3) * 2.6 + vec3(1.0, 0.26, 0.30) * pow(clamp(dot(N, vB), 0.0, 1.0), 1.5) * 2.2);
    gl_FragColor = vec4(sqrt(luz * 0.25), sqrt(pow(max(dot(N, vH), 0.0), 28.0) * s));
}`;

const PAREDE_FRAG = SOL_COMUM + `
uniform sampler2D uF1, uF2;
float ruido(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float suave(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ruido(i), ruido(i + vec2(1.0, 0.0)), f.x), mix(ruido(i + vec2(0.0, 1.0)), ruido(i + vec2(1.0, 1.0)), f.x), f.y); }
void main(){
    float asp = uTam.x / uTam.y;
    vec2 q = vec2(vP.x * asp, vP.y + uSobe / uTam.y);
    vec2 u1 = gira(q - vec2(asp, 0.0), sin(uTempo * 0.45) * 0.020 + sin(uTempo * 0.83 + 1.0) * 0.010) / 1.25 + vec2(1.0 - vL.x * 0.10, 0.0);
    vec2 u2 = gira(q, sin(uTempo * 0.33 + 2.0) * 0.026) / 1.15 + vec2(-vL.x * 0.12, -0.02);
    float folhas = amostra(uF1, u1, 0.0) * mix(1.0, amostra(uF2, u2, 0.5), 0.85);
    vec2 d = (q - vec2(asp * 0.335 + vL.x * 0.10, 0.26)) * vec2(0.95, 1.25);
    float poca = exp(-dot(d, d) * 1.35);
    vec3 base = vBase * (0.93 + 0.10 * (suave(q * 3.1) * 0.6 + suave(q * 7.7) * 0.4));
    vec3 c = base * (vAmb * 0.62 + vSol * mix(0.14, 1.0, folhas) * (0.13 + 0.92 * poca) + vNoite * vec3(0.62, 0.22, 1.0) * 1.6 * poca);
    gl_FragColor = vec4(sqrt(c), 1.0);
}`;

const LUZ_FRAG = `
varying vec2 vP;
flat varying vec3 vSol;
flat varying float vNoite;
uniform sampler2D uFoto, uMapa, uRosto, uParede, uReboco;
uniform vec2 uTam, uPont;
uniform vec4 uPainel, uCorte, uJanela;
uniform vec2 uQueda;
uniform float uTempo, uEmPe, uSobe, uLod;
float ruido(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main(){
    vec2 p = vP * uTam;
    float qy = vP.y + uSobe / uTam.y, queda = uEmPe * smoothstep(uQueda.x, uQueda.y, qy);
    vec3 col = textureLod(uParede, vec2(vP.x, 1.0 - vP.y), 0.0).rgb;
    col *= col * (0.95 + 0.10 * textureLod(uReboco, p / 256.0, 0.0).r);

    vec2 puv = (p - uPainel.xy) / uPainel.zw;
    if (puv.x > 0.0 && puv.x < 1.0 && puv.y > 0.0 && puv.y < 1.0) {
        // foto deslocada pela profundidade
        vec2 f = uCorte.xy + puv * uCorte.zw;
        vec2 off = uPont * vec2(0.016, 0.012 * uCorte.w);
        float alt = textureLod(uMapa, f, 0.0).b;
        alt = textureLod(uMapa, f + off * (alt - 0.55), 0.0).b;
        vec2 g = f + off * (alt - 0.55);
        vec3 c = pow(textureLod(uFoto, g, uLod).rgb, vec3(2.2));
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        vec2 t = (g - uJanela.xy) / uJanela.zw;
        vec4 l = textureLod(uRosto, vec2(t.x, 1.0 - t.y), 0.0);
        l *= l;
        vec3 foto = mix(vec3(lum), c, 1.0 - 0.35 * vNoite) * l.rgb * 4.0 + vSol * l.a * smoothstep(0.06, 0.5, lum) * 0.10;
        // onde a foto encontra a parede: deitado, os cachos se desfazem à esquerda; em pé, a foto some onde o texto começa
        float frente = smoothstep(0.17, 0.33, alt);
        float fio = smoothstep(0.03, 0.24, puv.x + (sqrt(lum) - 0.34) * 0.13) * smoothstep(0.0, 0.06, puv.x);
        float deitado = fio * mix(smoothstep(0.10, 0.34, puv.x) * smoothstep(0.60, 0.92, puv.y + puv.x * 0.25), 1.0, frente);
        col = mix(col, foto, mix(deitado, 1.0 - queda, uEmPe));
    }
    // sombra atrás do texto: em pé, sob o nome; deitado, no canto do logotipo
    col *= 1.0 - 0.62 * uEmPe * smoothstep(uQueda.x, uQueda.x + 0.13, qy);
    col *= mix(0.62, 1.0, max(max(smoothstep(0.0, 0.24, vP.y), smoothstep(0.18, 0.46, vP.x)), uEmPe));
    col = col / (1.0 + max(vec3(0.0), col - 0.72) * 0.9);
    col = pow(max(col, 0.0), vec3(1.0 / 2.2)) + (ruido(p + fract(uTempo)) - 0.5) * 0.018;
    gl_FragColor = vec4(col, 1.0);
}`;

// Costela-de-adão, a planta favorita dela: malha curvada com mapas de cor, relevo e contorno, na luz da hora
const FOLHA_VERT = `
varying vec2 vFolha;
varying vec3 vT, vB, vG, vPos;
flat varying vec3 vSol, vAmb, vL, vLA, vLB;
flat varying float vNoite;
uniform vec2 uPont;
uniform vec4 uForma;
uniform float uHora, uTempo, uAltura, uRajada;
vec3 curva(vec2 p){
    float vento = sin(uTempo * 0.8 + uForma.w) * 0.07 + sin(uTempo * 1.9 + uForma.w * 2.3) * 0.025;
    float k = uForma.x + vento + uRajada, c = uForma.y, x = abs(p.x), y = p.y;
    // cada metade cai para o lado, dobra na nervura e ondula um pouco
    vec3 q = vec3(sin(c * p.x) / c, 0.0, uForma.z * x - (1.0 - cos(c * p.x)) / c);
    q.z += 0.026 * sin(y * 8.0 + sign(p.x) * 1.4 + uForma.w) * smoothstep(0.08, 0.5, x);
    float a = k * y;
    return vec3(q.x, sin(a) / k + q.z * sin(a), -(1.0 - cos(a)) / k + q.z * cos(a));
}
void main(){
    vFolha = position.xy;
    vec3 P = curva(position.xy), X = curva(position.xy + vec2(0.012, 0.0)), Y = curva(position.xy + vec2(0.0, 0.012));
    mat3 M = mat3(modelMatrix);
    vT = normalize(M * (X - P)); vB = normalize(M * (Y - P)); vG = normalize(cross(vT, vB));
    vec4 w = modelMatrix * vec4(P, 1.0);
    vPos = w.xyz;
    float h = uHora;
    vNoite = smoothstep(0.62, 0.95, h);
    vSol = mix(vec3(1.02, 0.97, 0.90), vec3(1.22, 0.92, 0.64), smoothstep(0.05, 0.48, h));
    vSol = mix(vSol, vec3(1.30, 0.46, 0.22), smoothstep(0.55, 0.85, h)) * (1.0 - smoothstep(0.60, 0.90, h));
    vAmb = mix(mix(vec3(0.50, 0.46, 0.54), vec3(0.36, 0.25, 0.33), smoothstep(0.0, 0.5, h)), vec3(0.085, 0.055, 0.150), vNoite);
    vL = normalize(vec3(mix(-0.85, 0.85, clamp(h / 0.7, 0.0, 1.0)) + uPont.x * 0.35, mix(0.75, 0.28, h) - uPont.y * 0.30, 0.72));
    w.xy -= vL.xy / vL.z * uAltura; // só a sombra se desloca
    gl_Position = projectionMatrix * viewMatrix * w;
    vLA = normalize(vec3(-0.95 + uPont.x * 0.5, 0.25 - uPont.y * 0.4, 0.38));
    vLB = normalize(vec3(0.95 + uPont.x * 0.5, -0.10 - uPont.y * 0.4, 0.30));
}`;

const FOLHA_FRAG = `
varying vec2 vFolha;
varying vec3 vT, vB, vG, vPos;
flat varying vec3 vSol, vAmb, vL, vLA, vLB;
flat varying float vNoite;
uniform sampler2D uCor, uRelevo, uBorda;
uniform mat4 uFrente;
uniform vec3 uTom;
uniform vec2 uFrenteTipo;
uniform float uQual, uFoco, uTurva, uEspelho, uLuz;
vec2 noMapa(vec2 p, float qual, float espelho){ return vec2(((p.x * espelho + 0.66) / 1.32 + qual) * 0.5, (1.06 - p.y) / 1.32); }
// fora de foco, quatro leituras em volta: uma só deixaria as nervuras pontilhadas
vec3 le(sampler2D t, vec2 u){
    if (uTurva < 0.1) return texture2D(t, u).rgb;
    vec2 e = vec2(0.5, 1.0) * uTurva * 0.0042;
    float b = uTurva * 0.7;
    return 0.25 * (texture2D(t, u + e * vec2(0.4, 1.0), b).rgb + texture2D(t, u + e * vec2(-1.0, 0.4), b).rgb + texture2D(t, u + e * vec2(-0.4, -1.0), b).rgb + texture2D(t, u + e * vec2(1.0, -0.4), b).rgb);
}
void main(){
    vec2 uv = noMapa(vFolha, uQual, uEspelho);
    float d = texture2D(uBorda, uv).r - 0.5, a = smoothstep(-1.0, 1.0, d / max(fwidth(d) * 0.8, uFoco));
    if (a < 0.004) discard;
    vec3 n = vec3((le(uRelevo, uv).rg * 2.0 - 1.0) * vec2(uEspelho, 1.0), 0.0);
    n.z = sqrt(max(0.10, 1.0 - dot(n.xy, n.xy)));
    vec3 N = normalize(vT * n.x + vB * n.y + vG * n.z), V = normalize(vec3(0.0, 0.0, 10.0) - vPos);
    float verso = step(dot(vG, V), 0.0);
    N *= 1.0 - 2.0 * verso;
    vec3 cor = pow(le(uCor, uv), vec3(2.2)) * uTom;
    cor = mix(cor, cor * 1.5 + vec3(0.012, 0.020, 0.008), verso);

    // sombra que a folha da frente joga nesta
    vec4 f = uFrente * vec4(vPos + vL * 0.55, 1.0);
    float dentro = step(abs(f.x), 0.65) * step(-0.25, f.y) * step(f.y, 1.05) * step(0.5, abs(uFrenteTipo.y));
    float sombra = uLuz * smoothstep(-0.25, 0.35, vFolha.y) * (1.0 - 0.80 * dentro * smoothstep(-0.20, 0.26, texture2D(uBorda, noMapa(f.xy, uFrenteTipo.x, uFrenteTipo.y)).r - 0.5));

    float nl = dot(N, vL), dif = clamp((nl + 0.15) / 1.15, 0.0, 1.0);
    vec3 H = normalize(vL + V), R = reflect(-V, N);
    float nh = max(dot(N, H), 0.0), nv = max(dot(N, V), 0.0), fres = 0.030 + 0.70 * pow(1.0 - nv, 5.0), cera = mix(1.0, 0.35, verso);
    vec3 ceu = vAmb * 1.15 + vSol * 0.22 * uLuz, chao = vAmb * 0.25;
    vec3 c = cor * (vAmb * 0.95 + vSol * dif * 1.85 * sombra);
    c += vec3(0.33, 0.44, 0.03) * (0.35 + cor.g * 3.0) * vSol * clamp(0.05 - nl * 0.9, 0.0, 1.0) * 0.55 * sombra; // sol atravessando a folha
    c += vSol * sombra * cera * (pow(nh, 70.0) * 0.50 + pow(nh, 14.0) * 0.040);                                     // brilho de cera
    c += mix(chao, ceu, smoothstep(-0.35, 0.85, R.y)) * fres * cera;
    // à noite: preenchimento frio para a folha continuar verde (só violeta e coral a deixariam marrom), mais as duas luzes no brilho
    c += vNoite * uLuz * (cor * vec3(0.30, 1.05, 1.25)
                        + vec3(0.62, 0.22, 1.0) * (pow(clamp(dot(N, vLA), 0.0, 1.0), 1.3) * (cor * 1.2 + 0.05) + pow(max(dot(N, normalize(vLA + V)), 0.0), 26.0) * 0.45)
                        + vec3(1.0, 0.26, 0.42) * (pow(clamp(dot(N, vLB), 0.0, 1.0), 1.5) * (cor * 0.35 + 0.015) + pow(max(dot(N, normalize(vLB + V)), 0.0), 26.0) * 0.30));
    c = c / (1.0 + max(vec3(0.0), c - 0.72) * 0.9);
    gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), a);
}`;

// Sombra das folhas na parede
const SOMBRA_FRAG = `
varying vec2 vFolha;
flat varying vec3 vSol;
uniform sampler2D uBorda;
uniform float uQual, uFoco, uEspelho;
void main(){
    float d = texture2D(uBorda, vec2(((vFolha.x * uEspelho + 0.66) / 1.32 + uQual) * 0.5, (1.06 - vFolha.y) / 1.32)).r - 0.5;
    gl_FragColor = vec4(vec3(1.0 - 0.42 * smoothstep(-uFoco, uFoco, d) * min(vSol.r, 1.0)), 1.0);
}`;

const THREE_URL = './assets/vendor/three/three.module.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const { gsap, ScrollTrigger } = window;

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (from, to, k, dt) => from + (to - from) * (1 - Math.exp(-k * dt));

// Na ordem do carrossel: assets/videos/video1.mp4, video2.mp4... e as capas em assets/posters/.
// Os mesmos links estão em .reel-fallback, no index.html, para a versão parada.
const VIDEOS = [
    { cat: 'Beleza', net: 'TikTok', post: 'tiktok.com/@millennaleticia/video/7557378464735612172' },
    { cat: 'Hair care', net: 'TikTok', post: 'tiktok.com/@millennaleticia/video/7623053301113769224' },
    { cat: 'Creator', net: 'Instagram', post: 'instagram.com/reel/DdjiZlexmSn/' },
    { cat: 'Makeup', net: 'Instagram', post: 'instagram.com/reel/DTGSm1IkdKx/' },
    { cat: 'Lifestyle', net: 'Instagram', post: 'instagram.com/reel/DcCFNR1BxDU/' },
];

async function loadImage(arquivo) {
    const img = new Image();
    img.src = `assets/${arquivo}`;
    await img.decode();
    return img;
}

// O boot.js já decidiu antes da primeira pintura; aqui só confirma que as bibliotecas chegaram
const live = root.classList.contains('viva') && !reduce && !!gsap && !!ScrollTrigger;
if (!live) { root.classList.remove('viva'); root.classList.add('static'); }

// ---------- rolagem ----------
const lenis = live && window.Lenis ? new window.Lenis({ lerp: 0.095, anchors: true }) : null;
const scrollToY = (y) => (lenis ? lenis.scrollTo(y, { duration: 1.2 }) : scrollTo({ top: y }));
let velocity = 0;
let lastY = scrollY;

// ---------- menu ----------
const nav = $('#nav');
const toggle = $('#nav-toggle');
function setMenu(open) {
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Fechar' : 'Menu';
    if (lenis) lenis[open ? 'stop' : 'start']();
}
toggle.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
$$('#nav-menu a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); toggle.focus(); }
});

// ---------- o menu some ao descer, volta ao subir e some de novo se a pessoa parar de subir ----------
const ESPERA_MENU = 2500;
let menuY = scrollY;
let subida = 0;
let relogioMenu = 0;
function guardaMenu() {
    clearTimeout(relogioMenu);
    relogioMenu = setTimeout(() => {
        if (nav.classList.contains('open') || (fine && nav.matches(':hover'))) guardaMenu(); // ainda está em uso
        else if (scrollY > nav.offsetHeight) nav.classList.add('sumido');
    }, ESPERA_MENU);
}
addEventListener('scroll', () => {
    // sem o elástico das pontas, que inverteria a direção sozinho
    const y = clamp(scrollY, 0, document.documentElement.scrollHeight - innerHeight);
    const passo = y - menuY;
    menuY = y;
    if (!passo || nav.classList.contains('open')) return;
    if (y <= nav.offsetHeight) { // no começo da página ele fica
        clearTimeout(relogioMenu);
        nav.classList.remove('sumido');
    } else if (passo > 0) {
        subida = 0;
        clearTimeout(relogioMenu);
        nav.classList.add('sumido');
    } else if ((subida -= passo) > 6) {
        nav.classList.remove('sumido');
        guardaMenu();
    }
}, { passive: true });

// ---------- progresso tipo stories + seção atual ----------
const segs = $$('.stories i').map((el) => ({ el, sec: document.getElementById(el.dataset.for) }));
const links = $$('#nav-menu a:not(.btn)');
let tops = [];
const measure = () => { tops = segs.map((s) => s.sec.getBoundingClientRect().top + scrollY); };
function updateProgress() {
    const mark = scrollY + innerHeight * 0.5;
    const max = document.documentElement.scrollHeight - innerHeight;
    let current = 0;
    segs.forEach((s, i) => {
        const end = i + 1 < tops.length ? tops[i + 1] : max + innerHeight * 0.5;
        if (mark >= tops[i]) current = i;
        s.el.style.setProperty('--p', clamp((mark - tops[i]) / (end - tops[i])).toFixed(4));
    });
    const id = segs[current].sec.id;
    links.forEach((a) => (a.hash === '#' + id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    // Sobre as cenas escuras o menu fica transparente; sobre as seções claras ganha fundo
    const under = segs.reduce((acc, s, i) => (scrollY + 40 >= tops[i] ? s.sec.id : acc), 'inicio');
    nav.classList.toggle('solid', under === 'inicio' ? scrollY > innerHeight * 0.3 : !['videos', 'contato'].includes(under));
}
addEventListener('load', () => { measure(); updateProgress(); });
addEventListener('resize', () => { measure(); updateProgress(); });
if (!live) addEventListener('scroll', updateProgress, { passive: true });
measure();
updateProgress();

// ---------- ano do rodapé ----------
$('#ano').textContent = String(new Date().getFullYear());

// ---------- galeria: ampliar a foto ----------
const fotos = $$('.foto');
const caixa = $('#ampliar');
const grande = $('#ampliar-img');
let fotoAtual = 0;
function mostraFoto(i) {
    fotoAtual = (i + fotos.length) % fotos.length;
    const f = fotos[fotoAtual];
    const mini = $('img', f);
    grande.src = `assets/images/fotos/${f.dataset.foto}-g.webp`;
    grande.alt = mini.alt;
    grande.style.background = `center / cover no-repeat url("${mini.currentSrc || mini.src}")`; // a miniatura segura o lugar
    $('#ampliar-nome').textContent = $('span', f).textContent;
    for (const d of [1, -1]) new Image().src = `assets/images/fotos/${fotos[(fotoAtual + d + fotos.length) % fotos.length].dataset.foto}-g.webp`;
}
fotos.forEach((f, i) => f.addEventListener('click', () => {
    mostraFoto(i);
    caixa.showModal();
    if (lenis) lenis.stop();
}));
caixa.addEventListener('close', () => { if (lenis) lenis.start(); });
caixa.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') mostraFoto(fotoAtual + 1);
    if (e.key === 'ArrowLeft') mostraFoto(fotoAtual - 1);
});
$('#ampliar-prox').addEventListener('click', () => mostraFoto(fotoAtual + 1));
$('#ampliar-ant').addEventListener('click', () => mostraFoto(fotoAtual - 1));
$('#ampliar-fechar').addEventListener('click', () => caixa.close());
// Safari ainda não tem closedby="any": fecha ao clicar fora da foto
if (!('closedBy' in HTMLDialogElement.prototype)) {
    caixa.addEventListener('click', (e) => {
        if (e.target !== caixa) return;
        const r = caixa.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) caixa.close();
    });
}

// ---------- vídeo ativo (compartilhado entre 3D e texto) ----------
const reel = $('#videos');
const cat = $('#reel-cat');
let active = 0;
function setActive(i) {
    if (i === active) return;
    active = i;
    const v = VIDEOS[i];
    cat.textContent = v.cat;
    $('#reel-link').textContent = `Assistir no ${v.net}`;
    $('#reel-link').href = `https://www.${v.post}`;
    $('#reel-hit').href = `https://www.${v.post}`;
    $$('#reel-tabs button').forEach((b, j) => (j === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    if (live) gsap.fromTo(cat, { yPercent: 45, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.45, ease: 'power3.out', overwrite: true });
}
$$('#reel-tabs button').forEach((b) => b.addEventListener('click', () => {
    const top = reel.getBoundingClientRect().top + scrollY;
    scrollToY(top + (Number(b.dataset.i) / (VIDEOS.length - 1)) * (reel.offsetHeight - innerHeight));
}));

// ---------- hora do dia: 0 = manhã, 0,45 = fim de tarde, 1 = noite ----------
const HORA_INICIAL = 0.45;
const hora = { v: 0, alvo: HORA_INICIAL, livre: false };
const horaInput = $('#hora');
const horaNome = $('#hora-nome');
const NOMES = [[0.2, 'Manhã'], [0.34, 'Tarde'], [0.62, 'Fim de tarde'], [0.82, 'Anoitecer'], [9, 'Noite']];
const CORES = [ // hora, cor da luz no 3D, cor na interface
    [0, [1, 0.94, 0.85], [255, 233, 201]],
    [0.45, [1, 0.78, 0.53], [255, 181, 107]],
    [0.7, [1, 0.62, 0.45], [255, 138, 107]],
    [1, [0.8, 0.7, 1], [199, 155, 255]],
];
function corDaHora(h, qual) {
    let i = 0;
    while (i < CORES.length - 2 && h > CORES[i + 1][0]) i++;
    const a = CORES[i], b = CORES[i + 1], k = clamp((h - a[0]) / (b[0] - a[0]));
    return a[qual].map((v, j) => v + (b[qual][j] - v) * k);
}
const targetTemp = [...CORES[1][1]];
function pintaHora(h, mexeNoBotao) {
    const nome = NOMES.find(([ate]) => h < ate)[1];
    if (horaNome.textContent !== nome) horaNome.textContent = nome;
    if (mexeNoBotao) horaInput.value = Math.round(h * 100);
    horaInput.setAttribute('aria-valuetext', nome);
    root.style.setProperty('--sol', `rgb(${corDaHora(h, 2).map(Math.round).join(' ')})`);
    corDaHora(h, 1).forEach((v, i) => { targetTemp[i] = v; });
}
horaInput.addEventListener('input', () => {
    if (live) gsap.killTweensOf(hora);
    hora.livre = true;
    hora.alvo = horaInput.value / 100;
    pintaHora(hora.alvo, false);
});

// ---------- animações de rolagem ----------
if (live) {
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });
    if (lenis) lenis.on('scroll', ScrollTrigger.update);
    ScrollTrigger.addEventListener('refresh', () => { measure(); updateProgress(); });

    // Títulos: cada palavra sobe de dentro de uma máscara
    $$('[data-split]').forEach((el) => {
        const words = el.textContent.trim().split(/\s+/);
        el.textContent = '';
        const inner = words.map((w, i) => {
            const mask = document.createElement('span'); mask.className = 'mask';
            const s = document.createElement('span'); s.textContent = w;
            mask.append(s); el.append(mask, i < words.length - 1 ? ' ' : '');
            return s;
        });
        gsap.from(inner, { yPercent: 115, duration: 0.9, stagger: 0.045, ease: 'power4.out', scrollTrigger: { trigger: el, start: 'top 84%', once: true } });
    });

    // Abertura: o nome sobe enquanto o dia vai da manhã ao fim de tarde (a luz começa em `amanhece`)
    root.classList.add('andando');
    gsap.timeline({ delay: 0.15 })
        .fromTo('.hero-name .mask > span', { y: 0, yPercent: 118 }, { yPercent: 0, duration: 1.1, stagger: 0.1, ease: 'power4.out' })
        .fromTo('.hero-tag, .hero-actions, .hora', { opacity: 0 }, { opacity: 1, duration: 0.7, stagger: 0.08, ease: 'power2.out' }, 0.55);
    pintaHora(0, true);
    // O texto sai um pouco mais rápido que a foto
    gsap.to('.hero-base', { yPercent: -14, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

    // Parallax: cada peça anda em uma profundidade
    const depth = innerWidth < 900 ? 0.45 : 1;
    $$('[data-speed]').forEach((el) => {
        const s = Number(el.dataset.speed) * depth;
        gsap.fromTo(el, { y: () => s * innerHeight }, {
            y: () => -s * innerHeight, ease: 'none',
            scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true },
        });
    });
    $$('.retrato img, .foto img').forEach((el) => {
        gsap.fromTo(el, { yPercent: -4, scale: 1.1 }, {
            yPercent: 4, scale: 1.1, ease: 'none',
            scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
        });
    });

    // Galeria: as colunas chegam em alturas diferentes e param alinhadas
    const grade = $('#fotos');
    $$('li', grade).forEach((li, i) => {
        gsap.fromTo(li, { y: () => [30, 130, 70, 170][i % getComputedStyle(grade).gridTemplateColumns.split(' ').length] * depth }, {
            y: 0, ease: 'none',
            scrollTrigger: { trigger: grade, start: 'top bottom', end: 'top 22%', scrub: true, invalidateOnRefresh: true },
        });
    });

    // Retratos: inclinam de leve na direção do cursor
    if (fine) {
        const alvo = $('#retratos');
        const eixos = $$('.retrato', alvo).map((el, i) => ({
            k: i ? 9 : 5,
            x: gsap.quickTo(el, 'rotationX', { duration: 0.9, ease: 'power3.out' }),
            y: gsap.quickTo(el, 'rotationY', { duration: 0.9, ease: 'power3.out' }),
        }));
        $('#sobre').addEventListener('pointermove', (e) => {
            const b = alvo.getBoundingClientRect();
            const px = clamp((e.clientX - b.left - b.width / 2) / innerWidth, -0.6, 0.6);
            const py = clamp((e.clientY - b.top - b.height / 2) / innerHeight, -0.6, 0.6);
            eixos.forEach((q) => { q.y(px * q.k * 2); q.x(-py * q.k * 1.6); });
        });
    }

    // Marcas entram uma depois da outra
    gsap.from('.brand-grid img', { scale: 0.82, opacity: 0, duration: 0.6, stagger: 0.04, ease: 'power3.out', scrollTrigger: { trigger: '.brand-grid', start: 'top 86%', once: true } });

    // Números contam quando aparecem
    $$('[data-count]').forEach((el) => {
        const end = Number(el.dataset.count);
        const dec = Number(el.dataset.dec || 0);
        const o = { v: 0 };
        const write = () => { el.textContent = o.v.toFixed(dec).replace('.', ','); };
        gsap.to(o, { v: end, duration: 1.4, ease: 'power3.out', onUpdate: write, onStart: write, scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
    });

}

// ---------- faixa de palavras ----------
const rows = $$('.ticker-row').map((el) => {
    const base = Array.from(el.children);
    return { el, base, dir: Number(el.dataset.dir), x: 0, w: 0, skew: 0 };
});
function fillTicker() {
    rows.forEach((r) => {
        while (r.el.children.length > r.base.length) r.el.lastChild.remove();
        r.w = r.el.scrollWidth;
        const copies = Math.ceil(innerWidth / Math.max(r.w, 1)) + 2;
        for (let i = 0; i < copies; i++) r.base.forEach((n) => r.el.append(n.cloneNode(true)));
    });
}
if (live) {
    fillTicker();
    document.fonts.ready.then(() => { fillTicker(); ScrollTrigger.refresh(); });
    addEventListener('resize', fillTicker);
}
function updateTicker(dt) {
    rows.forEach((r) => {
        r.x += r.dir * (46 + Math.min(Math.abs(velocity), 90) * 14) * dt;
        r.x = -((((-r.x) % r.w) + r.w) % r.w);
        r.skew = damp(r.skew, clamp(velocity * -0.16, -9, 9), 6, dt);
        r.el.style.transform = `translate3d(${r.x.toFixed(2)}px,0,0) skewX(${r.skew.toFixed(2)}deg)`;
    });
}

// ---------- palco 3D ----------
const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
if (fine) addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = (e.clientY / innerHeight) * 2 - 1;
}, { passive: true });

async function initStage() {
    const THREE = await import(THREE_URL);
    const canvas = $('#stage');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));

    const CAM_Z = 10;
    const FOV = 35;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
    camera.position.z = CAM_Z;
    const worldH = 2 * CAM_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    let vw = 1;
    let vh = 1;
    const resize = () => {
        vw = canvas.clientWidth; vh = canvas.clientHeight;
        renderer.setSize(vw, vh, false);
        camera.aspect = vw / vh;
        camera.updateProjectionMatrix();
    };
    resize();
    addEventListener('resize', resize);

    // Computador fraco: se a lentidão persiste, a cena é desenhada um pouco menor (o texto continua nítido)
    let escala = renderer.getPixelRatio();
    const piso = Math.max(0.75, escala * 0.55);
    let quadros = [];
    let lentas = 0;
    const cuidaDoRitmo = (ms) => {
        if (document.hidden || ms > 120) { quadros = []; return; }
        quadros.push(ms);
        if (quadros.length < 60) return;
        const tipico = quadros.sort((a, b) => a - b)[30];
        quadros = [];
        lentas = tipico > 21 ? lentas + 1 : 0;
        if (lentas < 2 || escala <= piso) return;
        lentas = 0;
        escala = Math.max(piso, escala * 0.85);
        renderer.setPixelRatio(escala);
        resize();
    };

    const uLight = { value: new THREE.Vector3(...targetTemp) };
    const uVel = { value: 0 };

    scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-3, 5, 6); scene.add(key);
    const rimLight = new THREE.DirectionalLight(0xff9a62, 2.4); rimLight.position.set(5, -2, 2); scene.add(rimLight);

    const metal = new THREE.MeshStandardMaterial({ color: 0x17101c, roughness: 0.36, metalness: 0.45 });
    const copper = new THREE.MeshStandardMaterial({ color: 0xd9763f, roughness: 0.3, metalness: 0.55 });
    const NORMAL_VERT = 'varying vec3 vN; void main(){ vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

    // Ring light: corpo fosco, difusor aceso, haste e brilho em volta. Diâmetro externo = 4,4
    function makeRing() {
        const g = new THREE.Group();
        const uOn = { value: 0 };
        const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
        const glow = add(new THREE.PlaneGeometry(9, 9), new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uLight, uOn },
            vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: 'varying vec2 vP; uniform vec3 uLight; uniform float uOn; void main(){ float r = length(vP); float d = abs(r - 2.0); float a = exp(-d * 1.5) * 0.42 + exp(-d * 6.0) * 0.4; a *= smoothstep(4.5, 3.0, r); gl_FragColor = vec4(uLight, a * uOn); }',
        }), 0, 0, -0.45);
        glow.renderOrder = -1;
        add(new THREE.TorusGeometry(2, 0.2, 32, 180), metal);
        add(new THREE.TorusGeometry(2.205, 0.018, 12, 180), copper, 0, 0, 0.02);
        add(new THREE.TorusGeometry(2, 0.14, 32, 180), new THREE.ShaderMaterial({
            uniforms: { uLight, uOn }, vertexShader: NORMAL_VERT,
            fragmentShader: 'varying vec3 vN; uniform vec3 uLight; uniform float uOn; void main(){ float f = abs(normalize(vN).z); vec3 off = vec3(0.30, 0.27, 0.31) * (0.35 + 0.65 * f); vec3 on = mix(uLight * 0.93, vec3(1.0), pow(f, 2.2) * 0.8); gl_FragColor = vec4(mix(off, on, uOn), 1.0); }',
        }), 0, 0, 0.115);
        add(new THREE.CylinderGeometry(0.1, 0.12, 0.34, 32), metal, 0, -2.32, 0);
        const knob = add(new THREE.CylinderGeometry(0.13, 0.13, 0.42, 32), copper, 0, -2.52, 0); knob.rotation.z = Math.PI / 2;
        add(new THREE.CylinderGeometry(0.05, 0.05, 9, 24), metal, 0, -7.1, 0);
        return { g, uOn };
    }

    // Ring light do contato
    const ring = makeRing();
    scene.add(ring.g);

    // Abertura: um retângulo do tamanho da tela com a foto, a parede e a luz do sol
    const heroFoto = $('#hero-foto');
    const heroBase = $('.hero-base'), heroTexto = $('.hero-texto');
    const emPe = matchMedia('(max-aspect-ratio: 9/10)');
    const PROPORCAO = 1350 / 2400;
    // Textura fina do reboco da parede, desenhada uma vez só
    function reboco() {
        const N = 256, px = new Uint8Array(N * N * 4);
        const camada = (n) => {
            const grade = Float32Array.from({ length: n * n }, Math.random);
            return (x, y) => {
                const u = (x / N) * n, v = (y / N) * n, i = Math.floor(u), j = Math.floor(v);
                const a = smooth(0, 1, u - i), b = smooth(0, 1, v - j), k = (i + 1) % n, l = (j + 1) % n;
                return (grade[j * n + i] * (1 - a) + grade[j * n + k] * a) * (1 - b) + (grade[l * n + i] * (1 - a) + grade[l * n + k] * a) * b;
            };
        };
        const fina = camada(230), larga = camada(59);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) px.fill((fina(x, y) + larga(x, y)) * 127.5, (y * N + x) * 4, (y * N + x) * 4 + 4);
        const t = new THREE.DataTexture(px, N, N);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.minFilter = t.magFilter = THREE.LinearFilter;
        t.needsUpdate = true;
        return t;
    }
    const luzU = {
        uFoto: { value: null }, uMapa: { value: null }, uF1: { value: null }, uF2: { value: null }, uF3: { value: null },
        uTam: { value: new THREE.Vector2(1, 1) }, uPont: { value: new THREE.Vector2() },
        uPainel: { value: new THREE.Vector4() }, uCorte: { value: new THREE.Vector4() },
        uHora: { value: 0 }, uTempo: { value: 0 }, uEmPe: { value: 0 }, uSobe: { value: 0 }, uLod: { value: 0 },
        uJanela: { value: new THREE.Vector4() }, uQueda: { value: new THREE.Vector2(0.5, 0.8) }, uRosto: { value: null }, uParede: { value: null }, uReboco: { value: reboco() },
    };
    const telaCheia = new THREE.PlaneGeometry(2, 2);
    const desenho = (fragmentShader) => {
        const m = new THREE.Mesh(telaCheia, new THREE.ShaderMaterial({ uniforms: luzU, depthTest: false, depthWrite: false, vertexShader: SOL_VERT, fragmentShader }));
        m.frustumCulled = false;
        return m;
    };
    // Cada desenho reduzido vai para uma imagem própria, que a abertura lê no fim
    const reduzido = (frag, uniforme) => {
        const cena = new THREE.Scene();
        cena.add(desenho(frag));
        const alvo = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
        uniforme.value = alvo.texture;
        return { cena, desenha: (w, h) => {
            if (alvo.width !== w || alvo.height !== h) alvo.setSize(w, h);
            renderer.setRenderTarget(alvo);
            renderer.render(cena, camera);
            renderer.setRenderTarget(null);
        } };
    };
    const rosto = reduzido(ROSTO_FRAG, luzU.uRosto);
    const parede = reduzido(PAREDE_FRAG, luzU.uParede);
    const luz = desenho(LUZ_FRAG);
    luz.renderOrder = -10;
    luz.visible = false;
    scene.add(luz);
    const textura = async (alvo, path) => {
        const tex = new THREE.Texture(await loadImage(path));
        tex.flipY = false; tex.needsUpdate = true;
        renderer.initTexture(tex);
        alvo.value = tex;
    };
    // Folhas no canto esquerdo. x e tam em "lados" (ver poeFolhas); y em alturas
    // de tela a partir do topo ou, em pé, em "lados" a partir do começo do texto; giro em graus
    // (0 = ponta para cima, -90 = para a direita); prof = quanto acompanha o mouse;
    // foco e turva = desfoque; frente = qual folha joga sombra nela; alcance e abaixo = quanto ela
    // avança para a direita e para baixo: se fosse passar por trás do texto, recua para a borda ou sobe.
    const FOLHAS = {
        deitado: [
            { x: -0.15, y: 0.80, giro: -58, tam: 0.40, inclina: [-0.25, 0.35], forma: [0.7, 0.7, 0.12, 4], qual: 1, foco: 0.05, turva: 0.8, luz: 0.7, tom: [0.85, 0.8, 0.75], prof: 0.25, alcance: 0.38, frente: 1 },
            { x: -0.05, y: 1.05, giro: -23, tam: 0.50, inclina: [-0.35, 0.20], forma: [0.6, 0.55, 0.10, 0], qual: 0, foco: 0, turva: 0, luz: 1, tom: [1.0, 0.9, 0.75], prof: 0.6, alcance: 0.365 },
            { x: -0.07, y: 0.37, giro: -82, tam: 0.46, inclina: [-0.15, -0.35], forma: [0.75, 0.8, 0.2, 2], qual: 1, foco: 0, turva: 0, luz: 1, tom: [1.15, 1.0, 0.75], prof: 0.75, abaixo: 0.06, espelho: -1, frente: 3 },
            { x: -0.12, y: -0.04, giro: -138, tam: 0.47, inclina: [0.35, 0.25], forma: [0.6, 0.6, 0.1, 5], qual: 0, foco: 0.13, turva: 2.4, luz: 0.55, tom: [0.8, 0.8, 0.8], prof: 1.4, alcance: 0.4 },
        ],
        emPe: [
            { x: -0.13, y: -0.55, giro: -66, tam: 0.31, inclina: [-0.2, -0.3], forma: [0.75, 0.8, 0.2, 2], qual: 1, foco: 0.05, turva: 0.7, luz: 0.7, tom: [0.85, 0.8, 0.75], prof: 0.35, espelho: -1, frente: 1 },
            { x: -0.08, y: -0.25, giro: -38, tam: 0.42, inclina: [-0.3, 0.25], forma: [0.65, 0.6, 0.12, 0], qual: 0, foco: 0, turva: 0, luz: 1, tom: [1.05, 0.95, 0.75], prof: 0.8 },
        ],
    };
    const folhaMapas = { uCor: { value: null }, uRelevo: { value: null }, uBorda: { value: null }, uRajada: { value: 0 }, uPont: luzU.uPont, uHora: luzU.uHora, uTempo: luzU.uTempo };
    const folhaGeo = new THREE.PlaneGeometry(1.32, 1.32, 26, 30).translate(0, 0.4, 0);
    const chegada = { v: 0 };
    const folhasG = new THREE.Group();
    scene.add(folhasG);
    const criaFolhas = (lista) => lista.map((o, i) => {
        const u = { ...folhaMapas, uForma: { value: new THREE.Vector4(...o.forma) }, uQual: { value: o.qual }, uEspelho: { value: o.espelho || 1 }, uTurva: { value: o.turva }, uLuz: { value: o.luz }, uTom: { value: new THREE.Vector3(...o.tom) }, uFrente: { value: new THREE.Matrix4() }, uFrenteTipo: { value: new THREE.Vector2(o.frente === undefined ? 0 : lista[o.frente].qual, o.frente === undefined ? 0 : lista[o.frente].espelho || 1) } };
        const folha = new THREE.Mesh(folhaGeo, new THREE.ShaderMaterial({ uniforms: { ...u, uFoco: { value: o.foco }, uAltura: { value: 0 } }, vertexShader: FOLHA_VERT, fragmentShader: FOLHA_FRAG, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false }));
        const sombra = new THREE.Mesh(folhaGeo, new THREE.ShaderMaterial({ uniforms: { ...u, uFoco: { value: 0.3 }, uAltura: { value: 0.75 } }, vertexShader: FOLHA_VERT, fragmentShader: SOMBRA_FRAG, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor }));
        folha.frustumCulled = sombra.frustumCulled = false;
        folha.renderOrder = -9 + i; sombra.renderOrder = 1;
        folha.visible = sombra.visible = false;
        folhasG.add(folha); parede.cena.add(sombra);
        return { o, folha, sombra };
    });
    const folhagem = { deitado: criaFolhas(FOLHAS.deitado), emPe: criaFolhas(FOLHAS.emPe) };
    let folhasProntas = false;
    function poeFolhas(topo, margem, texto) {
        const empe = emPe.matches, wpp = worldH / vh;
        // "lado": deitado, a altura da tela, menor quando sobra pouca margem à esquerda do texto; em pé, a largura (com teto no tablet, para não encostar no rosto)
        const lado = empe ? Math.min(vw, vh * 0.62) : vh * clamp(margem / (vh * 0.36), 0.7, 1);
        for (const [modo, lista] of Object.entries(folhagem)) lista.forEach(({ o, folha, sombra }, i) => {
            folha.visible = sombra.visible = folhasProntas && (modo === 'emPe') === empe;
            if (!folha.visible) return;
            const e = smooth(i * 0.12, i * 0.12 + 0.6, chegada.v);
            const x = o.alcance ? Math.min(o.x * lado, margem - 12 - 16 * o.prof - o.alcance * lado) : o.x * lado;
            const px = x - pointer.sx * o.prof * 16 - (1 - e) * lado * 0.5;
            const py = (empe ? texto + o.y * lado : o.abaixo ? Math.min(o.y * vh, texto - 8 - o.abaixo * lado) : o.y * vh) + topo * (1 + o.prof * 0.16) - pointer.sy * o.prof * 12;
            folha.position.set((px - vw / 2) * wpp, -(py - vh / 2) * wpp, 0);
            folha.rotation.set(o.inclina[0] + pointer.sy * 0.05, o.inclina[1] + pointer.sx * 0.08, THREE.MathUtils.degToRad(o.giro) + (1 - e) * 0.7);
            folha.scale.setScalar(o.tam * lado * wpp);
            sombra.position.copy(folha.position); sombra.rotation.copy(folha.rotation); sombra.scale.copy(folha.scale);
            folha.updateMatrixWorld();
        });
        folhagem[empe ? 'emPe' : 'deitado'].forEach(({ o, folha }, _, lista) => { if (o.frente !== undefined) folha.material.uniforms.uFrente.value.copy(lista[o.frente].folha.matrixWorld).invert(); });
    }
    const fotoCerta = ($('img', heroFoto).currentSrc || '').includes('hero-m') ? 'images/abertura/hero-m.webp' : 'images/abertura/hero.webp';
    let luzPronta = false;
    Promise.all([
        textura(luzU.uFoto, fotoCerta), textura(luzU.uMapa, 'images/abertura/hero-mapa.webp'),
        textura(luzU.uF1, 'images/abertura/folhas.webp'), textura(luzU.uF2, 'images/abertura/folhas2.webp'), textura(luzU.uF3, 'images/abertura/folha-rosto.webp'),
        Promise.all([textura(folhaMapas.uCor, 'images/abertura/monstera-cor.webp'), textura(folhaMapas.uRelevo, 'images/abertura/monstera-relevo.webp'), textura(folhaMapas.uBorda, 'images/abertura/monstera-borda.webp')])
            .then(() => { folhasProntas = true; }).catch((err) => console.warn('[folhas]', err)),
    ]).then(() => { luzPronta = true; }).catch((err) => console.warn('[abertura] fica a foto comum:', err)).finally(() => {
        requestAnimationFrame(() => requestAnimationFrame(() => {
            root.classList.add('pronto');
            gsap.to(chegada, { v: 1, duration: 2.4, delay: 0.2, ease: 'power2.out' });
            // Amanhece: a luz atravessa o rosto e para no fim de tarde. Mexeu no sol, a animação solta.
            if (!hora.livre) gsap.to(hora, { v: HORA_INICIAL, duration: 3, delay: 0.5, ease: 'power2.inOut', onUpdate: () => pintaHora(hora.v, true) });
        }));
    });

    // Carrossel de vídeos em volta da ring light
    const R = 2.2, W = 2, H = 2.5, STEP = (Math.PI * 2) / VIDEOS.length;
    const reelG = new THREE.Group();
    const drum = new THREE.Group();
    const halo = makeRing();
    halo.g.scale.setScalar(0.87);
    halo.uOn.value = 1;
    reelG.add(halo.g, drum);
    scene.add(reelG);
    const panelGeo = new THREE.PlaneGeometry(W, H, 40, 1);
    const panels = VIDEOS.map((_, i) => {
        const u = { uMap: { value: null }, uFocus: { value: i ? 0 : 1 }, uVel, uLight, uR: { value: R } };
        const mesh = new THREE.Mesh(panelGeo, new THREE.ShaderMaterial({
            transparent: true, side: THREE.DoubleSide, uniforms: u,
            vertexShader: `varying vec2 vUv; uniform float uR; uniform float uVel;
                void main(){ vUv = uv; float a = position.x / uR; float b = sin(uv.x * 3.14159);
                    vec3 p = vec3(sin(a) * uR, position.y * (1.0 + b * abs(uVel) * 0.10), cos(a) * uR + b * abs(uVel) * 0.55);
                    p.x += (uv.y - 0.5) * uVel * 0.35;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
            fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform float uFocus; uniform vec3 uLight;
                void main(){
                    vec2 size = vec2(${W.toFixed(1)}, ${H.toFixed(1)});
                    float rad = 0.12;
                    vec2 q = abs((vUv - 0.5) * size) - size * 0.5 + rad;
                    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rad;
                    float a = 1.0 - smoothstep(-0.006, 0.006, d);
                    if (a < 0.01) discard;
                    vec2 uv = gl_FrontFacing ? vUv : vec2(1.0 - vUv.x, vUv.y);
                    vec3 c = texture2D(uMap, uv).rgb;
                    float grey = dot(c, vec3(0.299, 0.587, 0.114));
                    vec3 far = mix(vec3(grey), c, 0.6) * vec3(0.42, 0.36, 0.50);
                    c = mix(gl_FrontFacing ? far : far * 0.45, c, uFocus);
                    c += uLight * smoothstep(-0.028, -0.004, d) * uFocus * 0.75;
                    gl_FragColor = vec4(c, a); }`,
        }));
        const arm = new THREE.Group();
        arm.rotation.y = i * STEP;
        arm.add(mesh);
        drum.add(arm);
        loadImage(`posters/video${i + 1}.webp`).then((img) => {
            const t = new THREE.Texture(img); t.needsUpdate = true;
            renderer.initTexture(t);
            if (!u.uMap.value) u.uMap.value = t;
        }).catch(() => {});
        return { u, video: null, playing: false, pedido: false };
    });
    // Prepara os materiais já na abertura, em segundo plano: sem isso, a primeira aparição do carrossel prende a rolagem
    renderer.compileAsync(scene, camera).catch(() => {});

    // Os vídeos pesam 10 MB: nenhum é baixado na abertura. Perto da seção vem o da frente e depois os
    // vizinhos, um por vez; até o primeiro quadro, o painel mostra a capa. Com "economia de dados"
    // ligada ficam só as capas.
    const economia = !!(navigator.connection && navigator.connection.saveData);
    let baixando = 0;
    let daVez = -1;
    let parado = 0;
    async function carregaVideo(i) {
        const pn = panels[i];
        pn.pedido = true;
        baixando++;
        const v = document.createElement('video');
        v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
        v.src = `assets/videos/video${i + 1}.mp4`;
        // A capa só sai quando o primeiro quadro do vídeo já existe (senão o painel fica preto)
        const firstFrame = new Promise((ok) => {
            if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(ok);
            else v.addEventListener('timeupdate', ok, { once: true });
        });
        firstFrame.then(() => {
            const t = new THREE.VideoTexture(v);
            t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
            t.needsUpdate = true;
            renderer.initTexture(t);
            pn.u.uMap.value = t;
            if (!pn.playing) v.pause();
        });
        pn.video = v;
        await v.play().catch(() => {});
        await Promise.race([firstFrame, new Promise((ok) => setTimeout(ok, 4000))]);
        baixando--;
    }
    function cuidaDosVideos(frente, dt) {
        parado = frente === daVez ? parado + dt : 0;
        daVez = frente;
        if (economia || parado < 0.2) return; // passou direto por este vídeo: não baixa
        const falta = [frente, frente + 1, frente - 1].find((i) => panels[i] && !panels[i].pedido);
        if (falta !== undefined && (!baixando || falta === frente)) carregaVideo(falta);
    }

    const heroEl = $('#inicio'), contactEl = $('#contato');
    const reelA = $('#reel-anchor'), contactA = $('#contact-anchor');
    let rot = 0;
    let idle = 0;
    let drawn = false;

    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); root.classList.remove('viva'); root.classList.add('static'); ScrollTrigger.refresh(); });

    return function render(time, dt, ms) {
        cuidaDoRitmo(ms);
        const wpp = worldH / vh;
        const place = (el) => {
            const b = el.getBoundingClientRect();
            return { x: (b.left + b.width / 2 - vw / 2) * wpp, y: -(b.top + b.height / 2 - vh / 2) * wpp, w: b.width * wpp, h: b.height * wpp };
        };
        const hr = heroEl.getBoundingClientRect(), rr = reel.getBoundingClientRect(), cr = contactEl.getBoundingClientRect();
        const heroOn = hr.bottom > 0, reelOn = rr.top < vh && rr.bottom > 0, contactOn = cr.top < vh && cr.bottom > 0;

        // folga de meia tela antes e depois da seção, para o vídeo já estar rodando quando ela aparece
        if (scrollY > vh * 0.2 && rr.top < vh * 1.5 && rr.bottom > -vh * 0.5) {
            cuidaDosVideos(Math.round(clamp(-rr.top / (rr.height - innerHeight)) * (VIDEOS.length - 1)), dt);
        }

        const lv = uLight.value;
        lv.set(damp(lv.x, targetTemp[0], 5, dt), damp(lv.y, targetTemp[1], 5, dt), damp(lv.z, targetTemp[2], 5, dt));
        pointer.sx = damp(pointer.sx, pointer.x, 5, dt);
        pointer.sy = damp(pointer.sy, pointer.y, 5, dt);
        const sway = fine ? 0 : Math.sin(time * 0.6) * 0.09;

        ring.g.visible = contactOn;
        reelG.visible = reelOn;
        luz.visible = folhasG.visible = heroOn && luzPronta;
        if (hora.livre) hora.v = damp(hora.v, hora.alvo, 6, dt);
        if (heroOn) {
            const b = heroFoto.getBoundingClientRect(), p = clamp(-hr.top / vh);
            // A foto sobe mais devagar que a página, aproxima um pouco e o sol se põe
            const sobe = p * vh * 0.35, k = 1 + p * 0.09;
            const cx = b.left + b.width / 2, cy = b.top - hr.top - sobe + b.height / 2;
            const ar = b.width / b.height, sw = ar > PROPORCAO ? 1 : ar / PROPORCAO, sh = ar > PROPORCAO ? PROPORCAO / ar : 1;
            luzU.uTam.value.set(vw, vh);
            luzU.uPainel.value.set(cx - (b.width * k) / 2, cy - (b.height * k) / 2, b.width * k, b.height * k);
            luzU.uCorte.value.set((1 - sw) * 0.5, (1 - sh) * 0.56, sw, sh);
            luzU.uPont.value.set(pointer.sx + Math.sin(time * 0.5) * (fine ? 0.12 : 0.5), pointer.sy + Math.cos(time * 0.37) * (fine ? 0.08 : 0.3));
            luzU.uHora.value = hora.v + (1 - hora.v) * smooth(0.12, 0.85, p) * 0.95;
            luzU.uTempo.value = time % 600;
            luzU.uEmPe.value = emPe.matches ? 1 : 0;
            if (emPe.matches) { // a foto se dissolve na parede bem onde o texto começa
                const texto = heroBase.offsetTop + heroTexto.offsetTop, fim = b.top - hr.top + b.height;
                luzU.uQueda.value.set((texto - vh * 0.1) / vh, Math.min(fim - 6, texto + vh * 0.14) / vh);
            }
            luzU.uSobe.value = sobe;
            // trecho da foto que aparece, com folga para o deslocamento
            luzU.uJanela.value.set((1 - sw) * 0.5 - 0.02, (1 - sh) * 0.56 - 0.02, sw + 0.04, sh + 0.04);
            luzU.uLod.value = Math.max(0, Math.log2((sh * luzU.uFoto.value?.image.naturalHeight || 1) / (b.height * k * escala)) - 0.25);
        } else if (contactOn) {
            const a = place(contactA);
            ring.g.position.set(a.x, a.y, 0);
            ring.g.scale.setScalar(a.w / 4.4);
            ring.g.rotation.set(pointer.sy * 0.12, pointer.sx * 0.22 + sway, 0);
            ring.uOn.value = smooth(0.5, 0.85, (vh - cr.top) / vh);
        }

        if (reelOn) {
            const a = place(reelA), s = a.h / H;
            const p = clamp(-rr.top / (rr.height - innerHeight)) * (VIDEOS.length - 1);
            const f = Math.floor(p), idx = f + smooth(0.18, 0.82, p - f);
            const enter = clamp(1 - rr.top / vh);
            // Parou de rolar: o carrossel assenta no vídeo mais próximo (a rolagem da página não é mexida)
            idle = Math.abs(velocity) < 0.4 ? idle + dt : 0;
            const target = (idle > 0.16 ? Math.round(p) : idx) * STEP + (1 - enter) * -1.5;
            const prev = rot;
            rot = damp(rot, target, 7, dt);
            uVel.value = damp(uVel.value, clamp(((rot - prev) / Math.max(dt, 0.001)) * 0.32, -1, 1), 8, dt);
            drum.rotation.y = -rot;
            reelG.position.set(a.x, a.y, -R * s);
            reelG.scale.setScalar(s);
            reelG.rotation.set(0.03 + pointer.sy * 0.05, pointer.sx * 0.09 + sway * 0.6, 0);
            panels.forEach((pn, i) => {
                const near = Math.cos(i * STEP - rot);
                pn.u.uFocus.value = smooth(0.5, 0.97, near);
                const want = near > 0.55 && !document.hidden;
                if (pn.video && want !== pn.playing) {
                    pn.playing = want;
                    if (want) pn.video.play().catch(() => { pn.playing = false; }); else pn.video.pause();
                }
            });
            setActive(clamp(Math.round(idx), 0, VIDEOS.length - 1));
        } else {
            panels.forEach((pn) => { if (pn.playing) { pn.playing = false; pn.video.pause(); } });
        }

        if (luz.visible) {
            folhaMapas.uRajada.value = damp(folhaMapas.uRajada.value, clamp(velocity * 0.012, -0.35, 0.35), 5, dt);
            poeFolhas(hr.top, heroBase.offsetLeft, heroBase.offsetTop + heroTexto.offsetTop);
            const alto = Math.round(vh / 4), largo = Math.round(vw / 4);
            parede.desenha(largo, alto);
            const lado = Math.round(clamp(luzU.uPainel.value.z * escala * 0.42, 256, 560));
            rosto.desenha(lado, Math.round((lado * luzU.uPainel.value.w) / luzU.uPainel.value.z));
        }
        if (heroOn || reelOn || contactOn) { renderer.render(scene, camera); drawn = true; }
        else if (drawn) { renderer.clear(); drawn = false; }
    };
}

if (live) {
    let render = null;
    initStage().then((r) => { render = r; }).catch((err) => {
        console.error('[3D] desativado:', err);
        root.classList.remove('viva');
        root.classList.add('static');
        ScrollTrigger.refresh();
    });
    gsap.ticker.lagSmoothing(0);
    gsap.ticker.add((time, ms) => {
        const dt = Math.min(ms / 1000, 0.05);
        if (lenis) lenis.raf(time * 1000);
        if (scrollY !== lastY || velocity) {
            velocity = damp(velocity, scrollY - lastY, 12, dt);
            if (Math.abs(velocity) < 0.02) velocity = 0;
            lastY = scrollY;
            updateProgress();
        }
        updateTicker(dt);
        if (render) render(time, dt, ms);
    });
}

// ---------- cópia para abrir sem internet ----------
// register() recebe o endereço de um script: a CSP exige que ele passe por uma política (Trusted Types),
// e esta só aceita o nosso sw.js.
const SW_URL = './sw.js';
function swScriptUrl() {
    if (!window.trustedTypes || !window.trustedTypes.createPolicy) return SW_URL;
    return window.trustedTypes.createPolicy('sw-url', {
        createScriptURL: (url) => {
            if (url !== SW_URL) throw new TypeError('URL de Service Worker não permitida');
            return url;
        },
    }).createScriptURL(SW_URL);
}
if ('serviceWorker' in navigator) {
    addEventListener('load', () => {
        try { navigator.serviceWorker.register(swScriptUrl()).catch(() => {}); }
        catch (err) { console.error('[service worker] registro bloqueado:', err); }
    });
}
