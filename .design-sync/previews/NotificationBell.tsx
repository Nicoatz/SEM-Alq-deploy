import { NotificationBell } from '@rentar/ui'

// Textos con el formato del back (US-22 y US-23): título, mensaje y el "cuándo" ya escrito por la app.
const notificacionesConNoLeidas = [
  {
    id: '1',
    title: 'Mensaje nuevo',
    description: 'Julieta Peralta te envió un mensaje sobre Rondeau 480.',
    date: new Date('2026-09-22T19:40:00-03:00'),
    dateLabel: 'hace 20 h',
    read: false,
  },
  {
    id: '2',
    title: 'Nueva solicitud de alquiler',
    description: 'Matías Quiroga quiere alquilar Rondeau 480.',
    date: new Date('2026-09-19T18:40:00-03:00'),
    dateLabel: 'hace 3 días',
    read: false,
  },
  {
    id: '3',
    title: 'Se registró tu pago de septiembre · $ 470.000',
    description: 'Se registró tu pago del período 09/2026 de Obispo Trejo 1250. Ya podés ver el comprobante RC-2026-0911.',
    date: new Date('2026-09-03T11:15:00-03:00'),
    dateLabel: 'hace 20 días',
    read: true,
  },
]

/** Con no leídas: el badge muestra el total de la API (`unreadCount`), no solo las de la lista. */
export function ConNoLeidas() {
  return (
    <NotificationBell notifications={notificacionesConNoLeidas} unreadCount={4} href="#" onMarkAllRead={() => {}} onSelect={() => {}} />
  )
}

/** Todo leído: sin badge y sin "Marcar todo como leído". */
export function SinPendientes() {
  return <NotificationBell notifications={notificacionesConNoLeidas.map((n) => ({ ...n, read: true }))} unreadCount={0} href="#" onMarkAllRead={() => {}} />
}

/** Sin avisos: el desplegable muestra "Estás al día…". */
export function Vacia() {
  return <NotificationBell notifications={[]} unreadCount={0} href="#" />
}
