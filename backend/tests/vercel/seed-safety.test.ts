import { describe, expect, it } from 'vitest'
import {
  getNonDemoUsersError,
  getRemoteSeedConfirmationError,
  getSeedTargetHost,
} from '../../prisma/seed-safety'

describe('Bảo vệ seed khi kết nối CSDL từ xa', () => {
  const host = getSeedTargetHost('postgresql://demo:demo@db.example.invalid/motcua')

  it('từ chối khi thiếu cờ xác nhận host từ xa', () => {
    expect(getRemoteSeedConfirmationError(host, [])).toContain(
      '--xac-nhan-tu-xa=db.example.invalid',
    )
  })

  it('từ chối khi cờ xác nhận sai host', () => {
    expect(
      getRemoteSeedConfirmationError(host, ['--xac-nhan-tu-xa=other.example.invalid']),
    ).toContain('--xac-nhan-tu-xa=db.example.invalid')
  })

  it('từ chối khi CSDL có người dùng không phải demo', () => {
    expect(getNonDemoUsersError(1)).toContain('có 1 người dùng')
    expect(getNonDemoUsersError(0)).toBeNull()
  })

  it('chấp nhận đúng host đã xác nhận', () => {
    expect(
      getRemoteSeedConfirmationError(host, ['--xac-nhan-tu-xa=DB.EXAMPLE.INVALID']),
    ).toBeNull()
  })
})
