import { requestJson } from './providers.ts'
import type { Provider, Credential, Remote } from './providers.ts'
export async function readItems(
  p: Provider,
  c: Credential,
  query: { from?: string; to?: string; project?: string; zone?: string },
  remote: Remote = fetch,
) {
  const headers = { Authorization: 'Bearer ' + c.token }
  if (p === 'calendar') {
    const start = Date.parse(query.from || ''),
      end = Date.parse(query.to || '')
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      end <= start ||
      end - start > 26 * 3600000
    )
      throw Error('Choose one calendar day.')
    const params = new URLSearchParams({
      timeMin: new Date(start).toISOString(),
      timeMax: new Date(end).toISOString(),
      singleEvents: 'true',
      orderBy: 'startTime',
      maxResults: '30',
      fields: 'items(summary,start),nextPageToken',
    })
    const r = await requestJson(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events?' + params,
      { headers },
      remote,
    )
    const format = new Intl.DateTimeFormat('en', {
      timeZone: query.zone || 'UTC',
      hour: 'numeric',
      minute: '2-digit',
    })
    return {
      lines: (r.items || []).map(
        (item: any) =>
          (item.start?.dateTime ? format.format(new Date(item.start.dateTime)) : 'All day') +
          ' · ' +
          (item.summary || 'Busy'),
      ),
      more: !!r.nextPageToken,
    }
  }
  if (p === 'todoist') {
    const r = await requestJson(
      'https://api.todoist.com/api/v1/tasks?limit=30',
      { headers },
      remote,
    )
    return {
      lines: r.results.map(
        (item: any) => item.content + (item.due?.date ? ' · ' + item.due.date : ''),
      ),
      more: !!r.next_cursor,
    }
  }
  if (p === 'ticktick') {
    if (!query.project || !/^[\w-]{1,100}$/.test(query.project))
      throw Error('Select a TickTick project.')
    const r = await requestJson(
      'https://api.ticktick.com/open/v1/project/' + encodeURIComponent(query.project) + '/data',
      { headers },
      remote,
    )
    const tasks = (r.tasks || []).filter((x: any) => !x.status)
    return {
      lines: tasks
        .slice(0, 30)
        .map((item: any) => item.title + (item.dueDate ? ' · ' + item.dueDate.slice(0, 10) : '')),
      more: tasks.length > 30,
    }
  }
  if (p === 'keep') {
    const r = await requestJson(
      'https://keep.googleapis.com/v1/notes?pageSize=30&fields=notes(title),nextPageToken',
      { headers },
      remote,
    )
    return {
      lines: (r.notes || []).map((item: any) => item.title || 'Untitled note'),
      more: !!r.nextPageToken,
    }
  }
  throw Error('Choose a connected organizer service.')
}
