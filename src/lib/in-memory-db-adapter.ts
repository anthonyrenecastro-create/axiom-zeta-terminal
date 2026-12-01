import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type {
  BaseDatabaseAdapter,
  CollectionSlug,
  CreateArgs,
  CreateGlobalArgs,
  CreateGlobalVersionArgs,
  CreateVersionArgs,
  DatabaseAdapterObj,
  DeleteManyArgs,
  DeleteOneArgs,
  DeleteVersionsArgs,
  Document,
  FindArgs,
  FindGlobalArgs,
  FindGlobalVersionsArgs,
  FindOneArgs,
  FindVersionsArgs,
  Job,
  JsonObject,
  PaginatedDocs,
  Payload,
  QueryDraftsArgs,
  Sort,
  TypeWithVersion,
  UpdateGlobalArgs,
  UpdateGlobalVersionArgs,
  UpdateJobsArgs,
  UpdateManyArgs,
  UpdateOneArgs,
  UpdateVersionArgs,
  UpsertArgs,
  Where,
} from 'payload'
import { createDatabaseAdapter, ValidationError } from 'payload'

type StoreState = {
  collections: Map<string, Map<string, Document>>
  globals: Map<string, Document>
  versions: Map<string, Map<string, TypeWithVersion<Record<string, unknown>>>>
  globalVersions: Map<string, Map<string, TypeWithVersion<Record<string, unknown>>>>
}

const GLOBAL_STORE_KEY = '__axiomZetaInMemoryDb'
const STORE_PATH = path.join(process.cwd(), '.tmp', 'payload-store.json')

function hydrateStore(): StoreState {
  const empty: StoreState = {
    collections: new Map(),
    globals: new Map(),
    versions: new Map(),
    globalVersions: new Map(),
  }
  try {
    if (!existsSync(STORE_PATH)) return empty
    const parsed = JSON.parse(readFileSync(STORE_PATH, 'utf8')) as {
      collections?: Record<string, [string, Document][]>
      globals?: [string, Document][]
    }
    if (parsed.collections) {
      for (const [slug, entries] of Object.entries(parsed.collections)) {
        empty.collections.set(slug, new Map(entries))
      }
    }
    if (parsed.globals) {
      empty.globals = new Map(parsed.globals)
    }
  } catch {
    // Ignore corrupt or inaccessible snapshot and start clean
  }
  return empty
}

function persistStore(store: StoreState) {
  try {
    mkdirSync(path.dirname(STORE_PATH), { recursive: true })
    const collections: Record<string, [string, Document][]> = {}
    for (const [slug, map] of store.collections.entries()) {
      collections[slug] = Array.from(map.entries())
    }
    writeFileSync(
      STORE_PATH,
      JSON.stringify({
        collections,
        globals: Array.from(store.globals.entries()),
      }),
      'utf8',
    )
  } catch {
    // Ephemeral environments may disallow disk writes; keep operating in memory
  }
}

function getStore(): StoreState {
  const g = globalThis as Record<string, unknown>
  if (!g[GLOBAL_STORE_KEY]) {
    g[GLOBAL_STORE_KEY] = hydrateStore()
  }
  return g[GLOBAL_STORE_KEY] as StoreState
}

function getCollectionMap(store: StoreState, slug: string): Map<string, Document> {
  let map = store.collections.get(slug)
  if (!map) {
    map = new Map()
    store.collections.set(slug, map)
  }
  return map
}

function getVersionMap(
  store: StoreState,
  slug: string,
): Map<string, TypeWithVersion<Record<string, unknown>>> {
  let map = store.versions.get(slug)
  if (!map) {
    map = new Map()
    store.versions.set(slug, map)
  }
  return map
}

function getGlobalVersionMap(
  store: StoreState,
  slug: string,
): Map<string, TypeWithVersion<Record<string, unknown>>> {
  let map = store.globalVersions.get(slug)
  if (!map) {
    map = new Map()
    store.globalVersions.set(slug, map)
  }
  return map
}

function cloneDoc<T>(doc: T): T {
  return structuredClone(doc)
}

function getByPath(obj: unknown, path: string): unknown {
  if (!obj || typeof obj !== 'object') return undefined
  const parts = path.split('.')
  let cur: unknown = obj
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object') return undefined
    cur = (cur as Record<string, unknown>)[part]
  }
  return cur
}

