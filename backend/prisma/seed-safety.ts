const LOCAL_DATABASE_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  'postgres',
  'postgres_test',
  'motcua-postgres',
  'motcua-postgres-test',
])

export function getSeedTargetHost(databaseUrl: string | undefined): string {
  if (!databaseUrl) {
    throw new Error('TỪ CHỐI CHẠY SEED: DATABASE_URL chưa được cấu hình.')
  }

  let host: string
  try {
    const url = new URL(databaseUrl)
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
      throw new Error('Unsupported database protocol.')
    }
    host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  } catch {
    throw new Error('TỪ CHỐI CHẠY SEED: DATABASE_URL không hợp lệ.')
  }

  if (!host) {
    throw new Error('TỪ CHỐI CHẠY SEED: DATABASE_URL không có host.')
  }

  return host
}

export function getRemoteSeedConfirmationError(
  host: string,
  args: string[],
): string | null {
  if (LOCAL_DATABASE_HOSTS.has(host)) return null

  const confirmation = args.find((arg) => arg.startsWith('--xac-nhan-tu-xa='))
  const confirmedHost = confirmation?.slice('--xac-nhan-tu-xa='.length).toLowerCase()
  if (confirmedHost !== host) {
    return (
      `TỪ CHỐI CHẠY SEED: host CSDL từ xa là "${host}". ` +
      `Chỉ tiếp tục khi truyền --xac-nhan-tu-xa=${host}.`
    )
  }

  return null
}

export function getNonDemoUsersError(nonDemoUserCount: number): string | null {
  if (nonDemoUserCount <= 0) return null
  return `TỪ CHỐI CHẠY SEED: CSDL có ${nonDemoUserCount} người dùng không gắn is_demo=true.`
}
