import type { DeviceIdentity } from './device';
import type { RoomInfo, RoomItem, RoomState, ShareUrlEntry } from './types';

export class UnauthorizedError extends Error {
  readonly pinEnabled: boolean;
  constructor(pinEnabled: boolean) {
    super('Unauthorized');
    this.pinEnabled = pinEnabled;
  }
}

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error ?? fallback;
  } catch {
    return fallback;
  }
}

export async function fetchRoomState(): Promise<RoomState> {
  const res = await fetch('/api/state', { credentials: 'same-origin' });
  if (res.status === 401) {
    let pinEnabled = false;
    try {
      const data = (await res.json()) as { pinEnabled?: boolean };
      pinEnabled = Boolean(data.pinEnabled);
    } catch {
      // ignore
    }
    throw new UnauthorizedError(pinEnabled);
  }
  if (!res.ok) {
    throw new ApiError(res.status, await parseErrorMessage(res, 'Failed to load room'));
  }
  return (await res.json()) as RoomState;
}

export async function fetchShareUrls(): Promise<{ url: string; urls: ShareUrlEntry[] }> {
  const res = await fetch('/api/share-url', { credentials: 'same-origin' });
  if (!res.ok) {
    throw new ApiError(res.status, await parseErrorMessage(res, 'Failed to load share URLs'));
  }
  const data = (await res.json()) as { url: string; urls?: ShareUrlEntry[] };
  return {
    url: data.url,
    urls:
      data.urls && data.urls.length > 0
        ? data.urls
        : [{ label: 'Room URL', url: data.url }],
  };
}

export async function submitPin(pin: string): Promise<void> {
  const res = await fetch('/api/auth', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  if (!res.ok) {
    throw new ApiError(res.status, await parseErrorMessage(res, 'Invalid PIN'));
  }
}

export async function createTextItem(
  text: string,
  burn: boolean,
  identity: DeviceIdentity,
): Promise<RoomItem> {
  const res = await fetch('/api/texts', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Peer-Id': identity.peerId,
      'X-Device': encodeURIComponent(identity.device),
    },
    body: JSON.stringify({ text, burn }),
  });
  if (!res.ok) {
    throw new ApiError(res.status, await parseErrorMessage(res, 'Failed to share text'));
  }
  return (await res.json()) as RoomItem;
}

export async function deleteItem(id: string): Promise<void> {
  const res = await fetch(`/api/items/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  if (!res.ok && res.status !== 404) {
    throw new ApiError(res.status, await parseErrorMessage(res, 'Failed to delete item'));
  }
}

export async function clearAllItems(): Promise<number> {
  const res = await fetch('/api/items', {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  if (!res.ok) {
    throw new ApiError(res.status, await parseErrorMessage(res, 'Failed to clear room'));
  }
  const data = (await res.json()) as { removed?: number };
  return data.removed ?? 0;
}

export async function extendRoomTtl(addSeconds = 900): Promise<RoomInfo> {
  const res = await fetch('/api/ttl', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ addSeconds }),
  });
  if (!res.ok) {
    throw new ApiError(res.status, await parseErrorMessage(res, 'Failed to extend TTL'));
  }
  const data = (await res.json()) as { room: RoomInfo };
  return data.room;
}

export async function burnTextItem(id: string): Promise<string> {
  const res = await fetch(`/api/items/${encodeURIComponent(id)}/burn`, {
    method: 'POST',
    credentials: 'same-origin',
  });
  if (!res.ok) {
    throw new ApiError(res.status, await parseErrorMessage(res, 'Item is no longer available'));
  }
  const data = (await res.json()) as { text: string };
  return data.text;
}

export async function destroyRoom(): Promise<void> {
  const res = await fetch('/api/destroy', {
    method: 'POST',
    credentials: 'same-origin',
  });
  if (!res.ok) {
    throw new ApiError(res.status, await parseErrorMessage(res, 'Failed to destroy room'));
  }
}

export function uploadFileWithProgress(
  file: File,
  burn: boolean,
  identity: DeviceIdentity,
  onProgress: (progress: number, speedBps: number) => void,
): { promise: Promise<RoomItem>; cancel: () => void } {
  const xhr = new XMLHttpRequest();
  let lastTime = performance.now();
  let lastLoaded = 0;
  let lastSpeed = 0;

  const promise = new Promise<RoomItem>((resolve, reject) => {
    const name = encodeURIComponent(file.name || 'file');
    const url = burn ? `/api/files/${name}?burn=1` : `/api/files/${name}`;

    xhr.open('PUT', url, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('X-Peer-Id', identity.peerId);
    xhr.setRequestHeader('X-Device', encodeURIComponent(identity.device));
    if (file.type) {
      xhr.setRequestHeader('Content-Type', file.type);
    }

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || event.total <= 0) return;
      const now = performance.now();
      const dt = (now - lastTime) / 1000;
      if (dt >= 0.15) {
        lastSpeed = (event.loaded - lastLoaded) / dt;
        lastTime = now;
        lastLoaded = event.loaded;
      }
      onProgress(Math.min(1, event.loaded / event.total), lastSpeed);
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as RoomItem);
        } catch {
          reject(new ApiError(xhr.status, 'Invalid server response'));
        }
        return;
      }
      let msg = xhr.status === 413 ? 'Room is full' : 'Upload failed';
      try {
        const parsed = JSON.parse(xhr.responseText) as { error?: string };
        if (parsed.error) msg = parsed.error;
      } catch {
        // ignore
      }
      reject(new ApiError(xhr.status, msg));
    };

    xhr.onerror = () => reject(new ApiError(0, 'Network error'));
    xhr.onabort = () => reject(new ApiError(0, 'Canceled'));

    xhr.send(file);
  });

  return {
    promise,
    cancel: () => xhr.abort(),
  };
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function copyImageToClipboard(imageUrl: string): Promise<boolean> {
  if (
    typeof ClipboardItem === 'undefined' ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== 'function' ||
    !window.isSecureContext
  ) {
    return false;
  }

  try {
    const res = await fetch(imageUrl, { credentials: 'same-origin' });
    if (!res.ok) return false;
    const blob = await res.blob();

    let pngBlob = blob;
    if (blob.type !== 'image/png') {
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        bitmap.close();
        return false;
      }
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const converted = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png'),
      );
      if (!converted) return false;
      pngBlob = converted;
    }

    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
    return true;
  } catch {
    return false;
  }
}
