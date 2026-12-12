document.querySelectorAll('[data-denis-menu]').forEach(boton => {
    const nav = document.getElementById(boton.getAttribute('aria-controls'));
    if (!nav) return;

    function mostrar(abierto) {
        boton.setAttribute('aria-expanded', String(abierto));
        boton.setAttribute('aria-label', abierto ? 'Cerrar menú' : 'Abrir menú');
        nav.classList.toggle('active', abierto);
        const icono = boton.querySelector('[data-denis-menu-icon]');
        if (icono) icono.textContent = abierto ? '×' : '☰';
    }

    boton.addEventListener('click', () => mostrar(boton.getAttribute('aria-expanded') !== 'true'));
    nav.addEventListener('click', evento => {
        if (evento.target.closest('a')) mostrar(false);
    });
    document.addEventListener('click', evento => {
        if (!nav.contains(evento.target) && !boton.contains(evento.target)) mostrar(false);
    });
    document.addEventListener('keydown', evento => {
        if (evento.key === 'Escape' && boton.getAttribute('aria-expanded') === 'true') {
            mostrar(false);
            boton.focus();
        }
    });
    window.addEventListener('pageshow', () => mostrar(false));
});
