/**
 * sceneStorage — IndexedDB persistence repository for Stage 4 custom backgrounds & layered scenarios.
 * Stores raw image Blobs strictly in IndexedDB (never in localStorage).
 * Includes graceful in-memory fallback when IndexedDB is unavailable.
 */

import type { SceneLibraryItem } from '../types/scene';

const DB_NAME = 'pixel_music_studio_scenes_db_v1';
const DB_VERSION = 1;
const STORE_SCENES = 'custom_scenes';
const STORE_BLOBS = 'scene_blobs';

export interface StoredSceneBlobRecord {
  blobId: string;
  sceneId: string;
  fileName: string;
  mimeType: string;
  blob: Blob;
  updatedAt: string;
}

export interface ISceneAssetStorage {
  listCustomScenes(): Promise<SceneLibraryItem[]>;
  saveCustomScene(
    item: SceneLibraryItem,
    blobs: Array<{ blobId: string; fileName: string; blob: Blob }>,
  ): Promise<void>;
  updateCustomSceneMeta(item: SceneLibraryItem): Promise<void>;
  getBlob(blobId: string): Promise<Blob | null>;
  hasBlob(blobId: string): Promise<boolean>;
  saveRelinkedBlob(blobId: string, sceneId: string, fileName: string, blob: Blob): Promise<void>;
  deleteCustomScene(sceneId: string, blobIds: string[]): Promise<void>;
}

class MemorySceneStorage implements ISceneAssetStorage {
  private scenes = new Map<string, SceneLibraryItem>();
  private blobs = new Map<string, Blob>();

  async listCustomScenes(): Promise<SceneLibraryItem[]> {
    return Array.from(this.scenes.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveCustomScene(
    item: SceneLibraryItem,
    blobs: Array<{ blobId: string; fileName: string; blob: Blob }>,
  ): Promise<void> {
    this.scenes.set(item.id, item);
    for (const b of blobs) {
      this.blobs.set(b.blobId, b.blob);
    }
  }

  async updateCustomSceneMeta(item: SceneLibraryItem): Promise<void> {
    this.scenes.set(item.id, item);
  }

  async getBlob(blobId: string): Promise<Blob | null> {
    return this.blobs.get(blobId) ?? null;
  }

  async hasBlob(blobId: string): Promise<boolean> {
    return this.blobs.has(blobId);
  }

  async saveRelinkedBlob(blobId: string, _sceneId: string, _fileName: string, blob: Blob): Promise<void> {
    this.blobs.set(blobId, blob);
  }

  async deleteCustomScene(sceneId: string, blobIds: string[]): Promise<void> {
    this.scenes.delete(sceneId);
    for (const id of blobIds) {
      this.blobs.delete(id);
    }
  }
}

class IndexedDbSceneStorage implements ISceneAssetStorage {
  private fallback = new MemorySceneStorage();
  private dbPromise: Promise<IDBDatabase | null> | null = null;

  private openDb(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_SCENES)) {
            db.createObjectStore(STORE_SCENES, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORE_BLOBS)) {
            db.createObjectStore(STORE_BLOBS, { keyPath: 'blobId' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  async listCustomScenes(): Promise<SceneLibraryItem[]> {
    const db = await this.openDb();
    if (!db) return this.fallback.listCustomScenes();

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_SCENES, 'readonly');
        const req = tx.objectStore(STORE_SCENES).getAll();
        req.onsuccess = () => {
          const items = Array.isArray(req.result) ? (req.result as SceneLibraryItem[]) : [];
          resolve(items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  async saveCustomScene(
    item: SceneLibraryItem,
    blobs: Array<{ blobId: string; fileName: string; blob: Blob }>,
  ): Promise<void> {
    const db = await this.openDb();
    if (!db) {
      await this.fallback.saveCustomScene(item, blobs);
      return;
    }

    const now = new Date().toISOString();
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction([STORE_SCENES, STORE_BLOBS], 'readwrite');
        tx.objectStore(STORE_SCENES).put(item);
        const blobStore = tx.objectStore(STORE_BLOBS);
        for (const entry of blobs) {
          const rec: StoredSceneBlobRecord = {
            blobId: entry.blobId,
            sceneId: item.id,
            fileName: entry.fileName,
            mimeType: entry.blob.type || 'image/png',
            blob: entry.blob,
            updatedAt: now,
          };
          blobStore.put(rec);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Error al guardar escenario en IndexedDB.'));
      } catch (err) {
        reject(err);
      }
    });
  }

  async updateCustomSceneMeta(item: SceneLibraryItem): Promise<void> {
    const db = await this.openDb();
    if (!db) {
      await this.fallback.updateCustomSceneMeta(item);
      return;
    }
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_SCENES, 'readwrite');
        tx.objectStore(STORE_SCENES).put(item);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('No se pudo actualizar el escenario.'));
      } catch (err) {
        reject(err);
      }
    });
  }

  async getBlob(blobId: string): Promise<Blob | null> {
    const db = await this.openDb();
    if (!db) return this.fallback.getBlob(blobId);

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_BLOBS, 'readonly');
        const req = tx.objectStore(STORE_BLOBS).get(blobId);
        req.onsuccess = () => {
          const rec = req.result as StoredSceneBlobRecord | undefined;
          resolve(rec?.blob ?? null);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async hasBlob(blobId: string): Promise<boolean> {
    const blob = await this.getBlob(blobId);
    return blob !== null;
  }

  async saveRelinkedBlob(blobId: string, sceneId: string, fileName: string, blob: Blob): Promise<void> {
    const db = await this.openDb();
    if (!db) {
      await this.fallback.saveRelinkedBlob(blobId, sceneId, fileName, blob);
      return;
    }
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_BLOBS, 'readwrite');
        const rec: StoredSceneBlobRecord = {
          blobId,
          sceneId,
          fileName,
          mimeType: blob.type || 'image/png',
          blob,
          updatedAt: new Date().toISOString(),
        };
        tx.objectStore(STORE_BLOBS).put(rec);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('No se pudo revincular el recurso.'));
      } catch (err) {
        reject(err);
      }
    });
  }

  async deleteCustomScene(sceneId: string, blobIds: string[]): Promise<void> {
    const db = await this.openDb();
    if (!db) {
      await this.fallback.deleteCustomScene(sceneId, blobIds);
      return;
    }
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction([STORE_SCENES, STORE_BLOBS], 'readwrite');
        tx.objectStore(STORE_SCENES).delete(sceneId);
        const blobStore = tx.objectStore(STORE_BLOBS);
        for (const id of blobIds) {
          blobStore.delete(id);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

let singletonStorage: ISceneAssetStorage | null = null;

export function getSceneAssetStorage(): ISceneAssetStorage {
  if (!singletonStorage) {
    singletonStorage = new IndexedDbSceneStorage();
  }
  return singletonStorage;
}
