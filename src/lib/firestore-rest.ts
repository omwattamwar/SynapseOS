const PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
  "synapseos-2cc86";

const BASE_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

interface FirestoreValue {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  stringValue?: string;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ("nullValue" in val) return null;
  if ("booleanValue" in val) return val.booleanValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("timestampValue" in val) return val.timestampValue;
  if ("stringValue" in val) return val.stringValue;
  if ("arrayValue" in val) {
    return (val.arrayValue?.values || []).map((v) => decodeFirestoreValue(v));
  }
  if ("mapValue" in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

export async function getFirestoreDocWithToken(
  collectionPath: string,
  docId: string,
  idToken: string
): Promise<Record<string, unknown> | null> {
  const url = `${BASE_URL}/${encodeURIComponent(collectionPath)}/${encodeURIComponent(docId)}`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
    cache: "no-store",
  });

  if (res.status === 404) {
    return null;
  }
  if (res.status === 403 || res.status === 401) {
    throw new Error("permission-denied");
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Firestore REST error (${res.status}): ${text}`);
  }

  const json = (await res.json()) as { fields?: Record<string, FirestoreValue> };
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(json.fields || {})) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}
