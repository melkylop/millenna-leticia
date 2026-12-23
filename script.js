// ============================================
// Millenna Letícia — Script Principal
// ============================================
// Carregado com `defer` (depois do HTML e do GSAP, antes do DOMContentLoaded).
// Regra de ouro: o site precisa funcionar sem GSAP. Tudo que depende dele fica isolado em
// initAnimations(); se o GSAP não carregar (ou algo lançar erro), a classe `no-gsap` no <html>
// desliga o preloader e os estados iniciais "escondidos" do CSS, e o conteúdo aparece normalmente.

(() => {
    "use strict";

    const root = document.documentElement;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    const saveData = !!(navigator.connection && navigator.connection.saveData);

    // Ponto de quebra do menu hambúrguer (igual ao @media (max-width: 960px) do CSS)
    const mobileNav = window.matchMedia("(max-width: 960px)");

    // ---------- RODAPÉ: ANO ATUAL ----------
    function initYear() {
        const el = document.getElementById("year");
        if (el) el.textContent = String(new Date().getFullYear());
    }

    // ---------- MENU MOBILE (acessível: Esc, trava de scroll, foco preso) ----------
    function initMenu() {
        const toggle = document.getElementById("menu-toggle");
        const links = document.getElementById("nav-links");
        if (!toggle || !links) return;

        const isOpen = () => links.classList.contains("active");

        function setMenu(open, returnFocus) {
            links.classList.toggle("active", open);
            document.body.classList.toggle("menu-open", open);
            toggle.setAttribute("aria-expanded", String(open));
            toggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
            if (!open && returnFocus) toggle.focus();
        }

        toggle.addEventListener("click", () => setMenu(!isOpen(), false));

        links.querySelectorAll("a").forEach((link) => {
            link.addEventListener("click", () => setMenu(false, false));
        });

        document.addEventListener("keydown", (e) => {
            if (!isOpen()) return;

            if (e.key === "Escape") {
                setMenu(false, true);
                return;
            }

            // Mantém o foco do teclado dentro do menu enquanto ele estiver aberto
            if (e.key === "Tab") {
                const focusables = [toggle, ...links.querySelectorAll("a")];
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                }
            }
        });

        // Girou o celular / redimensionou para desktop com o menu aberto: fecha e destrava o scroll
        const onBreakpoint = () => {
            if (!mobileNav.matches && isOpen()) setMenu(false, false);
        };
        if (mobileNav.addEventListener) mobileNav.addEventListener("change", onBreakpoint);
        else mobileNav.addListener(onBreakpoint);
    }

    // ---------- NAVBAR: estado "scrolled" ----------
    function initNavbar() {
        const navbar = document.getElementById("navbar");
        if (!navbar) return;

        let ticking = false;
        const update = () => {
            navbar.classList.toggle("scrolled", window.scrollY > 80);
            ticking = false;
        };

        window.addEventListener("scroll", () => {
            if (!ticking) {
                ticking = true;
                requestAnimationFrame(update);
            }
        }, { passive: true });

        update();
    }

    // ---------- NAVBAR: link da seção atual (aria-current) ----------
    function initActiveNav() {
        if (!("IntersectionObserver" in window)) return;

        const linkById = {};
        document.querySelectorAll("#nav-links a[href^='#']").forEach((a) => {
            linkById[a.getAttribute("href").slice(1)] = a;
        });

        // #brands não tem link no menu: ao passar por ela, nenhum item fica marcado
        const sectionIds = ["hero", "about", "services", "fotos", "brands", "social", "contact"];
        const sections = sectionIds.map((id) => document.getElementById(id)).filter(Boolean);

        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                Object.values(linkById).forEach((a) => a.removeAttribute("aria-current"));
                const link = linkById[entry.target.id];
                if (link) link.setAttribute("aria-current", "true");
            });
        }, { rootMargin: "-45% 0px -50% 0px" }); // seção que cruza o meio da tela

        sections.forEach((s) => observer.observe(s));
    }

    // ---------- VÍDEOS: carregamento sob demanda ----------
    // Só baixam/tocam quando entram na viewport. Com "reduzir movimento" ou "economia de dados"
    // ativos, ficam apenas com o poster (nenhum byte de vídeo é baixado).
    function initVideos() {
        const videos = Array.from(document.querySelectorAll("video[data-src]"));
        if (!videos.length || reduceMotion || saveData) return;

        const visible = new Set();
        const play = (video) => {
            if (!video.src) video.src = video.dataset.src;
            const p = video.play();
            if (p && p.catch) p.catch(() => {});
        };

        if (!("IntersectionObserver" in window)) {
            videos.forEach(play);
            return;
        }

        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                const video = entry.target;
                if (entry.isIntersecting) {
                    visible.add(video);
                    if (!document.hidden) play(video);
                } else {
                    visible.delete(video);
                    if (video.src) video.pause();
                }
            });
        }, { rootMargin: "200px 0px", threshold: 0.1 });

        videos.forEach((v) => observer.observe(v));

        // Aba em segundo plano: pausa tudo e retoma só o que está visível
        document.addEventListener("visibilitychange", () => {
            visible.forEach((video) => {
                if (document.hidden) video.pause();
                else play(video);
            });
        });
    }

    // ---------- FALLBACK PARA FOTOS AUSENTES ----------
    // Se a foto (assets/images/fotos/fotoN.jpg) não existir, esconde a <img> quebrada
    // e mantém o placeholder estético do card.
    function initPhotoFallback() {
        document.querySelectorAll(".photo-card-media img").forEach((img) => {
            const hide = () => { img.style.display = "none"; };
            img.addEventListener("error", hide);
            if (img.complete && img.naturalWidth === 0) hide();
        });
    }

    // ---------- CARROSSEL DE VÍDEOS (mobile): pontos indicando a posição ----------
    function initCarouselDots() {
        const grid = document.getElementById("community-grid");
        const cards = grid ? grid.querySelectorAll(".migs-card") : [];
        if (!grid || !cards.length) return;

        const dots = document.createElement("div");
        dots.className = "carousel-dots";
        dots.setAttribute("aria-hidden", "true"); // decorativo: o carrossel já é rolável por teclado/toque
        cards.forEach(() => dots.appendChild(document.createElement("span")));
        grid.insertAdjacentElement("afterend", dots);

        let ticking = false;
        const update = () => {
            ticking = false;
            const max = grid.scrollWidth - grid.clientWidth;
            const active = max > 0 ? Math.round((grid.scrollLeft / max) * (dots.children.length - 1)) : 0;
            Array.from(dots.children).forEach((dot, i) => dot.classList.toggle("is-active", i === active));
        };
        grid.addEventListener("scroll", () => {
            if (!ticking) {
                ticking = true;
                requestAnimationFrame(update);
            }
        }, { passive: true });
        update();
    }

    // ============================================
    // ANIMAÇÕES (GSAP) — isoladas para o site resistir à falta do GSAP
    // ============================================
    function initAnimations() {
        gsap.registerPlugin(ScrollTrigger);
        ScrollTrigger.config({ ignoreMobileResize: true });

        initIntro();
        initCursor();
        if (reduceMotion) return; // sem movimento decorativo: conteúdo permanece estático e visível

        initParticles();
        initParallax();
        initReveals();
        initMagnetic();
    }

    // ---------- PRELOADER + ENTRADA DO HERO ----------
    // Curto (~1s) e exibido uma vez por sessão: um preloader longo atrasa o LCP e cansa o visitante.
    function initIntro() {
        const preloader = document.getElementById("preloader");
        const heroTargets = ["#hero-subtitle", "#hero-title", "#hero-tagline", "#hero-cta"];

        const showHero = (instant) => {
            if (instant) {
                gsap.set(heroTargets, { opacity: 1, y: 0 });
                gsap.set("#scroll-indicator", { opacity: 0.6 });
                return;
            }
            gsap.set(heroTargets, { y: 30 });
            gsap.timeline({ defaults: { ease: "power3.out" } })
                .to("#hero-subtitle", { opacity: 1, y: 0, duration: 0.7 })
                .to("#hero-title", { opacity: 1, y: 0, duration: 0.9 }, "-=0.45")
                .to("#hero-tagline", { opacity: 1, y: 0, duration: 0.7 }, "-=0.55")
                .to("#hero-cta", { opacity: 1, y: 0, duration: 0.7 }, "-=0.45")
                .to("#scroll-indicator", { opacity: 0.6, duration: 0.7 }, "-=0.3");
        };

        let seen = false;
        try { seen = sessionStorage.getItem("ml-intro") === "1"; } catch (e) { /* storage bloqueado */ }

        if (!preloader || reduceMotion || seen) {
            if (preloader) preloader.style.display = "none";
            showHero(reduceMotion);
            return;
        }

        try { sessionStorage.setItem("ml-intro", "1"); } catch (e) { /* storage bloqueado */ }

        document.body.style.overflow = "hidden";

        let finished = false;
        const finish = () => {
            if (finished) return;
            finished = true;
            gsap.to(preloader, {
                opacity: 0,
                duration: 0.4,
                ease: "power2.inOut",
                onComplete: () => {
                    preloader.style.display = "none";
                    document.body.style.overflow = "";
                }
            });
            showHero(false);
        };

        gsap.timeline({ onComplete: finish })
            .to(".preloader-text", { opacity: 1, duration: 0.35, ease: "power2.out" })
            .to("#preloader-fill", { width: "100%", duration: 0.7, ease: "power3.inOut" }, "-=0.1");

        // Rede de segurança: se o ticker do GSAP for estrangulado (aba em segundo plano), não prende o visitante
        setTimeout(finish, 3000);
    }

    // ---------- CURSOR GLOW (somente desktop com mouse) ----------
    function initCursor() {
        const glow = document.getElementById("cursor-glow");
        const trail = document.getElementById("cursor-trail");
        if (!glow || !trail) return;

        if (!finePointer || reduceMotion) {
            glow.style.display = "none";
            trail.style.display = "none";
            return;
        }

        // quickTo reaproveita um único tween por eixo (antes: um tween novo por frame, para sempre)
        gsap.set(glow, { x: window.innerWidth / 2 - 250, y: window.innerHeight / 2 - 250 });
        gsap.set(trail, { x: window.innerWidth / 2 - 4, y: window.innerHeight / 2 - 4 });
        const glowX = gsap.quickTo(glow, "x", { duration: 1.2, ease: "power2.out" });
        const glowY = gsap.quickTo(glow, "y", { duration: 1.2, ease: "power2.out" });
        const trailX = gsap.quickTo(trail, "x", { duration: 0.15, ease: "power2.out" });
        const trailY = gsap.quickTo(trail, "y", { duration: 0.15, ease: "power2.out" });

        window.addEventListener("mousemove", (e) => {
            glowX(e.clientX - 250);
            glowY(e.clientY - 250);
            trailX(e.clientX - 4);
            trailY(e.clientY - 4);
        }, { passive: true });
    }

    // ---------- PARTÍCULAS DO HERO ----------
    function initParticles() {
        const container = document.getElementById("hero-particles");
        if (!container) return;

        const count = window.innerWidth < 768 ? 16 : 40;
        const tweens = [];
        const fragment = document.createDocumentFragment();

        for (let i = 0; i < count; i++) {
            const particle = document.createElement("div");
            const size = (Math.random() * 3 + 1) + "px";
            particle.classList.add("particle");
            particle.style.left = Math.random() * 100 + "%";
            particle.style.top = Math.random() * 100 + "%";
            particle.style.width = size;
            particle.style.height = size;
            fragment.appendChild(particle);

            tweens.push(gsap.to(particle, {
                opacity: Math.random() * 0.5 + 0.1,
                y: -100 - Math.random() * 200,
                x: (Math.random() - 0.5) * 100,
                duration: 4 + Math.random() * 6,
                repeat: -1,
                delay: Math.random() * 5,
                ease: "none"
            }));
        }
        container.appendChild(fragment);

        // Fora da tela, as partículas não gastam CPU/bateria
        ScrollTrigger.create({
            trigger: "#hero",
            start: "top bottom",
            end: "bottom top",
            onToggle: (self) => tweens.forEach((t) => t.paused(!self.isActive))
        });
    }

    // ---------- PARALLAX DO TEXTO DE FUNDO ----------
    function initParallax() {
        // Hero roxo (classe `hero--roxo`): o nome de fundo continua se movendo, mas NÃO esmaece (fica legível
        // durante toda a rolagem) e o deslocamento é proporcional à largura (no celular 300px o empurraria
        // para fora da tela). Sem a classe, mantém exatamente o comportamento original.
        const roxo = !!document.querySelector(".hero.hero--roxo");
        gsap.to("#bg-text", {
            scrollTrigger: {
                trigger: "#hero",
                start: "top top",
                end: "bottom top",
                scrub: 1.5,
                invalidateOnRefresh: true
            },
            x: roxo ? () => Math.min(300, window.innerWidth * 0.2) : 300,
            scale: 1.2,
            ...(roxo ? {} : { opacity: 0.05 })
        });
    }

    // ---------- REVEAL AO ROLAR ----------
    // clearProps remove o transform/opacity inline ao terminar: sem isso o GSAP deixa um
    // `transform` inline que anula os :hover do CSS (cards, marcas, botões).
    function reveal(targets, trigger, opts) {
        const o = Object.assign({ y: 40, duration: 0.7, stagger: 0.08, start: "top 85%" }, opts);
        gsap.from(targets, {
            scrollTrigger: { trigger, start: o.start, once: true },
            y: o.y,
            opacity: 0,
            duration: o.duration,
            stagger: o.stagger,
            ease: "power3.out",
            clearProps: "transform,opacity"
        });
    }

    function initReveals() {
        reveal(".brand-card", ".brands-grid");
        reveal(".photo-card", ".photos-grid", { y: 50 });
        reveal(".bento-card", ".bento-grid", { stagger: 0.12 });
        reveal(".cta-container", ".cta-section", { y: 50, duration: 1, stagger: 0, start: "top 80%" });

        document.querySelectorAll(".section-header").forEach((header) => {
            reveal(header.children, header, { y: 30, stagger: 0.1 });
        });
    }

    // ---------- BOTÕES MAGNÉTICOS (somente mouse) ----------
    function initMagnetic() {
        if (!finePointer) return;

        document.querySelectorAll(".btn-primary, .nav-cta").forEach((btn) => {
            btn.addEventListener("mousemove", (e) => {
                const rect = btn.getBoundingClientRect();
                const x = e.clientX - rect.left - rect.width / 2;
                const y = e.clientY - rect.top - rect.height / 2;
                gsap.to(btn, { x: x * 0.2, y: y * 0.2, duration: 0.3, ease: "power2.out" });
            });

            btn.addEventListener("mouseleave", () => {
                gsap.to(btn, { x: 0, y: 0, duration: 0.5, ease: "elastic.out(1, 0.5)", clearProps: "transform" });
            });
        });
    }

    // ============================================
    // INICIALIZAÇÃO
    // ============================================
    // Cada módulo roda isolado: um erro (ex.: elemento ausente após uma edição no HTML) não derruba os demais.
    function safe(label, fn) {
        try {
            fn();
        } catch (err) {
            console.error(`[${label}] falhou:`, err);
        }
    }

    function init() {
        safe("ano", initYear);
        safe("menu", initMenu);
        safe("navbar", initNavbar);
        safe("navegação ativa", initActiveNav);
        safe("vídeos", initVideos);
        safe("fotos", initPhotoFallback);
        safe("pontos do carrossel", initCarouselDots);

        const hasGsap = typeof window.gsap !== "undefined" && typeof window.ScrollTrigger !== "undefined";
        if (!hasGsap) {
            root.classList.add("no-gsap");
            return;
        }

        try {
            initAnimations();
        } catch (err) {
            // Qualquer falha nas animações não pode deixar o site em branco
            root.classList.add("no-gsap");
            document.body.style.overflow = "";
            console.error("[animações] desativadas por erro:", err);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

    // ============================================
    // SERVICE WORKER (cache offline)
    // Registrado via JS externo para respeitar a Content-Security-Policy (sem scripts inline).
    // A CSP exige Trusted Types (bloqueia XSS baseado em DOM): register() é um "sink" de URL de script,
    // então passa por uma política que aceita EXCLUSIVAMENTE a URL fixa do nosso sw.js.
    // ============================================
    const SW_URL = "./sw.js";

    function swScriptUrl() {
        if (!window.trustedTypes || !window.trustedTypes.createPolicy) return SW_URL;
        const policy = window.trustedTypes.createPolicy("sw-url", {
            createScriptURL: (url) => {
                if (url !== SW_URL) throw new TypeError("URL de Service Worker não permitida");
                return url;
            }
        });
        return policy.createScriptURL(SW_URL);
    }

    if ("serviceWorker" in navigator) {
        window.addEventListener("load", () => {
            try {
                navigator.serviceWorker.register(swScriptUrl()).catch(() => {});
            } catch (err) {
                console.error("[service worker] registro bloqueado:", err);
            }
        });
    }
})();
