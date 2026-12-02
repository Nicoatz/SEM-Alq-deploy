import { AppShell } from '@rentar/ui'

const navItems = [
  { key: 'panel', label: 'Mi panel', href: '#' },
  { key: 'propiedades', label: 'Propiedades', href: '#' },
  { key: 'solicitudes', label: 'Solicitudes', href: '#' },
  { key: 'contratos', label: 'Contratos', href: '#' },
  { key: 'cobros', label: 'Cobros', href: '#' },
  { key: 'reclamos', label: 'Reclamos', href: '#' },
]

// Textos con el formato del back (US-22 y US-23); el "cuándo" lo escribe la app (`dateLabel`).
const notifications = [
  {
    id: '1',
    title: 'Nuevo reclamo',
    description: 'Sofía Ledesma registró el reclamo "Reclamo: Reparación de artefactos" sobre Obispo Trejo 1250.',
    date: new Date('2026-09-16T08:05:00-03:00'),
    dateLabel: 'hace 7 días',
    read: false,
  },
  {
    id: '2',
    title: 'Nueva solicitud de alquiler',
    description: 'Matías Quiroga quiere alquilar Rondeau 480.',
    date: new Date('2026-09-19T18:40:00-03:00'),
    dateLabel: 'hace 3 días',
    read: true,
  },
]

/** Props de la campanita: total sin leer de la API, "Ver todas" y "Marcar todo como leído". */
const notificationProps = { notifications, unreadCount: 4, notificationsHref: '#', onMarkAllRead: () => {}, onNotificationSelect: () => {} }

/** Panel del locador — sidebar, header con notificaciones y menú de usuario, y contenido de página. */
export function Default() {
  return (
    <AppShell
      navItems={navItems}
      activeKey="propiedades"
      user={{ name: 'Nicolás Arrieta', role: 'locador' }}
      {...notificationProps}
      userMenuItems={[{ key: 'perfil', label: 'Mi perfil' }]}
      onLogout={() => {}}
      compact
    >
      <div style={{ padding: 24 }}>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.25rem' }}>Propiedades</h2>
        <p style={{ margin: 0, color: 'var(--rentar-color-text-secondary)' }}>5 propiedades publicadas.</p>
      </div>
    </AppShell>
  )
}

/** Con "Publicar propiedad" en el encabezado (`headerAction`): cualquier rol puede publicar. */
export function ConPublicarPropiedad() {
  return (
    <AppShell
      navItems={navItems}
      activeKey="panel"
      user={{ name: 'Julieta Peralta', role: 'locatario' }}
      {...notificationProps}
      userMenuItems={[{ key: 'perfil', label: 'Mi perfil' }]}
      onLogout={() => {}}
      headerAction={{ label: 'Publicar propiedad', href: '#' }}
      compact
    >
      <div style={{ padding: 24 }}>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.25rem' }}>Mi panel</h2>
        <p style={{ margin: 0, color: 'var(--rentar-color-text-secondary)' }}>Tenés 2 solicitudes enviadas.</p>
      </div>
    </AppShell>
  )
}
