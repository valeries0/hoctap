import { useEffect, useState } from 'react'
import api, { errMsg } from '../lib/api'
import Button from './ui/Button'

const fmt = (iso) => (iso
  ? new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(new Date(iso))
  : '')

const toLocalValue = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  const local = new Date(d.getTime() + 7 * 60 * 60 * 1000)
  return local.toISOString().slice(0, 16)
}

const fromLocalValue = (v) => (v ? new Date(`${v}:00+07:00`).toISOString() : null)

export default function ReleaseSchedule({ classId, gradebook, blockedReason, refresh }) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(toLocalValue(gradebook.scheduledAt))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const scheduled = Boolean(gradebook.scheduledAt)

  useEffect(() => {
    setValue(toLocalValue(gradebook.scheduledAt))
  }, [gradebook.scheduledAt])

  useEffect(() => {
    if (!gradebook.scheduledAt) return
    const ms = new Date(gradebook.scheduledAt).getTime() + 3000 - Date.now()
    const id = setTimeout(refresh, Math.min(86400000, Math.max(ms, 5000)))
    return () => clearTimeout(id)
  }, [gradebook.scheduledAt, refresh])

  const put = async (scheduledAt) => {
    setBusy(true)
    setError('')
    try {
      await api.put(`/classes/${classId}/publication-schedule`, {
        version: gradebook.version,
        scheduledAt,
      })
      await refresh()
      setOpen(false)
    } catch (e) {
      setError(errMsg(e));
      if (e.response?.data?.code === 'STALE_VERSION') await refresh();
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className='mt-3 rounded-card border border-line bg-raised text-fg'>
      <div className='flex flex-wrap items-center justify-between gap-2 p-3'>
        <div className='flex flex-col gap-0.5'>
          <span className='text-sm font-medium'>Hẹn giờ công bố</span>
          <span className='text-xs text-fg-2' role='status'>
            {scheduled ? `Sẽ công bố ${fmt(gradebook.scheduledAt)} (GMT+7)` : 'Chưa hẹn giờ'}
          </span>
        </div>
        <Button
          type='button'
          variant='outline'
          onClick={() => setOpen(v => !v)}
        >
          {open ? 'Đóng' : scheduled ? 'Đổi lịch' : 'Hẹn giờ công bố'}
        </Button>
      </div>

      {open && (
        <div className='flex flex-col gap-3 border-t border-line p-3'>
          <div className='flex flex-wrap items-center gap-2'>
            <input
              aria-label='Thời gian công bố' type='datetime-local'
              value={value}
              onChange={(e) => setValue(e.target.value)}
              disabled={busy}
              className='min-w-0 w-full rounded-lg border border-line bg-raised px-3 py-2 text-sm text-fg sm:w-auto'
            />
            <span className='text-xs text-fg-2'>Giờ Việt Nam (GMT+7)</span>
          </div>

          <p className='text-xs text-fg-2'>
              Thay đổi điểm, trọng số, danh sách sinh viên hoặc giảng viên sẽ hủy lịch công bố.
          </p>

          {blockedReason && (
            <p className='text-xs text-danger'>{blockedReason}</p>
          )}

          {error && <p className='text-xs text-danger'>{error}</p>}

          <div className='flex flex-wrap items-center gap-2'>
            <Button
              type='button'
              variant='brand'
              disabled={busy || !value || Boolean(blockedReason)}
              onClick={() => put(fromLocalValue(value))}
            >
              Lưu lịch
            </Button>
            {scheduled && (
              <Button
                type='button'
                variant='outline'
                disabled={busy}
                onClick={() => put(null)}
              >
                Hủy lịch
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
