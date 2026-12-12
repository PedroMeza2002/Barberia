// Control de navegación y sesión. No sustituye RLS ni permisos del servidor.
(() => {
    const roles = {admin: 'admin.html', barbero: 'PanelBarberos.html'};
    const login = rol => 'login.html?rol=' + rol;
    async function identidad() {
        const {data: {session}, error: eSesion} = await window.db.auth.getSession();
        if (eSesion || !session) return null;
        const {data: {user}, error: eUsuario} = await window.db.auth.getUser();
        if (eUsuario || !user) return null;
        const {data: perfil, error: ePerfil} = await window.db.from('profiles')
            .select('rol').eq('id', user.id).single();
        if (ePerfil || !perfil || !Object.hasOwn(roles, perfil.rol)) return null;
        if (perfil.rol === 'admin') return {rol: 'admin', usuario: user.id};
        const {data: cuenta, error: eCuenta} = await window.db.from('denis_cuentas_barberos')
            .select('barbero_id').eq('usuario_id', user.id).single();
        if (eCuenta || !cuenta) return null;
        const {data: barbero, error: eBarbero} = await window.db.from('barberos')
            .select('id,nombre,activo,archivado_at').eq('id', cuenta.barbero_id).single();
        if (eBarbero || !barbero || barbero.activo !== true || barbero.archivado_at) return null;
        return {rol: 'barbero', usuario: user.id, barbero};
    }
    async function cerrarLocal() {
        try { await window.db.auth.signOut({scope: 'local'}); } catch (_) { /* navegación de todos modos */ }
    }
    async function proteger(rol) {
        try {
            const acceso = await identidad();
            if (!acceso) {
                document.body.style.visibility = 'hidden';
                await cerrarLocal();
                location.replace(login(rol));
                return null;
            }
            if (acceso.rol !== rol) {
                document.body.style.visibility = 'hidden';
                location.replace(roles[acceso.rol]);
                return null;
            }
            if (rol === 'barbero') {
                const saludo = document.getElementById('denis-saludo');
                if (saludo) saludo.textContent = '¡Hola de nuevo, ' + (acceso.barbero.nombre || 'barbero') + '!';
            }
            document.body.style.visibility = '';
            return acceso;
        } catch (error) {
            console.error('No se pudo verificar acceso:', error);
            document.body.style.visibility = 'hidden';
            await cerrarLocal();
            location.replace(login(rol));
            return null;
        }
    }
    window.DenisAcceso = {identidad, proteger, cerrarLocal, roles};
})();
