import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { IssueDialog } from '@/components/IssueDialog'
import { IssuePanel } from '@/components/IssuePanel'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import { useIssues, useSprints, useUpdateIssue, useWorkspace } from '@/lib/queries'
import {
  PRIORITY_LABEL,
  PRIORITY_STYLE,
  STATUS_LABEL,
  TYPE_LABEL,
  TYPE_STYLE,
  canWrite,
  type IssueWithPeople,
} from '@/lib/types'
import { cn } from '@/lib/utils'

export function BacklogPage() {
  const { userId } = useAuth()
  const { data: workspace } = useWorkspace(userId)
  const { data: issues = [], isPending } = useIssues(workspace?.project.id)
  const { data: sprints = [] } = useSprints(workspace?.project.id)
  const update = useUpdateIssue(workspace?.project.id ?? '')

  const [openIssue, setOpenIssue] = useState<IssueWithPeople | null>(null)
  const [creating, setCreating] = useState(false)

  const backlog = useMemo(
    () => issues.filter((i) => i.sprint_id === null).sort((a, b) => a.rank - b.rank),
    [issues],
  )
  const activeSprint = sprints.find((s) => s.state === 'active') ?? null
  const readOnly = !canWrite(workspace?.role ?? null)

  if (!workspace) return null

  return (
    <div className="px-6 pb-10 pt-4">
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-semibold tracking-tight">Backlog</h1>
        <span className="text-sm text-muted-foreground">
          {backlog.length} {backlog.length === 1 ? 'issue' : 'issues'}
        </span>
        {!readOnly && (
          <Button size="sm" className="ml-auto" onClick={() => setCreating(true)}>
            <Plus /> New issue
          </Button>
        )}
      </div>

      {isPending ? (
        <p className="mt-6 text-sm text-muted-foreground">Loading…</p>
      ) : backlog.length === 0 ? (
        <p className="mt-10 rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          Backlog is empty. Everything is in a sprint.
        </p>
      ) : (
        <ul className="mt-4 divide-y rounded-xl border bg-card" data-testid="backlog-list">
          {backlog.map((issue) => (
            <li
              key={issue.id}
              data-testid="backlog-row"
              data-issue-key={`${workspace.project.key}-${issue.key_num}`}
              className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50"
            >
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => setOpenIssue(issue)}
              >
                <Badge className={TYPE_STYLE[issue.type]}>{TYPE_LABEL[issue.type]}</Badge>
                <span className="font-mono text-xs text-muted-foreground">
                  {workspace.project.key}-{issue.key_num}
                </span>
                <span className="truncate text-sm">{issue.title}</span>
              </button>

              <span className={cn('hidden text-xs sm:inline', PRIORITY_STYLE[issue.priority])}>
                {PRIORITY_LABEL[issue.priority]}
              </span>
              <span className="hidden w-20 text-xs text-muted-foreground md:inline">
                {STATUS_LABEL[issue.status]}
              </span>
              {issue.points !== null && (
                <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[11px] tabular-nums">
                  {issue.points}
                </span>
              )}
              <Avatar name={issue.assignee?.display_name} size={22} />

              {!readOnly && activeSprint && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    update.mutate({ id: issue.id, patch: { sprint_id: activeSprint.id } })
                  }
                >
                  To sprint
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {openIssue && (
        <IssuePanel
          issueId={openIssue.id}
          workspace={workspace}
          userId={userId!}
          onClose={() => setOpenIssue(null)}
        />
      )}
      {creating && (
        <IssueDialog
          workspace={workspace}
          userId={userId!}
          defaultSprintId={null}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  )
}
