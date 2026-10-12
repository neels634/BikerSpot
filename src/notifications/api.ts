// Notification calls. Rows are written by database triggers; riders can only read, mark read and delete their own.
import { friendlyError, supabase } from '../backend/supabase'
import { NOTIFICATION_SELECT, toNotification, type AppNotification } from './map'

export async function fetchNotifications(limit = 50): Promise<AppNotification[]> {
  const { data, error } = await supabase.from('notifications').select(NOTIFICATION_SELECT).order('created_at', { ascending: false }).limit(limit)
  if (error) throw new Error(friendlyError(error, 'Couldn’t load notifications.'))
  return (data ?? []).map((r) => toNotification(r as Record<string, unknown>))
}

export async function markRead(ids: string[]) {
  if (!ids.length) return
  const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).in('id', ids)
  if (error) throw new Error(friendlyError(error, 'Couldn’t update notifications.'))
}

export async function removeNotification(id: string) {
  const { error } = await supabase.from('notifications').delete().eq('id', id)
  if (error) throw new Error(friendlyError(error, 'Couldn’t remove the notification.'))
}
