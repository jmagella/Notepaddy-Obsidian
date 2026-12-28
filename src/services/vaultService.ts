import { Note, Reminder, VaultBase, VaultCanvas, VaultFile, VaultImage } from '../types';
import { parseObsidianNote, serializeObsidianNote } from '../utils/markdown';

const DB_NAME = 'notepaddy_obsidian_vault_db';
const STORE_NAME = 'handles';
const VAULT_HANDLE_KEY = 'last_vault_handle';
const REMINDERS_FILENAME = '.notepaddy-reminders.json';

const IGNORED_DIRS = new Set(['.obsidian', '.git', '.trash', '.notepaddy', 'node_modules', '.DS_Store']);
const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;
const ATTACHMENT_EXT_RE = /\.(pdf|stl|3dm)$/i;

let activeBlobUrls: string[] = [];

export function revokeVaultBlobUrls() {
  activeBlobUrls.forEach((u) => URL.revokeObjectURL(u));
  activeBlobUrls = [];
}

function registerBlobUrl(file: File, forcedMime?: string): string {
  const blob = forcedMime && file.type !== forcedMime ? new Blob([file], { type: forcedMime }) : file;
  const url = URL.createObjectURL(blob);
  activeBlobUrls.push(url);
  return url;
}

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

function openHandleDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveVaultHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  try {
    const db = await openHandleDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(handle, VAULT_HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // IndexedDB may be unavailable on opaque file:// origins; safe to ignore
  }
}

