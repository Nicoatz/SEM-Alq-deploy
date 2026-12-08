/**
 * /design-system — catálogo vivo de `@rentar/ui` (solo para el equipo, no es del producto).
 *
 * Qué es: monta `components/DesignSystem.tsx`. Solo en desarrollo (CLAUDE.md):
 * en el build de producción responde 404 (TRANS-12, antes quedaba abierta en el
 * deploy). Ninguna pantalla enlaza acá: se entra tipeando la URL.
 * Quién lo usa: el equipo, para ver cada componente con sus estados.
 */
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import DesignSystem from '@/components/DesignSystem'

/** Título y descripción de la pestaña del navegador (Next.js los lee de este export). */
export const metadata: Metadata = {
  title: 'Sistema de Diseño',
  description: 'Referencia visual e interactiva del sistema de diseño de RentAR: colores, tipografía, espaciado, componentes y reglas de uso.',
}

/** Página del catálogo; 404 fuera de desarrollo. */
export default function Page() {
  if (process.env.NODE_ENV === 'production') notFound()
  return <DesignSystem />
}
