"use client";

export interface OfflineQrSessionPayload {
  id: string;
  queuedAt: string;
  dropOffId: string;
  dropOffName: string;
  submissionChannel: "iot_qr" | "event_master_qr";
  distanceKm: number;
  durationSec: number;
  routePolyline: string;
  wasteCategory: "pet_plastic" | "mixed_residue";
  wasteSize?: "small" | "medium" | "full" | "iot_exact";
  weightKg: number;
  qrReceiptCode: string;
  eventId?: string;
  passedHotspotId?: string;
  linerFillPercent?: number;
  userLat?: number;
  userLng?: number;
}

const DB_NAME = "jogging-offline-queue";
const STORE_NAME = "pending_qr_sessions";
const DB_VERSION = 1;

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB tidak tersedia pada browser ini."));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Gagal membuka IndexedDB."));
  });
}

export async function enqueueOfflineQrSession(
  payload: Omit<OfflineQrSessionPayload, "id" | "queuedAt">,
): Promise<OfflineQrSessionPayload> {
  const db = await openQueueDb();
  const record: OfflineQrSessionPayload = {
    ...payload,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    queuedAt: new Date().toISOString(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Gagal menyimpan antrean luring."));
    };
  });
}

export async function listOfflineQrSessions(): Promise<OfflineQrSessionPayload[]> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return [];
  try {
    const db = await openQueueDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        db.close();
        resolve((req.result as OfflineQrSessionPayload[]) ?? []);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return [];
  }
}

export async function removeOfflineQrSession(id: string): Promise<void> {
  const db = await openQueueDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Gagal menghapus item antrean."));
    };
  });
}
