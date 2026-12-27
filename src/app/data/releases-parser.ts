export type HostPlatformId =
  | 'linux-amd64'
  | 'linux-arm64'
  | 'darwin-arm64'
  | 'darwin-amd64'
  | 'windows-amd64'
  | 'windows-arm64';

export interface HostPlatformInfo {
  id: HostPlatformId;
  label: string;
  shortLabel: string;
  os: 'Linux' | 'macOS' | 'Windows';
  arch: 'x86_64' | 'ARM64';
  archiveExt: '.tar.gz' | '.zip';
}

export interface ReleaseAssetInfo {
  platform: HostPlatformId;
  name: string;
  url: string;
  size: number;
  sha256Url?: string;
}

export interface ReleaseChannelInfo {
  tag: string;
  name: string;
  publishedAt: string;
  htmlUrl: string;
  prerelease: boolean;
  goVersion: string;
  assets: Partial<Record<HostPlatformId, ReleaseAssetInfo>>;
}

export interface ReleasesCatalog {
  goVersion: string;
  latestRelease: ReleaseChannelInfo | null;
  latestNightly: ReleaseChannelInfo | null;
}

export interface GitHubReleaseAssetPayload {
  name: string;
  size: number;
  browser_download_url: string;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface GitHubReleasePayload {
  tag_name: string;
  name?: string | null;
  body?: string | null;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string | null;
  created_at?: string | null;
  html_url: string;
  assets?: GitHubReleaseAssetPayload[];
}

export const SIGO_RELEASES_API_URL =
  'https://api.github.com/repos/waj334/sigo/releases?per_page=20';
export const SIGO_RELEASES_PAGE_URL = 'https://github.com/waj334/sigo/releases';
export const SIGO_RELEASE_WORKFLOW_URL =
  'https://raw.githubusercontent.com/waj334/sigo/development/.github/workflows/release.yml';

export const HOST_PLATFORMS: HostPlatformInfo[] = [
  {
    id: 'linux-amd64',
    label: 'Linux (x86_64)',
    shortLabel: 'Linux x64',
    os: 'Linux',
    arch: 'x86_64',
    archiveExt: '.tar.gz',
  },
  {
    id: 'linux-arm64',
    label: 'Linux (ARM64)',
    shortLabel: 'Linux ARM64',
    os: 'Linux',
    arch: 'ARM64',
    archiveExt: '.tar.gz',
  },
  {
    id: 'darwin-arm64',
    label: 'macOS (Apple Silicon)',
    shortLabel: 'macOS ARM64',
    os: 'macOS',
    arch: 'ARM64',
    archiveExt: '.tar.gz',
  },
  {
    id: 'darwin-amd64',
    label: 'macOS (Intel)',
    shortLabel: 'macOS x64',
    os: 'macOS',
    arch: 'x86_64',
    archiveExt: '.tar.gz',
  },
  {
    id: 'windows-amd64',
    label: 'Windows (x86_64)',
    shortLabel: 'Windows x64',
    os: 'Windows',
    arch: 'x86_64',
    archiveExt: '.zip',
  },
  {
    id: 'windows-arm64',
    label: 'Windows (ARM64)',
    shortLabel: 'Windows ARM64',
    os: 'Windows',
    arch: 'ARM64',
    archiveExt: '.zip',
  },
];

const PLATFORM_IDS: HostPlatformId[] = HOST_PLATFORMS.map((p) => p.id);

function toMajorMinor(ver: string): string {
  const cleaned = ver.replace(/^go/i, '').trim();
  const parts = cleaned.split('.');
  return parts.length >= 2 ? `${parts[0]}.${parts[1]}` : cleaned;
}

export function parseGoVersionFromWorkflow(workflowYaml: string): string {
  const match = /^\s*GO_VERSION:\s*["']?(\d+\.\d+(?:\.\d+)?)["']?/m.exec(workflowYaml);
  if (!match) {
    return '1.27';
  }
  return toMajorMinor(match[1]);
}

function extractGoVersionFromBody(body: string | null | undefined, fallback: string): string {
  if (!body) {
    return fallback;
  }
  const langMatch = /Go Language:\s*`?(?:go)?(\d+\.\d+(?:\.\d+)?)`?/i.exec(body);
  if (langMatch) {
    return toMajorMinor(langMatch[1]);
  }
  const builtMatch = /\bGo\s+(\d+\.\d+(?:\.\d+)?)\b/i.exec(body);
  return builtMatch ? toMajorMinor(builtMatch[1]) : fallback;
}

function matchAssetPlatform(filename: string): HostPlatformId | null {
  const lower = filename.toLowerCase();
  for (const id of PLATFORM_IDS) {
    if (lower.includes(id)) {
      return id;
    }
  }
  return null;
}

function resolvePublishedAt(release: GitHubReleasePayload): string {
  const candidates: Array<string | null | undefined> = [
    release.published_at,
    release.created_at,
  ];
  for (const asset of release.assets ?? []) {
    candidates.push(asset.updated_at, asset.created_at);
  }
  let best = '';
  let bestMs = -Infinity;
  for (const value of candidates) {
    if (!value) {
      continue;
    }
    const ms = Date.parse(value);
    if (!Number.isNaN(ms) && ms > bestMs) {
      bestMs = ms;
      best = value;
    }
  }
  return best || release.published_at || release.created_at || '';
}

function toReleaseChannel(
  release: GitHubReleasePayload,
  defaultGoVersion: string,
): ReleaseChannelInfo {
  const rawAssets = release.assets ?? [];
  const checksumByArchive = new Map<string, string>();

  for (const asset of rawAssets) {
    if (asset.name.endsWith('.sha256')) {
      checksumByArchive.set(asset.name.slice(0, -'.sha256'.length), asset.browser_download_url);
    }
  }

  const assets: Partial<Record<HostPlatformId, ReleaseAssetInfo>> = {};
  for (const asset of rawAssets) {
    if (asset.name.endsWith('.sha256')) {
      continue;
    }
    const platform = matchAssetPlatform(asset.name);
    if (!platform) {
      continue;
    }
    assets[platform] = {
      platform,
      name: asset.name,
      url: asset.browser_download_url,
      size: asset.size,
      sha256Url: checksumByArchive.get(asset.name),
    };
  }

  return {
    tag: release.tag_name,
    name: release.name?.trim() || release.tag_name,
    publishedAt: resolvePublishedAt(release),
    htmlUrl: release.html_url,
    prerelease: Boolean(release.prerelease),
    goVersion: extractGoVersionFromBody(release.body, defaultGoVersion),
    assets,
  };
}

export function parseGitHubReleases(
  releases: GitHubReleasePayload[],
  defaultGoVersion: string,
): ReleasesCatalog {
  const published = releases.filter((r) => !r.draft);
  const isNightly = (r: GitHubReleasePayload) =>
    Boolean(r.prerelease) || /nightly/i.test(r.tag_name) || /nightly/i.test(r.name ?? '');

  const stable = published.find((r) => !isNightly(r)) ?? null;
  const nightly = published.find((r) => isNightly(r)) ?? null;

  return {
    goVersion: defaultGoVersion,
    latestRelease: stable ? toReleaseChannel(stable, defaultGoVersion) : null,
    latestNightly: nightly ? toReleaseChannel(nightly, defaultGoVersion) : null,
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  return `${value.toFixed(value >= 100 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

export function detectHostPlatform(): HostPlatformId {
  if (typeof navigator === 'undefined') {
    return 'linux-amd64';
  }
  const ua = (navigator.userAgent || '').toLowerCase();
  const platform = (navigator.platform || '').toLowerCase();
  const isArm = ua.includes('arm64') || ua.includes('aarch64') || platform.includes('arm');

  if (ua.includes('windows') || platform.includes('win')) {
    return isArm ? 'windows-arm64' : 'windows-amd64';
  }
  if (ua.includes('mac os') || ua.includes('macintosh') || platform.includes('mac')) {
    // Most modern Macs are Apple Silicon; browsers often freeze navigator.platform to MacIntel.
    return 'darwin-arm64';
  }
  return isArm ? 'linux-arm64' : 'linux-amd64';
}
