// The line between two days in a chat: "Today", "Yesterday" or the date.
export function dayLabel(time: number, now = Date.now()) {
  const day = new Date(time)
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  if (day.toDateString() === new Date(now).toDateString()) return 'Today'
  if (day.toDateString() === yesterday.toDateString()) return 'Yesterday'
  const year = day.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric'
  return day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year })
}
