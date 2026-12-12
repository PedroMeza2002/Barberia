// Copiá aquí la URL y la clave pública del mismo proyecto de Supabase.
const DENIS_CONFIG = (() => {
    const url = 'https://hcueuizcuiwscxqcmabn.supabase.co';
    const clavePublica = 'sb_publishable_4nmQhV4bchtTGumi5J2qSA_7Rli-O1m';
    const loopback = ['127.0.0.1', 'localhost', '[::1]'];
    if (url && clavePublica.startsWith('sb_publishable_')) {
        const destino = new URL(url);
        const esLocal = loopback.includes(location.hostname) && loopback.includes(destino.hostname);
        if (url === destino.origin && (destino.protocol === 'https:' || esLocal)) {
            return Object.freeze({ url, clavePublica });
        }
    }
    document.addEventListener('DOMContentLoaded', () => {
        const aviso = document.createElement('p');
        aviso.textContent = 'Falta configurar la conexión de Denis Barber Shop.';
        aviso.setAttribute('role', 'alert');
        document.body.prepend(aviso);
    });
    throw new Error('Configurá DENIS_CONFIG con la URL del proyecto y una clave pública de Supabase.');
})();
