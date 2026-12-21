/**
 * iOS Safari's MediaRecorder does not support audio/webm at all - it records
 * in audio/mp4 (occasionally audio/aac). Chrome/Firefox support
 * audio/webm;codecs=opus. We probe in priority order and use whatever the
 * browser actually supports rather than hardcoding one format.
 */
export function getSupportedMimeType(): string {
  if (typeof window === 'undefined' || !('MediaRecorder' in window)) return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/aac',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

export function extensionForMimeType(mimeType: string): string {
  if (mimeType.includes('webm')) return 'webm';
  if (mimeType.includes('mp4')) return 'mp4';
  if (mimeType.includes('aac')) return 'aac';
  if (mimeType.includes('ogg')) return 'ogg';
  return 'webm';
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(' ');

/**
 * What a recording really is, read from its first bytes: WebKit can hand back a different
 * container from the one asked for, and a file labelled as the wrong kind is refused by the
 * speech services as "corrupted or unsupported".
 */
export async function sniffAudioType(blob: Blob): Promise<string | null> {
  try {
    const b = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'audio/webm';
    if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'audio/mp4'; // "ftyp"
    if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return 'audio/ogg'; // "OggS"
    if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return 'audio/aac'; // ADTS
  } catch {}
  return null;
}

/** The recording with its label corrected to what it really is, and its first bytes for a failure report. */
export async function labelAudio(blob: Blob): Promise<{ blob: Blob; head: string }> {
  const sniffed = await sniffAudioType(blob);
  let head = '';
  try {
    head = hex(new Uint8Array(await blob.slice(0, 8).arrayBuffer()));
  } catch {}
  const labelled = sniffed && sniffed !== blob.type.split(';')[0] ? new Blob([blob], { type: sniffed }) : blob;
  return { blob: labelled, head };
}

/** An iPhone or iPad, where every browser is Safari underneath and its recorder has its own quirks. */
export function isAppleMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}
