import type { Access, CollectionConfig, Field } from 'payload'
import { isAllowedPushEndpoint } from '../lib/opportunity-analysis'

export const owned: Access = ({ req }) => req.user?.collection === 'users' ? { owner: { equals: req.user.id } } : false
const appUser: Access = ({ req }) => req.user?.collection === 'users'
const never = () => false
const serverField = (field: Field): Field => ({ ...field, access: { create: never, update: never } }) as Field
const owner: Field = { name: 'owner', type: 'relationship', relationTo: 'users', required: true, index: true, access: { update: never } }

export const Users: CollectionConfig = {
  slug: 'users',
  admin: { useAsTitle: 'email', group: 'Alerting' },
  auth: {
    tokenExpiration: 60 * 60 * 24 * 7,
    maxLoginAttempts: 5,
    lockTime: 600_000,
    verify: {
      generateEmailHTML: ({ req, token }) => {
        const origin =
          process.env.NEXT_PUBLIC_SITE_URL ||
          req?.headers?.get('origin') ||
          (req?.headers?.get('x-forwarded-host') || req?.headers?.get('host')
            ? `https://${req.headers.get('x-forwarded-host') || req.headers.get('host')}`
            : '')
        if (!origin || origin.includes('localhost')) throw new Error('Publish the application before registering for alerts.')
        const url = `${origin}/alerts?verify=${encodeURIComponent(token ?? '')}`
        return `<p>Verify your Axiom Zeta alert account.</p><p><a href="${url.replace(/"/g, '&quot;')}">Verify email</a></p><p>This does not authorize any trade.</p>`
      },
      generateEmailSubject: () => 'Verify your Axiom Zeta alert account',
    },
  },
  access: {
    admin: never,
    create: ({ req }) => req.context.appSignup === true,
    read: ({ req }) => req.user?.collection === 'users' ? { id: { equals: req.user.id } } : false,
    update: ({ req }) => req.context.alertPreferences === true && req.user?.collection === 'users' ? { id: { equals: req.user.id } } : false,
    delete: never,
  },
  fields: [
    { name: 'emailEnabled', type: 'checkbox', defaultValue: false },
    { name: 'telegramEnabled', type: 'checkbox', defaultValue: false },
    ...(['telegramChatId','telegramLinkHash','telegramLinkExpires'] as const).map((name): Field => ({
      name, type: name === 'telegramLinkExpires' ? 'date' : 'text',
      hidden: name !== 'telegramChatId',
      access: { create: never, update: ({ req }) => req.context.telegramProof === true },
    } as Field)),
  ],
}

export const MonitorRules: CollectionConfig = {
  slug: 'monitor-rules',
  admin: { useAsTitle: 'mint', group: 'Alerting' },
  access: { create: appUser, read: owned, update: owned, delete: owned },
  hooks: {
    beforeValidate: [({ data, req, operation }) => {
      if (req.user?.collection === 'users' && data) {
        if (operation === 'create') data.owner = req.user.id
        else delete data.owner
      }
      return data
    }],
    beforeChange: [async ({ data, req, operation, originalDoc }) => {
      if (operation === 'create' && req.user?.collection === 'users') {
        const count = await req.payload.count({ collection: 'monitor-rules', overrideAccess: false, user: req.user, req })
        if (count.totalDocs >= 5) throw new Error('Maximum of five monitoring rules per account.')
      }
      const merged = { ...originalDoc, ...data }
      if (merged.targetPrice <= merged.stopPrice) throw new Error('Target must exceed stop.')
      const o = typeof merged.owner === 'object' ? merged.owner?.id : merged.owner
      if (o && merged.mint) data.identity = `${o}:${merged.mint}`
      return data
    }],
  },
  fields: [
    owner,
    serverField({ name: 'identity', type: 'text', unique: true, index: true }),
    { name: 'mint', type: 'text', required: true, validate: (v: unknown) => typeof v === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v) || 'Enter an exact Solana mint.' },
    { name: 'enabled', type: 'checkbox', defaultValue: true },
    { name: 'targetPrice', type: 'number', required: true, min: 0.000000001 },
    { name: 'stopPrice', type: 'number', required: true, min: 0.000000001 },
    { name: 'roundTripCostPct', type: 'number', defaultValue: 1.5, required: true, min: 0.1, max: 50 },
    { name: 'minNetTargetPct', type: 'number', defaultValue: 3, required: true, min: 0.1, max: 1000 },
    { name: 'minLiquidity', type: 'number', defaultValue: 500000, required: true, min: 50000 },
    { name: 'minVolume24h', type: 'number', defaultValue: 100000, required: true, min: 0 },
    { name: 'minMomentum5m', type: 'number', defaultValue: 1, required: true, min: 0, max: 100 },
    serverField({ name: 'lastCheckedAt', type: 'date' }),
    serverField({ name: 'lastDecision', type: 'textarea' }),
  ],
}

export const PushSubscriptions: CollectionConfig = {
  slug: 'push-subscriptions',
  admin: { group: 'Alerting', useAsTitle: 'id' },
  access: { create: ({ req }) => req.context.alertSubscription === true && req.user?.collection === 'users', read: owned, update: never, delete: owned },
  hooks: { beforeValidate: [({ data, req }) => {
    if (data && req.user?.collection === 'users') data.owner = req.user.id
    return data
  }] },
  fields: [
    owner,
    { name: 'endpointHash', type: 'text', required: true, unique: true, index: true },
    { name: 'endpoint', type: 'text', required: true, validate: (v: unknown) => typeof v === 'string' && isAllowedPushEndpoint(v) || 'Unsupported push provider.' },
    { name: 'p256dh', type: 'text', required: true },
    { name: 'authKey', type: 'text', required: true },
  ],
}

export const OpportunityAlerts: CollectionConfig = {
  slug: 'opportunity-alerts',
  admin: { group: 'Alerting', useAsTitle: 'title' },
  access: { create: never, read: owned, update: never, delete: never },
  fields: [
    owner,
    { name: 'dedupeKey', type: 'text', unique: true, required: true, index: true },
    { name: 'rule', type: 'relationship', relationTo: 'monitor-rules', required: true },
    { name: 'title', type: 'text', required: true },
    { name: 'body', type: 'textarea', required: true },
    { name: 'evidence', type: 'json', required: true },
  ],
}

export const NotificationDeliveries: CollectionConfig = {
  slug: 'notification-deliveries',
  admin: { group: 'Alerting', useAsTitle: 'channel' },
  access: { create: never, read: owned, update: never, delete: never },
  fields: [
    owner,
    { name: 'identity', type: 'text', unique: true, required: true, index: true },
    { name: 'alert', type: 'relationship', relationTo: 'opportunity-alerts', required: true },
    { name: 'channel', type: 'select', options: ['email', 'telegram', 'push'], required: true },
    { name: 'status', type: 'select', options: ['attempting', 'accepted', 'failed', 'unavailable'], required: true },
    { name: 'detail', type: 'text' },
  ],
}

export const MonitorTicks: CollectionConfig = {
  slug: 'monitor-ticks',
  admin: { group: 'Alerting', useAsTitle: 'key' },
  access: { create: never, read: never, update: never, delete: never },
  fields: [
    { name: 'key', type: 'text', required: true, unique: true, index: true },
    { name: 'source', type: 'select', options: ['scheduler', 'manual'], required: true },
  ],
}
