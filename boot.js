// Roda antes da primeira pintura: decide entre a versão viva e a parada, para nada piscar na tela.
(function () {
    var root = document.documentElement;
    var parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var gl = false;
    try { gl = !!document.createElement('canvas').getContext('webgl2'); } catch (e) { gl = false; }
    if (parado || !gl) return;
    root.classList.remove('static');
    root.classList.add('viva');
    // Rede de segurança: se o script.js não chegou a rodar, a página volta para a versão parada, que não depende dele.
    addEventListener('load', function () {
        if (root.classList.contains('andando')) return;
        root.classList.remove('viva');
        root.classList.add('static');
    });
}());
