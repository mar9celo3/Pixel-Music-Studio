/**
 * IndexedDB storage repository for custom character spritesheets (Blob binaries)
 * and custom character library metadata.
 *
 * Strictly keeps large PNG/WEBP spritesheet binaries OUT of localStorage.
 * Falls back gracefully to an in-memory map if IndexedDB is unavailable.
 */

import type {
  CharacterLibraryItem,
  CustomSpritesheetAssetRecord,
} from '../types/spritesheet';

const DB_NAME = 'pixel_music_studio_characters_db_v1';
const DB_VERSION = 1;
const STORE_CHARACTERS = 'custom_characters';
const STORE_SPRITESHEETS = 'spritesheet_blobs';

export interface ICharacterAssetStorage {
  listCustomCharacters(): Promise<CharacterLibraryItem[]>;
  saveCustomCharacter(item: CharacterLibraryItem, blob: Blob): Promise<void>;
  relinkSpritesheetBlob(libraryId: string, blob: Blob, fileName: string): Promise<void>;
  getSpritesheetBlob(libraryId: string): Promise<Blob | null>;
  deleteCustomCharacter(libraryId: string): Promise<void>;
  hasSpritesheetBlob(libraryId: string): Promise<boolean>;
}

class MemoryCharacterAssetStorage implements ICharacterAssetStorage {
  private items = new Map<string, CharacterLibraryItem>();
  private blobs = new Map<string, CustomSpritesheetAssetRecord>();

  async listCustomCharacters(): Promise<CharacterLibraryItem[]> {
    return Array.from(this.items.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveCustomCharacter(item: CharacterLibraryItem, blob: Blob): Promise<void> {
    this.items.set(item.id, item);
    this.blobs.set(item.id, {
      libraryId: item.id,
      blob,
      fileName: item.spritesheet.fileName,
      mimeType: blob.type || item.spritesheet.mimeType,
      updatedAt: new Date().toISOString(),
    });
  }

  async relinkSpritesheetBlob(libraryId: string, blob: Blob, fileName: string): Promise<void> {
    this.blobs.set(libraryId, {
      libraryId,
      blob,
      fileName,
      mimeType: blob.type || 'image/png',
      updatedAt: new Date().toISOString(),
    });
  }

  async getSpritesheetBlob(libraryId: string): Promise<Blob | null> {
    return this.blobs.get(libraryId)?.blob ?? null;
  }

  async deleteCustomCharacter(libraryId: string): Promise<void> {
    this.items.delete(libraryId);
    this.blobs.delete(libraryId);
  }

  async hasSpritesheetBlob(libraryId: string): Promise<boolean> {
    return this.blobs.has(libraryId);
  }
}

class IndexedDbCharacterAssetStorage implements ICharacterAssetStorage {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private fallback = new MemoryCharacterAssetStorage();

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_CHARACTERS)) {
          db.createObjectStore(STORE_CHARACTERS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_SPRITESHEETS)) {
          db.createObjectStore(STORE_SPRITESHEETS, { keyPath: 'libraryId' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
    });

    return this.dbPromise;
  }

  async listCustomCharacters(): Promise<CharacterLibraryItem[]> {
    try {
      const db = await this.openDb();
      return await new Promise<CharacterLibraryItem[]>((resolve, reject) => {
        const tx = db.transaction(STORE_CHARACTERS, 'readonly');
        const req = tx.objectStore(STORE_CHARACTERS).getAll();
        req.onsuccess = () => {
          const rows = (req.result as CharacterLibraryItem[]) ?? [];
          resolve(rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      return this.fallback.listCustomCharacters();
    }
  }

  async saveCustomCharacter(item: CharacterLibraryItem, blob: Blob): Promise<void> {
    try {
      const db = await this.openDb();
      const record: CustomSpritesheetAssetRecord = {
        libraryId: item.id,
        blob,
        fileName: item.spritesheet.fileName,
        mimeType: blob.type || item.spritesheet.mimeType,
        updatedAt: new Date().toISOString(),
      };
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_CHARACTERS, STORE_SPRITESHEETS], 'readwrite');
        tx.objectStore(STORE_CHARACTERS).put(item);
        tx.objectStore(STORE_SPRITESHEETS).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      await this.fallback.saveCustomCharacter(item, blob);
    }
  }

  async relinkSpritesheetBlob(libraryId: string, blob: Blob, fileName: string): Promise<void> {
    try {
      const db = await this.openDb();
      const record: CustomSpritesheetAssetRecord = {
        libraryId,
        blob,
        fileName,
        mimeType: blob.type || 'image/png',
        updatedAt: new Date().toISOString(),
      };
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_SPRITESHEETS, 'readwrite');
        tx.objectStore(STORE_SPRITESHEETS).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      await this.fallback.relinkSpritesheetBlob(libraryId, blob, fileName);
    }
  }

  async getSpritesheetBlob(libraryId: string): Promise<Blob | null> {
    try {
      const db = await this.openDb();
      return await new Promise<Blob | null>((resolve, reject) => {
        const tx = db.transaction(STORE_SPRITESHEETS, 'readonly');
        const req = tx.objectStore(STORE_SPRITESHEETS).get(libraryId);
        req.onsuccess = () => {
          const rec = req.result as CustomSpritesheetAssetRecord | undefined;
          resolve(rec?.blob ?? null);
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      return this.fallback.getSpritesheetBlob(libraryId);
    }
  }

  async deleteCustomCharacter(libraryId: string): Promise<void> {
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_CHARACTERS, STORE_SPRITESHEETS], 'readwrite');
        tx.objectStore(STORE_CHARACTERS).delete(libraryId);
        tx.objectStore(STORE_SPRITESHEETS).delete(libraryId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      await this.fallback.deleteCustomCharacter(libraryId);
    }
  }

  async hasSpritesheetBlob(libraryId: string): Promise<boolean> {
    const blob = await this.getSpritesheetBlob(libraryId);
    return blob !== null;
  }
}

let sharedCharacterStorage: ICharacterAssetStorage | null = null;

export function getCharacterAssetStorage(): ICharacterAssetStorage {
  if (!sharedCharacterStorage) {
    sharedCharacterStorage = new IndexedDbCharacterAssetStorage();
  }
  return sharedCharacterStorage;
}
