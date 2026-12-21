import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { CommunityReport, EmpiricalAtom } from '../types/schema';
import {
  ContextualLayerData,
  FeedStatusMetadata,
  NormalizedIncident,
  ObservedWeather,
  PreventionOverrideRecord,
} from '../types/incidents';

interface CachedIncidentsBundle {
  cityId: string;
  current: NormalizedIncident[];
  historical: NormalizedIncident[];
  meta: FeedStatusMetadata;
  savedAt: string;
}

interface PathToZeroDB extends DBSchema {
  reports: {
    key: string;
    value: CommunityReport;
  };
  atoms: {
    key: string;
    value: EmpiricalAtom;
  };
  followed: {
    key: string;
    value: { id: string; kind: string; label: string; followedAt: string };
  };
  importedDatasets: {
    key: string;
    value: {
      id: string;
      name: string;
      rowCount: number;
      importedAt: string;
      format: string;
      preview: Record<string, unknown>[];
    };
  };
  incidentCache: {
    key: string;
    value: CachedIncidentsBundle;
  };
  layersCache: {
    key: string;
    value: { cityId: string; data: ContextualLayerData };
  };
  weatherCache: {
    key: string;
    value: { cacheKey: string; weather: ObservedWeather };
  };
  preventionOverrides: {
    key: string;
    value: PreventionOverrideRecord;
  };
}

let dbPromise: Promise<IDBPDatabase<PathToZeroDB>> | null = null;

function getDB(): Promise<IDBPDatabase<PathToZeroDB>> {
  if (!dbPromise) {
    dbPromise = openDB<PathToZeroDB>('path-to-zero-atlas', 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('reports')) {
          db.createObjectStore('reports', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('atoms')) {
          db.createObjectStore('atoms', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('followed')) {
          db.createObjectStore('followed', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('importedDatasets')) {
          db.createObjectStore('importedDatasets', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('incidentCache')) {
          db.createObjectStore('incidentCache', { keyPath: 'cityId' });
        }
        if (!db.objectStoreNames.contains('layersCache')) {
          db.createObjectStore('layersCache', { keyPath: 'cityId' });
        }
        if (!db.objectStoreNames.contains('weatherCache')) {
          db.createObjectStore('weatherCache', { keyPath: 'cacheKey' });
        }
        if (!db.objectStoreNames.contains('preventionOverrides')) {
          db.createObjectStore('preventionOverrides', { keyPath: 'incidentId' });
        }
      },
    });
  }
  return dbPromise;
}

export async function loadPersistedReports(): Promise<CommunityReport[]> {
  try {
    const db = await getDB();
    return await db.getAll('reports');
  } catch {
    return [];
  }
}

export async function saveReport(report: CommunityReport): Promise<void> {
  try {
    const db = await getDB();
    await db.put('reports', report);
  } catch {
    // Graceful fallback when IndexedDB is restricted
  }
}

export async function loadPersistedAtoms(): Promise<EmpiricalAtom[]> {
  try {
    const db = await getDB();
    return await db.getAll('atoms');
  } catch {
    return [];
  }
}

export async function saveAtom(atom: EmpiricalAtom): Promise<void> {
  try {
    const db = await getDB();
    await db.put('atoms', atom);
  } catch {
    // Graceful fallback
  }
}

export async function loadFollowedItems(): Promise<
  { id: string; kind: string; label: string; followedAt: string }[]
> {
  try {
    const db = await getDB();
    return await db.getAll('followed');
  } catch {
    return [];
  }
}

export async function toggleFollowedItem(item: {
  id: string;
  kind: string;
  label: string;
}): Promise<boolean> {
  try {
    const db = await getDB();
    const existing = await db.get('followed', item.id);
    if (existing) {
      await db.delete('followed', item.id);
      return false;
    }
    await db.put('followed', { ...item, followedAt: new Date().toISOString() });
    return true;
  } catch {
    return false;
  }
}

export async function loadImportedDatasets(): Promise<
  {
    id: string;
    name: string;
    rowCount: number;
    importedAt: string;
    format: string;
    preview: Record<string, unknown>[];
  }[]
> {
  try {
    const db = await getDB();
    return await db.getAll('importedDatasets');
  } catch {
    return [];
  }
}

export async function saveImportedDataset(dataset: {
  id: string;
  name: string;
  rowCount: number;
  importedAt: string;
  format: string;
  preview: Record<string, unknown>[];
}): Promise<void> {
  try {
    const db = await getDB();
    await db.put('importedDatasets', dataset);
  } catch {
    // Graceful fallback
  }
}

export async function loadCachedIncidents(
  cityId: string
): Promise<CachedIncidentsBundle | undefined> {
  try {
    const db = await getDB();
    return await db.get('incidentCache', cityId);
  } catch {
    return undefined;
  }
}

export async function saveCachedIncidents(bundle: CachedIncidentsBundle): Promise<void> {
  try {
    const db = await getDB();
    await db.put('incidentCache', bundle);
  } catch {
    // Graceful fallback
  }
}

export async function loadCachedLayers(
  cityId: string
): Promise<ContextualLayerData | undefined> {
  try {
    const db = await getDB();
    const row = await db.get('layersCache', cityId);
    return row?.data;
  } catch {
    return undefined;
  }
}

export async function saveCachedLayers(
  cityId: string,
  data: ContextualLayerData
): Promise<void> {
  try {
    const db = await getDB();
    await db.put('layersCache', { cityId, data });
  } catch {
    // Graceful fallback
  }
}

export async function loadCachedWeather(
  cacheKey: string
): Promise<ObservedWeather | undefined> {
  try {
    const db = await getDB();
    const row = await db.get('weatherCache', cacheKey);
    return row?.weather;
  } catch {
    return undefined;
  }
}

export async function saveCachedWeather(
  cacheKey: string,
  weather: ObservedWeather
): Promise<void> {
  try {
    const db = await getDB();
    await db.put('weatherCache', { cacheKey, weather });
  } catch {
    // Graceful fallback
  }
}

export async function loadPreventionOverrides(): Promise<Map<string, PreventionOverrideRecord>> {
  try {
    const db = await getDB();
    const rows = await db.getAll('preventionOverrides');
    return new Map(rows.map((r) => [r.incidentId, r]));
  } catch {
    return new Map();
  }
}

export async function savePreventionOverride(rec: PreventionOverrideRecord): Promise<void> {
  try {
    const db = await getDB();
    await db.put('preventionOverrides', rec);
  } catch {
    // Graceful fallback
  }
}
