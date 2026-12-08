/**
 * /recuperar — Recuperar contraseña (US-40 Recuperar contraseña). Arquetipo A2 (AuthLayout).
 *
 * Placeholder hasta que se haga US-40 (depende de la rama `mails` del back,
 * sin mergear). Existe para que el link "¿Olvidaste tu contraseña?" del login
 * no quede roto. NOTA (USR-23): antes el subtítulo decía "Te enviamos un link a
 * tu email." y no se manda nada; ahora dice que todavía no está disponible.
 *
 * NOTA: no hay `(auth)/layout.tsx` compartido — `AuthLayout` recibe un
 * `title` distinto por página, así que cada página se envuelve en
 * `AuthLayout` directo.
 */
import type { Metadata } from 'next'
import Link from 'next/link'
// Imports directos (no del barrel @rentar/ui): ese barrel también
// re-exporta statusMeta, que rompe el build en cualquier Server Component
// que lo importe (ver el comentario en app/layout.tsx).
import { AuthLayout } from '@rentar/ui/src/components/layouts/AuthLayout'
import { EmptyState } from '@rentar/ui/src/components/data/EmptyState'
// El mismo estilo de link que el login y el registro.
import authStyles from '@/components/auth/AuthForm.module.css'

/** Título de la pestaña del navegador (el layout raíz le suma "— RentAR"). */
export const metadata: Metadata = { title: 'Recuperar contraseña' }

/** Placeholder de Recuperar contraseña (US-40, todavía sin hacer). */
export default function RecuperarPage() {
  return (
    <AuthLayout title="Recuperar contraseña" subtitle="Todavía no podés recuperar la contraseña desde RentAR.">
      <EmptyState
        title="En construcción"
        description="Estamos terminando el envío del link para crear una contraseña nueva. Mientras tanto, si no la recordás, contactá al equipo de RentAR."
        action={
          <Link href="/login" className={authStyles.link} data-testid="recuperar-volver-login">
            Volver a iniciar sesión
          </Link>
        }
        data-testid="recuperar-en-construccion"
      />
    </AuthLayout>
  )
}