function normalizeComparable(val: unknown): unknown {
  if (val && typeof val === 'object' && 'id' in val && typeof (val as { id: unknown }).id !== 'object') {
    return (val as { id: unknown }).id
  }
  return val
}

function valuesEqual(a: unknown, b: unknown): boolean {
  const na = normalizeComparable(a)
  const nb = normalizeComparable(b)
  if (na === nb) return true
  if (na instanceof Date && nb instanceof Date) return na.getTime() === nb.getTime()
  if (typeof na === 'string' && typeof nb === 'string') return na === nb
  if (typeof na === 'number' && typeof nb === 'number') return na === nb
  if (na == null && nb == null) return true
  return false
}

function toTimestampOrNumber(val: unknown): number | string | null {
  if (typeof val === 'number') return val
  if (val instanceof Date) return val.getTime()
  if (typeof val === 'string') {
    const parsed = Date.parse(val)
    if (!Number.isNaN(parsed) && /^\d{4}-\d{2}-\d{2}/.test(val)) return parsed
    return val
  }
  return null
}

function compareValues(a: unknown, b: unknown): number {
  const ca = toTimestampOrNumber(normalizeComparable(a))
  const cb = toTimestampOrNumber(normalizeComparable(b))
  if (ca == null && cb == null) return 0
  if (ca == null) return -1
  if (cb == null) return 1
  if (typeof ca === 'number' && typeof cb === 'number') return ca - cb
  return String(ca).localeCompare(String(cb))
}

function matchesOperator(actual: unknown, operator: string, expected: unknown): boolean {
  switch (operator) {
    case 'equals':
      return Array.isArray(actual)
        ? actual.some((item) => valuesEqual(item, expected))
        : valuesEqual(actual, expected)
    case 'not_equals':
      return Array.isArray(actual)
        ? !actual.some((item) => valuesEqual(item, expected))
        : !valuesEqual(actual, expected)
    case 'in': {
      const list = Array.isArray(expected) ? expected : []
      return Array.isArray(actual)
        ? actual.some((item) => list.some((e) => valuesEqual(item, e)))
        : list.some((e) => valuesEqual(actual, e))
    }
    case 'not_in': {
      const list = Array.isArray(expected) ? expected : []
      return Array.isArray(actual)
        ? !actual.some((item) => list.some((e) => valuesEqual(item, e)))
        : !list.some((e) => valuesEqual(actual, e))
    }
    case 'greater_than':
      return actual != null && compareValues(actual, expected) > 0
    case 'greater_than_equal':
      return actual != null && compareValues(actual, expected) >= 0
    case 'less_than':
      return actual != null && compareValues(actual, expected) < 0
    case 'less_than_equal':
      return actual != null && compareValues(actual, expected) <= 0
    case 'like':
    case 'contains': {
      if (typeof actual !== 'string' || typeof expected !== 'string') return false
      return actual.toLowerCase().includes(expected.toLowerCase())
    }
    case 'exists': {
      const exists = actual !== undefined && actual !== null && actual !== ''
      return Boolean(expected) ? exists : !exists
    }
    default:
      return true
  }
}

function matchesWhere(doc: Record<string, unknown>, where?: Where): boolean {
  if (!where || typeof where !== 'object') return true
  for (const [key, condition] of Object.entries(where)) {
    if (condition === undefined) continue
    if (key === 'and' && Array.isArray(condition)) {
      if (!condition.every((sub) => matchesWhere(doc, sub))) return false
      continue
    }
    if (key === 'or' && Array.isArray(condition)) {
      if (condition.length > 0 && !condition.some((sub) => matchesWhere(doc, sub))) return false
      continue
    }
    if (condition && typeof condition === 'object' && !Array.isArray(condition)) {
      const actual = getByPath(doc, key)
      for (const [op, val] of Object.entries(condition)) {
        if (val === undefined) continue
        if (!matchesOperator(actual, op, val)) return false
      }
    }
  }
  return true
}

function sortDocs<T extends Record<string, unknown>>(docs: T[], sort?: Sort): T[] {
  if (!sort) return docs
  const fields = Array.isArray(sort) ? sort : [sort]
  if (fields.length === 0) return docs
  return [...docs].sort((a, b) => {
    for (const rawField of fields) {
      if (!rawField) continue
      const desc = rawField.startsWith('-')
      const field = desc ? rawField.slice(1) : rawField
      const cmp = compareValues(getByPath(a, field), getByPath(b, field))
      if (cmp !== 0) return desc ? -cmp : cmp
    }
    return 0
  })
}

