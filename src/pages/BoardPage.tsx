import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { IssueCardBody, SortableIssueCard } from '@/components/IssueCard'
import { IssueDialog } from '@/components/IssueDialog'
import { IssuePanel } from '@/components/IssuePanel'
import { SprintBar } from '@/components/SprintBar'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import { rankForInsert, rankForMove } from '@/lib/rank'
import { useIssues, useMoveIssue, useSprints, useWorkspace } from '@/lib/queries'
import { STATUSES, STATUS_LABEL, canWrite, type IssueStatus, type IssueWithPeople } from '@/lib/types'

export function BoardPage() {
  const { userId } = useAuth()
  const { data: workspace } = useWorkspace(userId)
  const projectId = workspace?.project.id
  const { data: issues = [], isPending } = useIssues(projectId)
  const { data: sprints = [] } = useSprints(projectId)
  const move = useMoveIssue(projectId ?? '')

  const [dragging, setDragging] = useState<IssueWithPeople | null>(null)
  const [openIssue, setOpenIssue] = useState<IssueWithPeople | null>(null)
  const [creating, setCreating] = useState(false)

  const readOnly = !canWrite(workspace?.role ?? null)
  const activeSprint = sprints.find((s) => s.state === 'active') ?? null

  const sensors = useSensors(
    // A 5px threshold keeps a click on a card a click, not a one-pixel drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      // Space alone, so Enter stays free to open the card.
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  )

  // The board shows the active sprint; with no active sprint it shows everything
  // already assigned to a sprint, so the columns are never mysteriously empty.
  const boardIssues = useMemo(
    () =>
      issues.filter((i) => (activeSprint ? i.sprint_id === activeSprint.id : i.sprint_id !== null)),
    [issues, activeSprint],
  )

  const columns = useMemo(() => {
    const byStatus = new Map<IssueStatus, IssueWithPeople[]>(STATUSES.map((s) => [s, []]))
    for (const issue of boardIssues) byStatus.get(issue.status)?.push(issue)
    for (const list of byStatus.values()) list.sort((a, b) => a.rank - b.rank)
    return byStatus
  }, [boardIssues])

  function handleDragStart(event: DragStartEvent) {
    setDragging(boardIssues.find((i) => i.id === event.active.id) ?? null)
  }

  function handleDragEnd(event: DragEndEvent) {
    setDragging(null)
    const { active, over } = event
    if (!over) return

    const issue = boardIssues.find((i) => i.id === active.id)
    if (!issue) return

    // `over` is either another card or an empty column's droppable.
    const overIssue = boardIssues.find((i) => i.id === over.id)
    const targetStatus = (overIssue?.status ?? (over.id as IssueStatus)) as IssueStatus
    if (!STATUSES.includes(targetStatus)) return

    const target = columns.get(targetStatus) ?? []

    if (targetStatus === issue.status) {
      const from = target.findIndex((i) => i.id === issue.id)
      const to = overIssue ? target.findIndex((i) => i.id === overIssue.id) : target.length - 1
      if (from === to || from < 0 || to < 0) return
      move.mutate({
        id: issue.id,
        status: targetStatus,
        rank: rankForMove(target.map((i) => i.rank), from, to),
      })
      return
    }

    const to = overIssue ? target.findIndex((i) => i.id === overIssue.id) : target.length
    move.mutate({
      id: issue.id,
      status: targetStatus,
      rank: rankForInsert(target.map((i) => i.rank), to < 0 ? target.length : to),
    })
  }

  if (!workspace) return null

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col">
      <SprintBar workspace={workspace} sprints={sprints} issues={issues} />

      <div className="flex items-center gap-3 px-6 pb-3">
        <h1 className="text-lg font-semibold tracking-tight">Board</h1>
        <span className="text-sm text-muted-foreground">
          {boardIssues.length} {boardIssues.length === 1 ? 'issue' : 'issues'}
        </span>
        {!readOnly && (
          <Button size="sm" className="ml-auto" onClick={() => setCreating(true)}>
            <Plus /> New issue
          </Button>
        )}
        {readOnly && (
          <span className="ml-auto text-xs text-muted-foreground">
            Read-only — your role is viewer
          </span>
        )}
      </div>

      {isPending ? (
        <p className="px-6 text-sm text-muted-foreground">Loading issues…</p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setDragging(null)}
        >
          <div className="flex flex-1 gap-4 overflow-x-auto px-6 pb-6">
            {STATUSES.map((status) => (
              <Column
                key={status}
                status={status}
                issues={columns.get(status) ?? []}
                projectKey={workspace.project.key}
                onOpen={setOpenIssue}
                readOnly={readOnly}
              />
            ))}
          </div>

          <DragOverlay>
            {dragging && (
              <div className="w-72">
                <IssueCardBody issue={dragging} projectKey={workspace.project.key} dragging />
              </div>
            )}
          </DragOverlay>
        </DndContext>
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
          defaultSprintId={activeSprint?.id ?? null}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  )
}

function Column({
  status,
  issues,
  projectKey,
  onOpen,
  readOnly,
}: {
  status: IssueStatus
  issues: IssueWithPeople[]
  projectKey: string
  onOpen: (issue: IssueWithPeople) => void
  readOnly: boolean
}) {
  // Registering the column itself as a drop target is what makes an empty
  // column reachable — with only cards as targets there is nothing to drop onto.
  const { setNodeRef, isOver } = useDroppable({ id: status })

  return (
    <section
      className="flex w-72 shrink-0 flex-col rounded-xl bg-muted/60 p-2"
      data-testid={`column-${status}`}
    >
      <header className="flex items-center gap-2 px-2 py-1.5">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {STATUS_LABEL[status]}
        </h2>
        <span className="text-xs tabular-nums text-muted-foreground">{issues.length}</span>
      </header>

      <SortableContext items={issues.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <ul
          ref={setNodeRef}
          className={cnColumn(isOver)}
          aria-label={`${STATUS_LABEL[status]} column`}
        >
          {issues.map((issue) => (
            <SortableIssueCard
              key={issue.id}
              issue={issue}
              projectKey={projectKey}
              onOpen={onOpen}
              disabled={readOnly}
            />
          ))}
          {issues.length === 0 && (
            <li className="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
              Nothing here
            </li>
          )}
        </ul>
      </SortableContext>
    </section>
  )
}

function cnColumn(isOver: boolean): string {
  return `flex min-h-24 flex-1 flex-col gap-2 rounded-lg p-1 transition-colors ${
    isOver ? 'bg-primary/5 ring-2 ring-primary/30' : ''
  }`
}
