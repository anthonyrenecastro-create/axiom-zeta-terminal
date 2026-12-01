import path from 'path'
import { buildConfig } from 'payload'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { mcpPlugin } from '@payloadcms/plugin-mcp'
import { en as adminLanguage } from '@payloadcms/translations/languages/en'
import { fileURLToPath } from 'url'
import { Admins } from './collections/Admins'
import { Media } from './collections/Media'
import { Folders } from './collections/Folders'
import { Tags } from './collections/Tags'
import { Users, MonitorRules, PushSubscriptions, OpportunityAlerts, NotificationDeliveries, MonitorTicks } from './collections/Alerting'
import { monitorTask } from './jobs/monitor'
import { resendAdapter } from '@payloadcms/email-resend'
import { inMemoryDbAdapter } from './lib/in-memory-db-adapter'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  secret: process.env.PAYLOAD_SECRET || 'axiom-zeta-local-dev-secret-change-in-production',
  db: inMemoryDbAdapter(),
  editor: lexicalEditor(),
  admin: {
    user: Admins.slug,
    constrainWidth: true,
    dashboard: {
      widgets: [],
      defaultLayout: [
        { widgetSlug: 'activity', width: 'full' },
        { widgetSlug: 'collections', width: 'full' },
      ],
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  i18n: {
    fallbackLanguage: 'en',
    supportedLanguages: { 'en': adminLanguage },
  },
  collections: [Admins, Media, Folders, Tags, Users, MonitorRules, PushSubscriptions, OpportunityAlerts, NotificationDeliveries, MonitorTicks],
  email: process.env.RESEND_API_KEY && process.env.ALERT_EMAIL_FROM ? resendAdapter({
    apiKey: process.env.RESEND_API_KEY,
    defaultFromAddress: process.env.ALERT_EMAIL_FROM,
    defaultFromName: 'Axiom Zeta',
  }) : () => ({
    name: 'unconfigured',
    defaultFromAddress: 'unconfigured@invalid.example',
    defaultFromName: 'Axiom Zeta',
    sendEmail: async () => { throw new Error('Email delivery is not configured.') },
  }),
  jobs: {
    tasks: [monitorTask],
    access: { run: () => false, queue: () => false },
  },
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  localization: {
    locales: [{ code: 'en', label: 'English' }],
    fallback: true,
    defaultLocale: 'en',
  },
  plugins: [mcpPlugin({})],
})