function paginate<T>(docs: T[], limit?: number, page?: number, pagination = true): PaginatedDocs<T> {
  const totalDocs = docs.length
  if (!pagination || limit === 0) {
    return {
      docs,
      hasNextPage: false,
      hasPrevPage: false,
      limit: totalDocs || 10,
      nextPage: null,
      page: 1,
      pagingCounter: 1,
      prevPage: null,
      totalDocs,
      totalPages: 1,
    }
  }
  const effectiveLimit = limit && limit > 0 ? limit : 10
  const effectivePage = page && page > 0 ? page : 1
  const totalPages = Math.max(1, Math.ceil(totalDocs / effectiveLimit))
  const start = (effectivePage - 1) * effectiveLimit
  const pagedDocs = docs.slice(start, start + effectiveLimit)
  return {
    docs: pagedDocs,
    hasNextPage: effectivePage < totalPages,
    hasPrevPage: effectivePage > 1,
    limit: effectiveLimit,
    nextPage: effectivePage < totalPages ? effectivePage + 1 : null,
    page: effectivePage,
    pagingCounter: start + 1,
    prevPage: effectivePage > 1 ? effectivePage - 1 : null,
    totalDocs,
    totalPages,
  }
}

function assertUniqueFields(
  payload: Payload,
  store: StoreState,
  collection: CollectionSlug,
  candidate: Record<string, unknown>,
  excludeId?: string | number,
) {
  const col = payload.collections?.[collection]
  const fields = col?.config?.flattenedFields ?? []
  const map = getCollectionMap(store, String(collection))
  for (const field of fields) {
    if (!('unique' in field) || !field.unique || !('name' in field) || !field.name) continue
    const val = candidate[field.name]
    if (val === undefined || val === null || val === '') continue
    for (const existing of map.values()) {
      if (excludeId !== undefined && existing.id === excludeId) continue
      if (valuesEqual(existing[field.name], val)) {
        throw new ValidationError({
          collection: String(collection),
          errors: [{ message: `Value must be unique`, path: field.name }],
        })
      }
    }
  }
}

