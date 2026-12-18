import { template as renewal } from './renew-gavetta-plus.tsx'
import type { ComponentType } from 'npm:react@18.3.1'

export interface TemplateEntry {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- cada template de e-mail tem props próprias
  component: ComponentType<any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- cada template de e-mail tem props próprias
  subject: string | ((data: Record<string, any>) => string)
  displayName?: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- cada template de e-mail tem props próprias
  previewData?: Record<string, any>
  /** Fixed recipient — overrides caller-provided recipientEmail when set. */
  to?: string
}

/**
 * Template registry — maps template names to their React Email components.
 * Import and register new templates here after creating them in this directory.
 *
 * Example:
 *   import { template as welcomeTemplate } from './welcome.tsx'
 *   // then add to TEMPLATES: 'welcome': welcomeTemplate
 */
export const TEMPLATES: Record<string, TemplateEntry> = {
  'renew-gavetta-plus': renewal,
  // Add templates here as they are created, e.g.:
  // 'welcome': welcomeTemplate,
}
