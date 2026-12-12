window.denisRevalidar = () => window.DenisAcceso.proteger('barbero');
window.denisGuard = window.denisRevalidar();
window.addEventListener('pageshow', e => { if (e.persisted) window.denisRevalidar(); });
