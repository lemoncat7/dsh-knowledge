export const calendarPriorities = ['P0', 'P1', 'P2', 'P3']
const legacy = new Map([['high', 'P1'], ['normal', 'P2'], ['low', 'P3']])
const wire = new Map([...legacy].map(([value, priority]) => [priority, value]))

export function calendarPriority(value = 'P2') {
  return legacy.get(value) ?? value
}

export function canonicalEvent(event) {
  const priority = calendarPriority(event.priority)
  return event.priority === priority ? event : { ...event, priority }
}

// Use the same wire values across server upgrades so an in-flight request can replay its receipt.
export function remotePriority(value) {
  return wire.get(value) ?? value
}
