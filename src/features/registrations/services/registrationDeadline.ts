const date = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })

export function formatRegistrationDeadline(value: Date | null): string {
  return value ? date.format(value) + ', ' + time.format(value) + ' IST' : 'Deadline unavailable'
}
