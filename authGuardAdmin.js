window.denisGuard = window.DenisAcceso.proteger('admin');
window.addEventListener('pageshow', e => { if (e.persisted) window.DenisAcceso.proteger('admin'); });