export async function loadSavedVaultHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await openHandleDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(VAULT_HANDLE_KEY);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function clearSavedVaultHandle(): Promise<void> {
  try {
    const db = await openHandleDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(VAULT_HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function verifyVaultPermission(
  handle: FileSystemDirectoryHandle,
  requestIfNeeded = true
): Promise<boolean> {
  try {
    const opts = { mode: 'readwrite' as const };
    if (handle.queryPermission && (await handle.queryPermission(opts)) === 'granted') {
      return true;
    }
    if (requestIfNeeded && handle.requestPermission) {
      return (await handle.requestPermission(opts)) === 'granted';
    }
    return false;
  } catch {
    return false;
  }
}

export async function pickVaultDirectory(): Promise<FileSystemDirectoryHandle> {
  if (!window.showDirectoryPicker) {
    throw new Error('File System Access API is not supported in this browser.');
  }
  const handle = await window.showDirectoryPicker({
    id: 'obsidian-vault',
    mode: 'readwrite',
  });
  await saveVaultHandle(handle);
  return handle;
}

export async function readVaultNotes(
  dirHandle: FileSystemDirectoryHandle
): Promise<{
  notes: Note[];
  folders: string[];
  imageMap: Map<string, string>;
  vaultImages: VaultImage[];
  vaultBases: VaultBase[];
  vaultCanvases: VaultCanvas[];
  vaultFiles: VaultFile[];
}> {
  revokeVaultBlobUrls();
  const rawMdFiles: Array<{ relPath: string; text: string; lastModified: number }> = [];
  const folders = new Set<string>();
  const imageMap = new Map<string, string>();
  const vaultImages: VaultImage[] = [];
  const vaultBases: VaultBase[] = [];
  const vaultCanvases: VaultCanvas[] = [];
  const vaultFiles: VaultFile[] = [];

  async function walk(handle: FileSystemDirectoryHandle, prefix: string) {
    for await (const entry of handle.values()) {
      if (entry.name.startsWith('.') || IGNORED_DIRS.has(entry.name)) {
        continue;
      }

      if (entry.kind === 'directory') {
        const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
        folders.add(nextPrefix);
        await walk(entry as FileSystemDirectoryHandle, nextPrefix);
      } else if (entry.kind === 'file') {
        const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
        try {
          const file = await (entry as FileSystemFileHandle).getFile();
          const extMatch = entry.name.match(/\.([a-zA-Z0-9]+)$/);
          const ext = (extMatch?.[1] || 'FILE').toUpperCase();
          vaultFiles.push({
            id: relPath,
            name: entry.name.toLowerCase().endsWith('.md') ? entry.name.replace(/\.md$/i, '') : entry.name,
            filePath: relPath,
            folder: prefix,
            ext,
            size: file.size,
            lastModified: file.lastModified,
          });

          if (entry.name.toLowerCase().endsWith('.md')) {
            const text = await file.text();
            rawMdFiles.push({ relPath, text, lastModified: file.lastModified });
          } else if (entry.name.toLowerCase().endsWith('.base')) {
            const text = await file.text();
            vaultBases.push({
              id: relPath,
              name: entry.name.replace(/\.base$/i, ''),
              filePath: relPath,
              folder: prefix,
              rawContent: text,
              lastModified: file.lastModified,
            });
          } else if (entry.name.toLowerCase().endsWith('.canvas')) {
            const text = await file.text();
            vaultCanvases.push({
              id: relPath,
              name: entry.name.replace(/\.canvas$/i, ''),
              filePath: relPath,
              folder: prefix,
              rawContent: text,
              lastModified: file.lastModified,
            });
          } else if (ATTACHMENT_EXT_RE.test(entry.name)) {
            const mime = entry.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : undefined;
            const blobUrl = registerBlobUrl(file, mime);
            imageMap.set(relPath.toLowerCase(), blobUrl);
            if (!imageMap.has(entry.name.toLowerCase())) {
              imageMap.set(entry.name.toLowerCase(), blobUrl);
            }
          } else if (IMAGE_EXT_RE.test(entry.name)) {
            const blobUrl = registerBlobUrl(file);
            imageMap.set(relPath.toLowerCase(), blobUrl);
            if (!imageMap.has(entry.name.toLowerCase())) {
              imageMap.set(entry.name.toLowerCase(), blobUrl);
            }
            vaultImages.push({
              id: relPath,
              name: entry.name.replace(/\.[^.]+$/, ''),
              filePath: relPath,
              folder: prefix,
              url: blobUrl,
              ext,
              size: file.size,
              lastModified: file.lastModified,
            });
          }
        } catch (err) {
          console.warn(`Skipped unreadable file ${entry.name}:`, err);
        }
      }
    }
  }

  await walk(dirHandle, '');

  const notes = rawMdFiles.map((f) => parseObsidianNote(f.relPath, f.text, f.lastModified, imageMap));

  return {
    notes: notes.sort((a, b) => b.updatedAt - a.updatedAt),
    folders: Array.from(folders).sort(),
    imageMap,
    vaultImages: vaultImages.sort((a, b) => b.lastModified - a.lastModified),
    vaultBases: vaultBases.sort((a, b) => a.name.localeCompare(b.name)),
    vaultCanvases: vaultCanvases.sort((a, b) => a.name.localeCompare(b.name)),
    vaultFiles: vaultFiles.sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function createVaultFolder(
  rootHandle: FileSystemDirectoryHandle,
  folderPath: string
): Promise<string> {
  const parts = folderPath
    .replace(/\\/g, '/')
    .split('/')
    .map((p) => p.replace(/[<>:"|?*\x00-\x1F]/g, '').trim())
    .filter(Boolean);
  if (parts.length === 0) throw new Error('Invalid folder name');
  let current = rootHandle;
  for (const part of parts) {
    current = await current.getDirectoryHandle(part, { create: true });
  }
  return parts.join('/');
}

export async function readVaultTextFile(
  rootHandle: FileSystemDirectoryHandle,
  filePath: string
): Promise<string | null> {
  try {
    const { dir, fileName } = await resolveDirectoryForPath(rootHandle, filePath, false);
    const fileHandle = await dir.getFileHandle(fileName, { create: false });
    const file = await fileHandle.getFile();
    return await file.text();
  } catch {
    return null;
  }
}

export async function writeVaultTextFile(
  rootHandle: FileSystemDirectoryHandle,
  filePath: string,
  content: string
): Promise<void> {
  const { dir, fileName } = await resolveDirectoryForPath(rootHandle, filePath, true);
  const fileHandle = await dir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

export async function saveImageToVault(
  rootHandle: FileSystemDirectoryHandle,
  file: File,
  attachmentFolder = ''
): Promise<{ embedName: string; blobUrl: string }> {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const ms = String(now.getMilliseconds()).padStart(3, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}${ms}`;
  const extMatch = file.name?.match(/\.([a-zA-Z0-9]+)$/);
  const ext = extMatch ? extMatch[1].toLowerCase() : file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
  const fileName = `Pasted image ${stamp}.${ext}`;
  const cleanFolder = attachmentFolder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim();
  const targetPath = cleanFolder ? `${cleanFolder}/${fileName}` : fileName;

  const { dir, fileName: baseFileName } = await resolveDirectoryForPath(rootHandle, targetPath, true);
  const fileHandle = await dir.getFileHandle(baseFileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(file);
  await writable.close();

  const blobUrl = registerBlobUrl(file);
  return { embedName: targetPath, blobUrl };
}

export async function saveAttachmentToVault(
  rootHandle: FileSystemDirectoryHandle,
  file: File,
  attachmentFolder = ''
): Promise<{ fileName: string; blobUrl: string; ext: string }> {
  const rawSafe = (file.name || 'attachment').replace(/[<>:"/\\|?*\x00-\x1F]/g, '-').trim();
  const dotIdx = rawSafe.lastIndexOf('.');
  const baseName = dotIdx > 0 ? rawSafe.slice(0, dotIdx) : rawSafe;
  const ext = dotIdx > 0 ? rawSafe.slice(dotIdx + 1).toLowerCase() : '';
  const cleanFolder = attachmentFolder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim();

  let targetDir = rootHandle;
  if (cleanFolder) {
    for (const part of cleanFolder.split('/').filter(Boolean)) {
      targetDir = await targetDir.getDirectoryHandle(part, { create: true });
    }
  }

  // Avoid overwriting an existing file with the same name in the target folder
  let safeName = rawSafe;
  let counter = 2;
  while (true) {
    try {
      await targetDir.getFileHandle(safeName, { create: false });
      safeName = ext ? `${baseName} (${counter++}).${ext}` : `${baseName} (${counter++})`;
    } catch {
      break;
    }
  }

  const fileHandle = await targetDir.getFileHandle(safeName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(file);
  await writable.close();

  const mime = ext === 'pdf' ? 'application/pdf' : undefined;
  const blobUrl = registerBlobUrl(file, mime);
  const storedPath = cleanFolder ? `${cleanFolder}/${safeName}` : safeName;
  return { fileName: storedPath, blobUrl, ext };
}

async function resolveDirectoryForPath(
  rootHandle: FileSystemDirectoryHandle,
  filePath: string,
  create: boolean
): Promise<{ dir: FileSystemDirectoryHandle; fileName: string }> {
  const parts = filePath.replace(/\\/g, '/').split('/').filter(Boolean);
  const fileName = parts.pop();
  if (!fileName) throw new Error(`Invalid file path: ${filePath}`);

  let current = rootHandle;
  for (const part of parts) {
    current = await current.getDirectoryHandle(part, { create });
  }
  return { dir: current, fileName };
}

export async function writeNoteToVault(
  rootHandle: FileSystemDirectoryHandle,
  note: Note,
  previousFilePath?: string
): Promise<void> {
  const markdown = serializeObsidianNote(note);
  const { dir, fileName } = await resolveDirectoryForPath(rootHandle, note.filePath, true);
  const fileHandle = await dir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(markdown);
  await writable.close();

  // If the note was renamed or moved, remove the old file
  if (previousFilePath && previousFilePath !== note.filePath) {
    try {
      await deleteNoteFromVault(rootHandle, previousFilePath);
    } catch (err) {
      console.warn('Could not remove old file after rename:', err);
    }
  }
}

export async function deleteNoteFromVault(
  rootHandle: FileSystemDirectoryHandle,
  filePath: string
): Promise<void> {
  const { dir, fileName } = await resolveDirectoryForPath(rootHandle, filePath, false);
  await dir.removeEntry(fileName);
}

export async function readRemindersFromVault(
  rootHandle: FileSystemDirectoryHandle
): Promise<Reminder[]> {
  try {
    const fileHandle = await rootHandle.getFileHandle(REMINDERS_FILENAME, { create: false });
    const file = await fileHandle.getFile();
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) {
      return parsed.sort((a, b) => a.dueDate - b.dueDate);
    }
    return [];
  } catch {
    return [];
  }
}

export async function writeRemindersToVault(
  rootHandle: FileSystemDirectoryHandle,
  reminders: Reminder[]
): Promise<void> {
  try {
    const fileHandle = await rootHandle.getFileHandle(REMINDERS_FILENAME, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify(reminders, null, 2));
    await writable.close();
  } catch (err) {
    console.error('Failed to write reminders to vault:', err);
  }
}

/**
 * Fallback for browsers without File System Access API (e.g. Firefox / Safari).
 * Reads notes from <input type="file" webkitdirectory> FileList.
 */
export async function readNotesFromFileList(
  files: FileList
): Promise<{
  vaultName: string;
  notes: Note[];
  folders: string[];
  imageMap: Map<string, string>;
  vaultImages: VaultImage[];
  vaultBases: VaultBase[];
  vaultCanvases: VaultCanvas[];
  vaultFiles: VaultFile[];
}> {
  revokeVaultBlobUrls();
  const rawMdFiles: Array<{ relPath: string; text: string; lastModified: number }> = [];
  const folders = new Set<string>();
  const imageMap = new Map<string, string>();
  const vaultImages: VaultImage[] = [];
  const vaultBases: VaultBase[] = [];
  const vaultCanvases: VaultCanvas[] = [];
  const vaultFiles: VaultFile[] = [];
  let vaultName = 'Obsidian Vault';

  for (const file of Array.from(files)) {
    const rel = (file as any).webkitRelativePath || file.name;
    const segments = rel.split('/');
    if (segments.length > 1) {
      vaultName = segments[0];
    }
    const innerParts = segments.slice(1);
    if (innerParts.some((p: string) => p.startsWith('.') || IGNORED_DIRS.has(p))) {
      continue;
    }

    const innerPath = innerParts.length > 0 ? innerParts.join('/') : file.name;
    const lastSlash = innerPath.lastIndexOf('/');
    const folder = lastSlash > 0 ? innerPath.slice(0, lastSlash) : '';
    const extMatch = file.name.match(/\.([a-zA-Z0-9]+)$/);
    const ext = (extMatch?.[1] || 'FILE').toUpperCase();

    vaultFiles.push({
      id: innerPath,
      name: file.name.toLowerCase().endsWith('.md') ? file.name.replace(/\.md$/i, '') : file.name,
      filePath: innerPath,
      folder,
      ext,
      size: file.size,
      lastModified: file.lastModified,
    });

    if (ATTACHMENT_EXT_RE.test(file.name)) {
      const mime = file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : undefined;
      const blobUrl = registerBlobUrl(file, mime);
      imageMap.set(innerPath.toLowerCase(), blobUrl);
      if (!imageMap.has(file.name.toLowerCase())) {
        imageMap.set(file.name.toLowerCase(), blobUrl);
      }
      continue;
    }

    if (IMAGE_EXT_RE.test(file.name)) {
      const blobUrl = registerBlobUrl(file);
      imageMap.set(innerPath.toLowerCase(), blobUrl);
      if (!imageMap.has(file.name.toLowerCase())) {
        imageMap.set(file.name.toLowerCase(), blobUrl);
      }
      vaultImages.push({
        id: innerPath,
        name: file.name.replace(/\.[^.]+$/, ''),
        filePath: innerPath,
        folder,
        url: blobUrl,
        ext,
        size: file.size,
        lastModified: file.lastModified,
      });
      continue;
    }

    if (file.name.toLowerCase().endsWith('.base')) {
      const text = await file.text();
      vaultBases.push({
        id: innerPath,
        name: file.name.replace(/\.base$/i, ''),
        filePath: innerPath,
        folder,
        rawContent: text,
        lastModified: file.lastModified,
      });
      continue;
    }

    if (file.name.toLowerCase().endsWith('.canvas')) {
      const text = await file.text();
      vaultCanvases.push({
        id: innerPath,
        name: file.name.replace(/\.canvas$/i, ''),
        filePath: innerPath,
        folder,
        rawContent: text,
        lastModified: file.lastModified,
      });
      continue;
    }

    if (!file.name.toLowerCase().endsWith('.md')) continue;

    if (folder) folders.add(folder);
    const text = await file.text();
    rawMdFiles.push({ relPath: innerPath, text, lastModified: file.lastModified });
  }

  const notes = rawMdFiles.map((f) => parseObsidianNote(f.relPath, f.text, f.lastModified, imageMap));

  return {
    vaultName,
    notes: notes.sort((a, b) => b.updatedAt - a.updatedAt),
    folders: Array.from(folders).sort(),
    imageMap,
    vaultImages: vaultImages.sort((a, b) => b.lastModified - a.lastModified),
    vaultBases: vaultBases.sort((a, b) => a.name.localeCompare(b.name)),
    vaultCanvases: vaultCanvases.sort((a, b) => a.name.localeCompare(b.name)),
    vaultFiles: vaultFiles.sort((a, b) => a.name.localeCompare(b.name)),
  };
}
