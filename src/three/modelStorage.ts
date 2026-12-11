import {
  AutoRigCalibration,
  clampEngineBayOffset,
  DEFAULT_AUTO_RIG_CALIBRATION,
  normalizeYawDeg,
} from '../domain/autoRigLogic';

const DB_NAME = 'accent-3d-studio-vault-v1';
const STORE_NAME = 'custom-models';
const PRIMARY_SLOT_ID = 'primary-accent-glb';

export interface SavedCustomGlbRecord {
  id: string;
  fileName: string;
  byteLength: number;
  savedAt: string;
  glbBuffer: ArrayBuffer;
  calibration: AutoRigCalibration;
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open offline model vault.'));
  });
}

export async function saveCustomGlbToVault(
  fileName: string,
  glbBuffer: ArrayBuffer,
  calibration: AutoRigCalibration = DEFAULT_AUTO_RIG_CALIBRATION,
): Promise<SavedCustomGlbRecord> {
  const db = await openVaultDb();
  const record: SavedCustomGlbRecord = {
    id: PRIMARY_SLOT_ID,
    fileName,
    byteLength: glbBuffer.byteLength,
    savedAt: new Date().toISOString(),
    glbBuffer,
    calibration: {
      yawOffsetDeg: normalizeYawDeg(calibration.yawOffsetDeg),
      roleOverrides: { ...calibration.roleOverrides },
      engineBayOffset: clampEngineBayOffset(calibration.engineBayOffset),
    },
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Could not save 3D model to offline storage.'));
    };
  });
}

export async function loadCustomGlbFromVault(): Promise<SavedCustomGlbRecord | null> {
  try {
    const db = await openVaultDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(PRIMARY_SLOT_ID);
      req.onsuccess = () => {
        db.close();
        const result = req.result as SavedCustomGlbRecord | undefined;
        if (!result || !(result.glbBuffer instanceof ArrayBuffer) || result.glbBuffer.byteLength === 0) {
          resolve(null);
          return;
        }
        resolve({
          ...result,
          calibration: {
            yawOffsetDeg: normalizeYawDeg(result.calibration?.yawOffsetDeg ?? 0),
            roleOverrides: { ...(result.calibration?.roleOverrides ?? {}) },
            engineBayOffset: clampEngineBayOffset(result.calibration?.engineBayOffset ?? {}),
          },
        });
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error('Could not read offline model vault.'));
      };
    });
  } catch {
    return null;
  }
}

export async function updateVaultCalibration(
  calibration: AutoRigCalibration,
): Promise<boolean> {
  try {
    const existing = await loadCustomGlbFromVault();
    if (!existing) return false;
    await saveCustomGlbToVault(existing.fileName, existing.glbBuffer, calibration);
    return true;
  } catch {
    return false;
  }
}

export async function clearCustomGlbVault(): Promise<void> {
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(PRIMARY_SLOT_ID);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to clear saved model.'));
      };
    });
  } catch {
    // Best-effort clear when IndexedDB is unavailable
  }
}
