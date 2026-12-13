const PEER_ID_KEY = 'xtfs_peer_id';
const DEVICE_NAME_KEY = 'xtfs_device_name';

function randomHex(byteLen = 8): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function detectDeviceName(ua = navigator.userAgent): string {
  const lower = ua.toLowerCase();

  let os = '';
  if (lower.includes('iphone')) os = 'iPhone';
  else if (lower.includes('ipad')) os = 'iPad';
  else if (lower.includes('android')) os = 'Android';
  else if (lower.includes('mac os x') || lower.includes('macintosh')) os = 'macOS';
  else if (lower.includes('windows')) os = 'Windows';
  else if (lower.includes('linux')) os = 'Linux';

  let browser = '';
  if (lower.includes('edg/')) browser = 'Edge';
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera';
  else if (lower.includes('crios') || lower.includes('chrome/')) browser = 'Chrome';
  else if (lower.includes('fxios') || lower.includes('firefox/')) browser = 'Firefox';
  else if (lower.includes('safari/')) browser = 'Safari';

  if (os && browser) return `${os} · ${browser}`;
  if (os) return os;
  if (browser) return browser;
  return 'Browser';
}

export interface DeviceIdentity {
  peerId: string;
  device: string;
}

let cachedIdentity: DeviceIdentity | null = null;

export function getDeviceIdentity(): DeviceIdentity {
  if (cachedIdentity) return cachedIdentity;

  let peerId = '';
  try {
    peerId = sessionStorage.getItem(PEER_ID_KEY) ?? '';
    if (!peerId) {
      peerId = randomHex(8);
      sessionStorage.setItem(PEER_ID_KEY, peerId);
    }
  } catch {
    peerId = randomHex(8);
  }

  let savedName = '';
  try {
    savedName = (localStorage.getItem(DEVICE_NAME_KEY) ?? '').trim();
  } catch {
    savedName = '';
  }

  cachedIdentity = {
    peerId,
    device: savedName || detectDeviceName(),
  };
  return cachedIdentity;
}

export function saveDeviceName(rawName: string): DeviceIdentity {
  const current = getDeviceIdentity();
  const cleaned = rawName.trim().slice(0, 64);
  const nextDevice = cleaned || detectDeviceName();
  try {
    if (cleaned) {
      localStorage.setItem(DEVICE_NAME_KEY, cleaned);
    } else {
      localStorage.removeItem(DEVICE_NAME_KEY);
    }
  } catch {
    // ignore storage failures
  }
  cachedIdentity = {
    peerId: current.peerId,
    device: nextDevice,
  };
  return cachedIdentity;
}
