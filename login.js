document.addEventListener('DOMContentLoaded', () => {
    const accesoSolicitado = new URLSearchParams(location.search).get('rol');
    const rol = accesoSolicitado === 'admin' ? 'admin' : 'barbero';
    const form = document.getElementById('loginForm');
    const errorMsg = document.getElementById('errorMsg');
    if (!Object.hasOwn(window.DenisAcceso.roles, rol)) return;
    form.hidden = false;
    document.getElementById('denis-login-titulo').textContent = rol === 'admin' ? 'Acceso Administración' : 'Acceso personal';
    document.getElementById('denis-login-descripcion').textContent = 'Ingresá con tu correo autorizado.';
    const boton = form.querySelector('button[type="submit"]');
    const mostrar = texto => { errorMsg.textContent = texto; errorMsg.style.display = 'block'; };
    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (boton.disabled) return;
        errorMsg.style.display = 'none';
        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;
        if (!email || !password) return mostrar('Completá todos los campos.');
        boton.disabled = true;
        try {
            const {error} = await window.db.auth.signInWithPassword({email,password});
            if (error) return mostrar('Correo o contraseña incorrectos.');
            const acceso = await window.DenisAcceso.identidad();
            if (!acceso || acceso.rol !== rol) {
                await window.DenisAcceso.cerrarLocal();
                return mostrar('Esta cuenta no tiene acceso a este panel.');
            }
            location.replace(window.DenisAcceso.roles[rol]);
        } catch (error) {
            console.error('Error al verificar acceso:', error);
            await window.DenisAcceso.cerrarLocal();
            mostrar('No se pudo verificar el acceso. Intentá nuevamente.');
        } finally { boton.disabled = false; }
    });
});
