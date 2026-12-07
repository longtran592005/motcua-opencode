import { createReadStream, existsSync, mkdirSync } from 'node:fs'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { env } from '../config/env'

export interface StorageProvider {
  put(key: string, data: Buffer, contentType?: string): Promise<void>
  get(key: string): Promise<Buffer>
  delete(key: string): Promise<void>
  exists(key: string): Promise<boolean>
  stream?(key: string): Promise<Readable>
}

function normalizeKey(prefix: 'documents' | 'uploads' | 'knowledge', key: string): string {
  const clean = key.replace(/^[/\\]+/, '')
  return clean.startsWith(`${prefix}/`) ? clean : `${prefix}/${clean}`
}

class LocalStorageProvider implements StorageProvider {
  private root(prefix: 'documents' | 'uploads' | 'knowledge'): string {
    return join(process.cwd(), 'storage', prefix)
  }

  async put(key: string, data: Buffer, _contentType?: string): Promise<void> {
    const file = join(this.root(key.startsWith('documents/') ? 'documents' : key.startsWith('knowledge/') ? 'knowledge' : 'uploads'), key.split('/').pop()!)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, data, { flag: 'wx' })
  }
  async get(key: string): Promise<Buffer> {
    return readFile(join(process.cwd(), 'storage', key))
  }
  async delete(key: string): Promise<void> {
    await unlink(join(process.cwd(), 'storage', key)).catch(() => undefined)
  }
  async exists(key: string): Promise<boolean> {
    return existsSync(join(process.cwd(), 'storage', key))
  }
  async stream(key: string): Promise<Readable> {
    return createReadStream(join(process.cwd(), 'storage', key))
  }
}

function assertS3Config(): void {
  const missing = [
    ['S3_BUCKET', env.S3_BUCKET],
    ['S3_ACCESS_KEY_ID', env.S3_ACCESS_KEY_ID],
    ['S3_SECRET_ACCESS_KEY', env.S3_SECRET_ACCESS_KEY],
  ].filter(([, value]) => !value).map(([name]) => name)
  if (missing.length) {
    throw new Error(`TỪ CHỐI KHỞI ĐỘNG: STORAGE_DRIVER=s3 thiếu ${missing.join(', ')}.`)
  }
}

class S3StorageProvider implements StorageProvider {
  private client: S3Client
  constructor() {
    assertS3Config()
    this.client = new S3Client({
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID!,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
      },
    })
  }
  async put(key: string, data: Buffer, contentType?: string): Promise<void> {
    await this.client.send(new PutObjectCommand({
      Bucket: env.S3_BUCKET!,
      Key: key,
      Body: data,
      ContentType: contentType,
    }))
  }
  async get(key: string): Promise<Buffer> {
    const result = await this.client.send(new GetObjectCommand({ Bucket: env.S3_BUCKET!, Key: key }))
    if (!result.Body) throw new Error('S3 không trả nội dung tệp.')
    return Buffer.from(await result.Body.transformToByteArray())
  }
  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET!, Key: key }))
  }
  async exists(key: string): Promise<boolean> {
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: env.S3_BUCKET!, Key: key }))
      return true
    } catch {
      return false
    }
  }
  async stream(key: string): Promise<Readable> {
    const result = await this.client.send(new GetObjectCommand({ Bucket: env.S3_BUCKET!, Key: key }))
    if (!result.Body) throw new Error('S3 không trả luồng tệp.')
    return Readable.from(result.Body as unknown as AsyncIterable<Uint8Array>)
  }
}

export function getStorageProvider(): StorageProvider {
  return env.STORAGE_DRIVER === 's3' ? new S3StorageProvider() : new LocalStorageProvider()
}

export function storageKey(prefix: 'documents' | 'uploads' | 'knowledge', key: string): string {
  return normalizeKey(prefix, key)
}
