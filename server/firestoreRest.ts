import fs from 'node:fs';
import path from 'node:path';

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig: FirebaseAppletConfig = JSON.parse(
  fs.readFileSync(configPath, 'utf8')
);

const PROJECT_ID = firebaseConfig.projectId;
const DATABASE_ID = firebaseConfig.firestoreDatabaseId || '(default)';
const API_KEY = firebaseConfig.apiKey;

const DOCS_ROOT_PATH = `projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;
const FIRESTORE_BASE_URL = `https://firestore.googleapis.com/v1/${DOCS_ROOT_PATH}`;

export interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName?: string;
  idToken: string;
}

type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null };

function encodeValue(val: unknown): FirestoreValue {
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number' && Number.isInteger(val)) {
    return { integerValue: String(val) };
  }
  if (val === null || val === undefined) return { nullValue: null };
  return { stringValue: String(val) };
}

function decodeValue(val: Record<string, unknown> | undefined): unknown {
  if (!val) return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  return null;
}

export function decodeDocument(docObj: {
  name: string;
  fields?: Record<string, Record<string, unknown>>;
}): Record<string, unknown> {
  const parts = docObj.name.split('/');
  const id = parts[parts.length - 1];
  const out: Record<string, unknown> = { id };
  if (docObj.fields) {
    for (const [k, v] of Object.entries(docObj.fields)) {
      out[k] = decodeValue(v);
    }
  }
  return out;
}

export async function verifyFirebaseBearerToken(
  authHeader: string | undefined
): Promise<VerifiedCaller> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Missing Authorization: Bearer <firebase_id_token> header.');
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192) {
    throw new Error('Invalid bearer token.');
  }

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(API_KEY)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token verification failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as {
    users?: Array<{
      localId: string;
      email?: string;
      emailVerified?: boolean;
      displayName?: string;
    }>;
  };
  const user = data.users?.[0];
  if (!user || !user.localId) {
    throw new Error('No authenticated user found for token.');
  }
  if (!user.emailVerified) {
    throw new Error('Verified email account is required.');
  }

  return {
    uid: user.localId,
    email: user.email || '',
    emailVerified: Boolean(user.emailVerified),
    displayName: user.displayName,
    idToken,
  };
}

export async function runOwnerQuery(
  caller: VerifiedCaller,
  collectionId: string,
  parentRelativePath = '',
  limitCount = 100
): Promise<Array<Record<string, unknown>>> {
  const targetUrl = parentRelativePath
    ? `${FIRESTORE_BASE_URL}/${parentRelativePath}:runQuery`
    : `${FIRESTORE_BASE_URL}:runQuery`;

  const res = await fetch(targetUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${caller.idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'ownerId' },
            op: 'EQUAL',
            value: { stringValue: caller.uid },
          },
        },
        limit: limitCount,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore query failed (${res.status}): ${errText}`);
  }

  const rows = (await res.json()) as Array<{
    document?: { name: string; fields?: Record<string, Record<string, unknown>> };
  }>;

  return rows
    .filter((r) => Boolean(r.document))
    .map((r) => decodeDocument(r.document!));
}

export async function getSingleDoc(
  caller: VerifiedCaller,
  relativePath: string
): Promise<Record<string, unknown> | null> {
  const res = await fetch(`${FIRESTORE_BASE_URL}/${relativePath}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${caller.idToken}`,
    },
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore get failed (${res.status}): ${errText}`);
  }

  const docObj = (await res.json()) as {
    name: string;
    fields?: Record<string, Record<string, unknown>>;
  };
  return decodeDocument(docObj);
}

export interface CommitWriteSpec {
  mode: 'create' | 'update';
  relativePath: string;
  fields: Record<string, unknown>;
  updateMaskFields?: string[];
  serverTimestampFields: string[];
}

export async function commitWrites(
  caller: VerifiedCaller,
  writes: CommitWriteSpec[]
): Promise<void> {
  const formattedWrites = writes.map((w) => {
    const encodedFields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(w.fields)) {
      encodedFields[k] = encodeValue(v);
    }

    const writeObj: Record<string, unknown> = {
      update: {
        name: `${DOCS_ROOT_PATH}/${w.relativePath}`,
        fields: encodedFields,
      },
      currentDocument: { exists: w.mode === 'update' },
    };

    if (w.mode === 'update' && w.updateMaskFields && w.updateMaskFields.length > 0) {
      writeObj.updateMask = { fieldPaths: w.updateMaskFields };
    }

    if (w.serverTimestampFields.length > 0) {
      writeObj.updateTransforms = w.serverTimestampFields.map((fieldPath) => ({
        fieldPath,
        setToServerValue: 'REQUEST_TIME',
      }));
    }

    return writeObj;
  });

  const res = await fetch(`${FIRESTORE_BASE_URL}:commit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${caller.idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes: formattedWrites }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore commit failed (${res.status}): ${errText}`);
  }
}
