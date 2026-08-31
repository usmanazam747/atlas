import { formatDistanceToNow } from 'date-fns'
import { Pencil, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { IssueDialog } from '@/components/IssueDialog'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import {
  useActivity,
  useComments,
  useCreateComment,
  useDeleteIssue,
  useIssues,
  useMembers,
  useUpdateIssue,
  type Workspace,
} from '@/lib/queries'
import {
  PRIORITY_LABEL,
  STATUSES,
  STATUS_LABEL,
  TYPE_LABEL,
  TYPE_STYLE,
  canWrite,
  type IssueStatus,
} from '@/lib/types'

const STATUS_OPTIONS = STATUSES.map((s) => [s, STATUS_LABEL[s]] as const)

export function IssuePanel({
  issueId,
  workspace,
  userId,
  onClose,
}: {
  issueId: string
  workspace: Workspace
  userId: string
  onClose: () => void
}) {
  const { data: issues = [] } = useIssues(workspace.project.id)
  const { data: members = [] } = useMembers(workspace.orgId)
  const { data: comments = [] } = useComments(issueId)
  const { data: activity = [] } = useActivity(issueId)
  const update = useUpdateIssue(workspace.project.id)
  const remove = useDeleteIssue(workspace.project.id)
  const addComment = useCreateComment(issueId, userId)

  const [body, setBody] = useState('')
  const [editing, setEditing] = useState(false)

  const issue = issues.find((i) => i.id === issueId)
  const readOnly = !canWrite(workspace.role)

  // The issue can vanish underneath the panel (deleted here or elsewhere).
  if (!issue) return null

  const nameOf = (id: string | null) =>
    id ? (members.find((m) => m.id === id)?.display_name ?? 'Someone') : 'Unassigned'

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/20" onClick={onClose} aria-hidden />
      <aside
        className="fixed right-0 top-0 z-50 flex h-dvh w-full max-w-xl flex-col border-l bg-background shadow-xl"
        aria-label={`Issue ${workspace.project.key}-${issue.key_num}`}
      >
        <header className="flex items-center gap-2 border-b px-5 py-3">
          <Badge className={TYPE_STYLE[issue.type]}>{TYPE_LABEL[issue.type]}</Badge>
          <span className="font-mono text-sm text-muted-foreground">
            {workspace.project.key}-{issue.key_num}
          </span>
          <div className="ml-auto flex items-center gap-1">
            {!readOnly && (
              <>
                <Button variant="ghost" size="icon" onClick={() => setEditing(true)} title="Edit">
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  title="Delete"
                  onClick={() => {
                    remove.mutate(issue.id)
                    onClose()
                  }}
                >
                  <Trash2 />
                </Button>
              </>
            )}
            <Button variant="ghost" size="icon" onClick={onClose} title="Close">
              <X />
            </Button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <h2 className="text-lg font-semibold leading-snug">{issue.title}</h2>

          {issue.description && (
            <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">
              {issue.description}
            </p>
          )}

          <dl className="mt-5 grid grid-cols-[7rem_1fr] items-center gap-y-3 text-sm">
            <dt className="text-muted-foreground">Status</dt>
            <dd>
              <Select
                value={issue.status}
                disabled={readOnly}
                className="h-8 w-48"
                options={STATUS_OPTIONS}
                onValueChange={(status: IssueStatus) =>
                  update.mutate({ id: issue.id, patch: { status } })
                }
              />
            </dd>

            <dt className="text-muted-foreground">Assignee</dt>
            <dd className="flex items-center gap-2">
              <Avatar name={issue.assignee?.display_name} size={22} />
              <span>{issue.assignee?.display_name ?? 'Unassigned'}</span>
            </dd>

            <dt className="text-muted-foreground">Reporter</dt>
            <dd>{issue.reporter?.display_name ?? '—'}</dd>

            <dt className="text-muted-foreground">Priority</dt>
            <dd>{PRIORITY_LABEL[issue.priority]}</dd>

            <dt className="text-muted-foreground">Points</dt>
            <dd className="tabular-nums">{issue.points ?? '—'}</dd>

            {issue.labels.length > 0 && (
              <>
                <dt className="text-muted-foreground">Labels</dt>
                <dd className="flex flex-wrap gap-1">
                  {issue.labels.map((l) => (
                    <Badge key={l} className="bg-secondary text-secondary-foreground">
                      {l}
                    </Badge>
                  ))}
                </dd>
              </>
            )}
          </dl>

          <section className="mt-8">
            <h3 className="text-sm font-semibold">Comments</h3>
            <ul className="mt-3 space-y-4">
              {comments.map((c) => (
                <li key={c.id} className="flex gap-3">
                  <Avatar name={c.author?.display_name} size={26} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">
                      <span className="font-medium">{c.author?.display_name ?? 'Someone'}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(c.created_at), { addSuffix: true })}
                      </span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                      {c.body}
                    </p>
                  </div>
                </li>
              ))}
              {comments.length === 0 && (
                <li className="text-sm text-muted-foreground">No comments yet.</li>
              )}
            </ul>

            {!readOnly && (
              <form
                className="mt-4 space-y-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  const trimmed = body.trim()
                  if (!trimmed) return
                  addComment.mutate(trimmed, { onSuccess: () => setBody('') })
                }}
              >
                <Textarea
                  aria-label="Add a comment"
                  placeholder="Leave a comment…"
                  rows={3}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
                <div className="flex justify-end">
                  <Button type="submit" size="sm" disabled={!body.trim() || addComment.isPending}>
                    Comment
                  </Button>
                </div>
              </form>
            )}
          </section>

          <section className="mt-8">
            <h3 className="text-sm font-semibold">Activity</h3>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {activity.map((a) => (
                <li key={a.id}>
                  <span className="font-medium text-foreground">
                    {a.actor?.display_name ?? 'System'}
                  </span>{' '}
                  {describe(a.field, a.old_value, a.new_value, nameOf)}{' '}
                  <span className="text-xs">
                    · {formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </aside>

      {editing && (
        <IssueDialog
          workspace={workspace}
          userId={userId}
          issue={issue}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  )
}

function describe(
  field: string,
  oldValue: string | null,
  newValue: string | null,
  nameOf: (id: string | null) => string,
): string {
  if (field === 'created') return 'created this issue'
  if (field === 'status') {
    return `moved it from ${STATUS_LABEL[oldValue as IssueStatus] ?? oldValue} to ${
      STATUS_LABEL[newValue as IssueStatus] ?? newValue
    }`
  }
  if (field === 'assignee') {
    return newValue ? `assigned it to ${nameOf(newValue)}` : 'unassigned it'
  }
  if (field === 'sprint') return newValue ? 'added it to a sprint' : 'moved it to the backlog'
  return `changed ${field} from ${oldValue ?? '—'} to ${newValue ?? '—'}`
}
