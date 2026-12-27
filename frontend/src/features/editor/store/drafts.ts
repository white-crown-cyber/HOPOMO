// IndexedDB-backed draft storage for the editor.
// Drafts live on the device only and survive reloads so an in-progress
// edit is never lost. One draft per project id, versioned by schemaVersion.

const DB_NAME = 'hopomo-editor-drafts'
const STORE_NAME = 'drafts'
const DB_VERSION = 1

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return dbPromise
}

export interface DraftRecord {
  id: string
  schemaVersion: number
  project: unknown
  savedAt: number
}

export async function saveDraft(project: unknown): Promise<void> {
  const db = await openDb()
  const record: DraftRecord = {
    id: (project as { id?: string }).id ?? 'default',
    schemaVersion: 1,
    project,
    savedAt: Date.now(),
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(record)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function loadDraft(projectId: string): Promise<unknown | null> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const request = tx.objectStore(STORE_NAME).get(projectId)
    request.onsuccess = () => resolve(request.result ?? null)
    request.onerror = () => reject(tx.error)
  })
}

export async function deleteDraft(projectId: string): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).delete(projectId)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}
