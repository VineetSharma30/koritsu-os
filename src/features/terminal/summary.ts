import type { Workspace } from '../../core/types.ts'
import { today } from '../../core/dates.ts'
import { activeTasks } from '../../core/records.ts'
import { upcomingFollowUps } from '../../core/follow-ups.ts'

export function summary(data: Workspace): [string, string | number][] {
  const day = today()
  return [
    ['Tasks due', activeTasks(data).length],
    [
      'Habits today',
      data.habits.filter((h) => h.days.includes(day)).length + '/' + data.habits.length,
    ],
    ['Follow-ups this week', upcomingFollowUps(data).length],
  ]
}
