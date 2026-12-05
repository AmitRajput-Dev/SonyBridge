// Supported Sony device catalog & hero image mapping (matching Client/resources/devices/*.png).

export const SUPPORTED_DEVICES = [
  { id: '', label: 'Auto-detect (Generic Sony)', slug: '', protocolHint: null },
  { id: 'WH-CH720N', label: 'WH-CH720N', slug: 'wh-ch720n', protocolHint: 'v2' },
  { id: 'WH-ULT900N', label: 'ULT WEAR (WH-ULT900N)', slug: 'wh-ch720n', protocolHint: 'v2' },
  { id: 'WH-1000XM6', label: 'WH-1000XM6', slug: 'wh-1000xm6', protocolHint: 'v2' },
  { id: 'WH-1000XM5', label: 'WH-1000XM5', slug: 'wh-1000xm5', protocolHint: 'v2' },
  { id: 'WH-1000XM4', label: 'WH-1000XM4', slug: 'wh-1000xm4', protocolHint: 'v1' },
  { id: 'WH-1000XM3', label: 'WH-1000XM3', slug: 'wh-1000xm3', protocolHint: 'v1' },
  { id: 'WH-1000XM2', label: 'WH-1000XM2', slug: 'wh-1000xm2', protocolHint: 'v1' },
  { id: 'WH-XB910N', label: 'WH-XB910N', slug: 'wh-xb910n', protocolHint: 'v2' },
  { id: 'WH-XB900N', label: 'WH-XB900N', slug: 'wh-xb900n', protocolHint: 'v1' },
  { id: 'WH-CH520', label: 'WH-CH520', slug: 'wh-ch520', protocolHint: 'v2' },
  { id: 'WF-1000XM5', label: 'WF-1000XM5', slug: 'wf-1000xm5', protocolHint: 'v2' },
  { id: 'WF-1000XM4', label: 'WF-1000XM4', slug: 'wf-1000xm4', protocolHint: 'v2' },
  { id: 'WF-C700N', label: 'WF-C700N', slug: 'wf-c700n', protocolHint: 'v2' },
  { id: 'LinkBuds S', label: 'LinkBuds S', slug: 'linkbuds-s', protocolHint: 'v2' },
  { id: 'MDR-XB950BT', label: 'MDR-XB950BT', slug: 'mdr-xb950bt', protocolHint: 'v1' },
];

const KNOWN_SLUGS = new Set([
  'linkbuds-s',
  'mdr-xb950bt',
  'wf-1000xm4',
  'wf-1000xm5',
  'wf-c700n',
  'wh-1000xm2',
  'wh-1000xm3',
  'wh-1000xm4',
  'wh-1000xm5',
  'wh-1000xm6',
  'wh-ch520',
  'wh-ch720n',
  'wh-xb900n',
  'wh-xb910n',
]);

export function deviceHeroImagePath(deviceName) {
  if (!deviceName) return null;
  const slug = deviceName.trim().toLowerCase().replace(/\s+/g, '-');
  if (KNOWN_SLUGS.has(slug)) {
    return `assets/devices/${slug}.png`;
  }
  const entry = SUPPORTED_DEVICES.find(
    (d) => d.id && d.id.toLowerCase() === deviceName.trim().toLowerCase()
  );
  if (entry && KNOWN_SLUGS.has(entry.slug)) {
    return `assets/devices/${entry.slug}.png`;
  }
  return null;
}