export function inMemoryDbAdapter(): DatabaseAdapterObj<BaseDatabaseAdapter> {
  return {
    name: 'in-memory',
    defaultIDType: 'text',
    allowIDOnCreate: true,
    init: ({ payload }: { payload: Payload }) => {
      const store = getStore()

      const adapter = createDatabaseAdapter<BaseDatabaseAdapter>({
        name: 'in-memory',
        packageName: '@axiom-zeta/in-memory-db',
        defaultIDType: 'text',
        allowIDOnCreate: true,
        payload,
        beginTransaction: async () => null,
        commitTransaction: async () => {},
        rollbackTransaction: async () => {},

        init: () => {},
        connect: async () => {},
        destroy: async () => {},

        find: async <T = Document>(args: FindArgs): Promise<PaginatedDocs<T>> => {
          const map = getCollectionMap(store, String(args.collection))
          const matched = Array.from(map.values()).filter((doc) => matchesWhere(doc, args.where))
          const sorted = sortDocs(matched, args.sort ?? '-createdAt')
          const result = paginate(sorted, args.limit, args.page, args.pagination ?? true)
          return { ...result, docs: result.docs.map((d) => cloneDoc(d) as T) }
        },

        findOne: async <T extends Document = Document>(args: FindOneArgs): Promise<T | null> => {
          const map = getCollectionMap(store, String(args.collection))
          for (const doc of map.values()) {
            if (matchesWhere(doc, args.where)) return cloneDoc(doc) as T
          }
          return null
        },

        count: async (args) => {
          const map = getCollectionMap(store, String(args.collection))
          let totalDocs = 0
          for (const doc of map.values()) {
            if (matchesWhere(doc, args.where)) totalDocs++
          }
          return { totalDocs }
        },

        create: async (args: CreateArgs) => {
          const map = getCollectionMap(store, String(args.collection))
          const now = new Date().toISOString()
          const id = args.customID ?? (args.data.id as string | number | undefined) ?? randomUUID()
          const doc: Document = {
            ...cloneDoc(args.data),
            id,
            createdAt: (args.data.createdAt as string | undefined) ?? now,
            updatedAt: (args.data.updatedAt as string | undefined) ?? now,
          }
          assertUniqueFields(payload, store, args.collection, doc)
          map.set(String(id), doc)
          persistStore(store)
          return cloneDoc(doc)
        },

        updateOne: async (args: UpdateOneArgs) => {
          const map = getCollectionMap(store, String(args.collection))
          let target: Document | undefined
          if ('id' in args && args.id !== undefined) {
            target = map.get(String(args.id))
          } else if (args.where) {
            for (const doc of map.values()) {
              if (matchesWhere(doc, args.where)) {
                target = doc
                break
              }
            }
          }
          if (!target) {
            return null as unknown as Document
          }
          const updated: Document = {
            ...cloneDoc(target),
            ...cloneDoc(args.data),
            id: target.id,
            updatedAt: new Date().toISOString(),
          }
          assertUniqueFields(payload, store, args.collection, updated, target.id)
          map.set(String(target.id), updated)
          persistStore(store)
          return cloneDoc(updated)
        },

        updateMany: async (args: UpdateManyArgs) => {
          const map = getCollectionMap(store, String(args.collection))
          const matched = sortDocs(
            Array.from(map.values()).filter((doc) => matchesWhere(doc, args.where)),
            args.sort,
          )
          const bounded = args.limit && args.limit > 0 ? matched.slice(0, args.limit) : matched
          const updatedDocs: Document[] = []
          for (const target of bounded) {
            const updated: Document = {
              ...cloneDoc(target),
              ...cloneDoc(args.data),
              id: target.id,
              updatedAt: new Date().toISOString(),
            }
            assertUniqueFields(payload, store, args.collection, updated, target.id)
            map.set(String(target.id), updated)
            updatedDocs.push(cloneDoc(updated))
          }
          persistStore(store)
          return args.returning === false ? null : updatedDocs
        },

        deleteOne: async (args: DeleteOneArgs) => {
          const map = getCollectionMap(store, String(args.collection))
          for (const [key, doc] of map.entries()) {
            if (matchesWhere(doc, args.where)) {
              map.delete(key)
              persistStore(store)
              return cloneDoc(doc)
            }
          }
          return null as unknown as Document
        },

        deleteMany: async (args: DeleteManyArgs) => {
          const map = getCollectionMap(store, String(args.collection))
          let deleted = false
          for (const [key, doc] of map.entries()) {
            if (matchesWhere(doc, args.where)) {
              map.delete(key)
              deleted = true
            }
          }
          if (deleted) persistStore(store)
        },

        upsert: async (args: UpsertArgs) => {
          const map = getCollectionMap(store, String(args.collection))
          let existing: Document | undefined
          for (const doc of map.values()) {
            if (matchesWhere(doc, args.where)) {
              existing = doc
              break
            }
          }
          const now = new Date().toISOString()
          if (existing) {
            const updated: Document = {
              ...cloneDoc(existing),
              ...cloneDoc(args.data),
              id: existing.id,
              updatedAt: now,
            }
            assertUniqueFields(payload, store, args.collection, updated, existing.id)
            map.set(String(existing.id), updated)
            persistStore(store)
            return cloneDoc(updated)
          }
          const id = (args.data.id as string | number | undefined) ?? randomUUID()
          const created: Document = {
            ...cloneDoc(args.data),
            id,
            createdAt: now,
            updatedAt: now,
          }
          assertUniqueFields(payload, store, args.collection, created)
          map.set(String(id), created)
          persistStore(store)
          return cloneDoc(created)
        },

        findDistinct: async (args: Parameters<BaseDatabaseAdapter['findDistinct']>[0]) => {
          const map = getCollectionMap(store, String(args.collection))
          const matched = sortDocs(
            Array.from(map.values()).filter((doc) => matchesWhere(doc, args.where)),
            args.sort,
          )
          const seen = new Set<string>()
          const values: Record<string, unknown>[] = []
          for (const doc of matched) {
            const val = getByPath(doc, args.field)
            const key = JSON.stringify(val ?? null)
            if (!seen.has(key)) {
              seen.add(key)
              values.push({ [args.field]: val })
            }
          }
          const paged = paginate(values, args.limit, args.page, true)
          return {
            hasNextPage: paged.hasNextPage,
            hasPrevPage: paged.hasPrevPage,
            limit: paged.limit,
            nextPage: paged.nextPage,
            page: paged.page ?? 1,
            pagingCounter: paged.pagingCounter,
            prevPage: paged.prevPage,
            totalDocs: paged.totalDocs,
            totalPages: paged.totalPages,
            values: paged.docs,
          }
        },

        updateJobs: async (args: UpdateJobsArgs): Promise<Job[] | null> => {
          const map = getCollectionMap(store, 'payload-jobs')
          let targets: Document[] = []
          if ('id' in args && args.id !== undefined) {
            const one = map.get(String(args.id))
            if (one) targets = [one]
          } else {
            const matched = sortDocs(
              Array.from(map.values()).filter((doc) => matchesWhere(doc, args.where)),
              args.sort,
            )
            targets = args.limit && args.limit > 0 ? matched.slice(0, args.limit) : matched
          }
          const updated: Job[] = []
          for (const target of targets) {
            const nextDoc: Document = {
              ...cloneDoc(target),
              ...cloneDoc(args.data),
              id: target.id,
              updatedAt: new Date().toISOString(),
            }
            map.set(String(target.id), nextDoc)
            updated.push(cloneDoc(nextDoc) as unknown as Job)
          }
          return args.returning === false ? null : updated
        },

        queryDrafts: async <T = Document>(args: QueryDraftsArgs): Promise<PaginatedDocs<T>> => {
          const map = getCollectionMap(store, String(args.collection))
          const matched = Array.from(map.values()).filter((doc) => matchesWhere(doc, args.where))
          const sorted = sortDocs(matched, args.sort ?? '-createdAt')
          const result = paginate(sorted, args.limit, args.page, args.pagination ?? true)
          return { ...result, docs: result.docs.map((d) => cloneDoc(d) as T) }
        },

        findGlobal: async <T extends Record<string, unknown> = Record<string, unknown>>(
          args: FindGlobalArgs,
        ): Promise<T> => {
          const existing = store.globals.get(String(args.slug))
          return (existing ? cloneDoc(existing) : {}) as T
        },

        createGlobal: async <T extends Record<string, unknown> = Record<string, unknown>>(
          args: CreateGlobalArgs<T>,
        ): Promise<T> => {
          const now = new Date().toISOString()
          const doc = {
            ...cloneDoc(args.data),
            id: String(args.slug),
            createdAt: now,
            updatedAt: now,
          }
          store.globals.set(String(args.slug), doc as unknown as Document)
          return cloneDoc(doc) as unknown as T
        },

        updateGlobal: async <T extends Record<string, unknown> = Record<string, unknown>>(
          args: UpdateGlobalArgs<T>,
        ): Promise<T> => {
          const existing = store.globals.get(String(args.slug)) ?? {}
          const doc = {
            ...cloneDoc(existing),
            ...cloneDoc(args.data),
            id: String(args.slug),
            updatedAt: new Date().toISOString(),
          }
          store.globals.set(String(args.slug), doc as unknown as Document)
          return cloneDoc(doc) as unknown as T
        },

        findVersions: async <T = JsonObject>(
          args: FindVersionsArgs,
        ): Promise<PaginatedDocs<TypeWithVersion<T>>> => {
          const map = getVersionMap(store, String(args.collection))
          const matched = Array.from(map.values()).filter((doc) =>
            matchesWhere(doc as unknown as Record<string, unknown>, args.where),
          )
          const sorted = sortDocs(
            matched as unknown as Record<string, unknown>[],
            args.sort ?? '-updatedAt',
          )
          const result = paginate(sorted, args.limit, args.page, args.pagination ?? true)
          return {
            ...result,
            docs: result.docs.map((d) => cloneDoc(d) as unknown as TypeWithVersion<T>),
          }
        },

        createVersion: async <T extends JsonObject = JsonObject>(
          args: CreateVersionArgs<T>,
        ): Promise<TypeWithVersion<T>> => {
          const map = getVersionMap(store, String(args.collectionSlug))
          const id = randomUUID()
          const doc: TypeWithVersion<Record<string, unknown>> = {
            id,
            parent: args.parent,
            version: cloneDoc(args.versionData) as Record<string, unknown>,
            createdAt: args.createdAt,
            updatedAt: args.updatedAt,
            latest: true,
            publishedLocale: args.publishedLocale,
          }
          map.set(id, doc)
          return cloneDoc(doc) as unknown as TypeWithVersion<T>
        },

        updateVersion: async <T extends JsonObject = JsonObject>(
          args: UpdateVersionArgs<T>,
        ): Promise<TypeWithVersion<T>> => {
          const map = getVersionMap(store, String(args.collection))
          let target: TypeWithVersion<Record<string, unknown>> | undefined
          if ('id' in args && args.id !== undefined) {
            target = map.get(String(args.id))
          } else if (args.where) {
            for (const doc of map.values()) {
              if (matchesWhere(doc as unknown as Record<string, unknown>, args.where)) {
                target = doc
                break
              }
            }
          }
          if (!target) return null as unknown as TypeWithVersion<T>
          const updated: TypeWithVersion<Record<string, unknown>> = {
            ...cloneDoc(target),
            ...cloneDoc(args.versionData as unknown as Record<string, unknown>),
            id: target.id,
          }
          map.set(String(target.id), updated)
          return cloneDoc(updated) as unknown as TypeWithVersion<T>
        },

        deleteVersions: async (args: DeleteVersionsArgs) => {
          const map = getVersionMap(store, String(args.collection))
          for (const [key, doc] of map.entries()) {
            if (matchesWhere(doc as unknown as Record<string, unknown>, args.where)) {
              map.delete(key)
            }
          }
        },

        countVersions: async (args) => {
          const map = getVersionMap(store, String(args.collection))
          let totalDocs = 0
          for (const doc of map.values()) {
            if (matchesWhere(doc as unknown as Record<string, unknown>, args.where)) totalDocs++
          }
          return { totalDocs }
        },

        findGlobalVersions: async <T = JsonObject>(
          args: FindGlobalVersionsArgs,
        ): Promise<PaginatedDocs<TypeWithVersion<T>>> => {
          const map = getGlobalVersionMap(store, String(args.global))
          const matched = Array.from(map.values()).filter((doc) =>
            matchesWhere(doc as unknown as Record<string, unknown>, args.where),
          )
          const sorted = sortDocs(
            matched as unknown as Record<string, unknown>[],
            args.sort ?? '-updatedAt',
          )
          const result = paginate(sorted, args.limit, args.page, args.pagination ?? true)
          return {
            ...result,
            docs: result.docs.map((d) => cloneDoc(d) as unknown as TypeWithVersion<T>),
          }
        },

        createGlobalVersion: async <T extends JsonObject = JsonObject>(
          args: CreateGlobalVersionArgs<T>,
        ): Promise<Omit<TypeWithVersion<T>, 'parent'>> => {
          const map = getGlobalVersionMap(store, String(args.globalSlug))
          const id = randomUUID()
          const doc: TypeWithVersion<Record<string, unknown>> = {
            id,
            parent: String(args.globalSlug),
            version: cloneDoc(args.versionData) as Record<string, unknown>,
            createdAt: args.createdAt,
            updatedAt: args.updatedAt,
            latest: true,
            publishedLocale: args.publishedLocale,
          }
          map.set(id, doc)
          return cloneDoc(doc) as unknown as Omit<TypeWithVersion<T>, 'parent'>
        },

        updateGlobalVersion: async <T extends JsonObject = JsonObject>(
          args: UpdateGlobalVersionArgs<T>,
        ): Promise<TypeWithVersion<T>> => {
          const map = getGlobalVersionMap(store, String(args.global))
          let target: TypeWithVersion<Record<string, unknown>> | undefined
          if ('id' in args && args.id !== undefined) {
            target = map.get(String(args.id))
          } else if (args.where) {
            for (const doc of map.values()) {
              if (matchesWhere(doc as unknown as Record<string, unknown>, args.where)) {
                target = doc
                break
              }
            }
          }
          if (!target) return null as unknown as TypeWithVersion<T>
          const updated: TypeWithVersion<Record<string, unknown>> = {
            ...cloneDoc(target),
            ...cloneDoc(args.versionData as unknown as Record<string, unknown>),
            id: target.id,
          }
          map.set(String(target.id), updated)
          return cloneDoc(updated) as unknown as TypeWithVersion<T>
        },

        countGlobalVersions: async (args) => {
          const map = getGlobalVersionMap(store, String(args.global))
          let totalDocs = 0
          for (const doc of map.values()) {
            if (matchesWhere(doc as unknown as Record<string, unknown>, args.where)) totalDocs++
          }
          return { totalDocs }
        },
      })

      return adapter
    },
  }
}
