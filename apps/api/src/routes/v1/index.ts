import { Router } from 'express';

import misAlquileresRoutes from './mis-alquileres.routes';
import inmueblesRoutes from './inmuebles.routes';
import usuariosRoutes from './usuarios.routes';
import registrarUsuarioRoutes from './registrar-usuario.routes';
import locadoresRoutes from './locadores.routes';
import solicitudesRoutes from './solicitudes.routes';
import alquileresLocatarioRoutes from './alquileres-locatario.routes';
import contratosRoutes from './contratos.routes';
import cobrosLocadorRoutes from './cobros-locador.routes';
import comprobantesRoutes from './comprobantes.routes';
import cobrosLocatarioRoutes from './cobros-locatario.routes';
import firmaGaranteRoutes from './firma-garante.routes';
import webhooksRoutes from './webhooks.routes';
import mensajesRoutes from './mensajes.routes';
import reclamosRoutes from './reclamos.routes';
import notificacionesRoutes from './notificaciones.routes';
import reportesCobrosRoutes from './reportes-cobros.routes';
import reportesUsoRoutes from './reportes-uso.routes';
import eventosUsoRoutes from './eventos-uso.routes';
import tareasRoutes from './tareas.routes';
import verificacionesRoutes from './verificaciones.routes';
import adminVerificacionesRoutes from './admin-verificaciones.routes';

const v1Router = Router();

// Rutas versión 1
v1Router.use('/mis-alquileres', misAlquileresRoutes);
v1Router.use('/alquileres-locatario', alquileresLocatarioRoutes);
v1Router.use('/inmuebles', inmueblesRoutes);
v1Router.use('/usuarios', usuariosRoutes);
v1Router.use('/registrar-usuario', registrarUsuarioRoutes);
v1Router.use('/locadores', locadoresRoutes);
v1Router.use('/solicitudes', solicitudesRoutes);
v1Router.use('/contratos', contratosRoutes);
v1Router.use('/cobros-locador', cobrosLocadorRoutes);
v1Router.use('/cobros-locatario', cobrosLocatarioRoutes);
v1Router.use('/cobros', comprobantesRoutes);
v1Router.use('/mensajes', mensajesRoutes);
v1Router.use('/reclamos', reclamosRoutes);
v1Router.use('/notificaciones', notificacionesRoutes);
// Público (sin sesión): el garante firma con un enlace temporal. Ver firma-garante.routes.ts.
v1Router.use('/firma-garante', firmaGaranteRoutes);
// Lo llama DocuSign (sin sesión): se autentica con la firma HMAC del aviso.
v1Router.use('/webhooks', webhooksRoutes);
v1Router.use('/reportes/cobros', reportesCobrosRoutes);
v1Router.use('/admin/reportes', reportesUsoRoutes);
v1Router.use('/admin/verificaciones', adminVerificacionesRoutes);
v1Router.use('/eventos/uso', eventosUsoRoutes);
v1Router.use('/tareas', tareasRoutes);
v1Router.use('/verificaciones', verificacionesRoutes);

export default v1Router;