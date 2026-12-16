import { formatDistanceToNow } from 'date-fns'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  useCompleteSprint,
  useStartSprint,
  type Workspace,
} from '@/lib/queries'
import type { IssueWithPeople, Sprint } from '@/lib/types'

export function SprintBar({
  workspace,
  sprints,
  issues,
}: {
  workspace: Workspace
  sprints: Sprint[]
  issues: IssueWithPeople[]
}) {
  const start = useStartSprint(workspace.project.id)
  const complete = useCompleteSprint(workspace.project.id)
  const [notice, setNotice] = useState<string | null>(null)

  const active = sprints.find((s) => s.state === 'active') ?? null
  const nextPlanned = sprints.find((s) => s.state === 'planned') ?? null
  const isAdmin = workspace.role === 'admin'

  const sprintIssues = active ? issues.filter((i) => i.sprint_id === active.id) : []
  const done = sprintIssues.filter((i) => i.status === 'done').length
  const points = sprintIssues.reduce((sum, i) => sum + (i.points ?? 0), 0)
  const donePoints = sprintIssues
    .filter((i) => i.status === 'done')
    .reduce((sum, i) => sum + (i.points ?? 0), 0)

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 pb-3 pt-4">
      {active ? (
        <>
          <div>
            <p className="text-sm font-medium">{active.name}</p>
            {active.goal && <p className="text-xs text-muted-foreground">{active.goal}</p>}
          </div>

          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="tabular-nums">
              {done}/{sprintIssues.length} done
            </span>
            <span className="tabular-nums">
              {donePoints}/{points} points
            </span>
            {active.end_at && (
              <span>ends {formatDistanceToNow(new Date(active.end_at), { addSuffix: true })}</span>
            )}
          </div>

          <div className="h-1.5 w-40 overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-primary transition-[width]"
              style={{ width: `${points === 0 ? 0 : (donePoints / points) * 100}%` }}
            />
          </div>

          {isAdmin && (
            <Button
              size="sm"
              variant="outline"
              disabled={complete.isPending}
              onClick={() =>
                complete.mutate(active.id, {
                  onSuccess: (carried) =>
                    setNotice(
                      carried === 0
                        ? `${active.name} completed. Everything shipped.`
                        : `${active.name} completed. ${carried} unfinished ${
                            carried === 1 ? 'issue' : 'issues'
                          } returned to the backlog.`,
                    ),
                })
              }
            >
              Complete sprint
            </Button>
          )}
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">No active sprint</p>
          {isAdmin && nextPlanned && (
            <Button size="sm" disabled={start.isPending} onClick={() => start.mutate(nextPlanned.id)}>
              Start {nextPlanned.name}
            </Button>
          )}
        </>
      )}

      {notice && (
        <p role="status" data-testid="sprint-notice" className="w-full text-xs text-muted-foreground">
          {notice}
        </p>
      )}
    </div>
  )
}
