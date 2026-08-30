import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowUp, ChevronsDown, ChevronUp, Minus } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import {
  PRIORITY_LABEL,
  PRIORITY_STYLE,
  TYPE_LABEL,
  TYPE_STYLE,
  type IssuePriority,
  type IssueWithPeople,
} from '@/lib/types'
import { cn } from '@/lib/utils'

const PRIORITY_ICON: Record<IssuePriority, typeof ArrowUp> = {
  low: ChevronsDown,
  medium: Minus,
  high: ChevronUp,
  urgent: ArrowUp,
}

export function IssueCardBody({
  issue,
  projectKey,
  dragging,
}: {
  issue: IssueWithPeople
  projectKey: string
  dragging?: boolean
}) {
  const PriorityIcon = PRIORITY_ICON[issue.priority]
  return (
    <div
      className={cn(
        'rounded-lg border bg-card p-3 shadow-xs transition-shadow',
        dragging ? 'shadow-lg' : 'hover:shadow-sm',
      )}
    >
      <p className="text-sm leading-snug">{issue.title}</p>

      {issue.labels.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {issue.labels.map((label) => (
            <Badge key={label} className="bg-secondary text-secondary-foreground">
              {label}
            </Badge>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center gap-2">
        <Badge className={TYPE_STYLE[issue.type]}>{TYPE_LABEL[issue.type]}</Badge>
        <span className="font-mono text-xs text-muted-foreground">
          {projectKey}-{issue.key_num}
        </span>
        <PriorityIcon
          className={cn('size-3.5', PRIORITY_STYLE[issue.priority])}
          aria-label={`${PRIORITY_LABEL[issue.priority]} priority`}
        />
        <div className="ml-auto flex items-center gap-2">
          {issue.points !== null && (
            <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-secondary-foreground">
              {issue.points}
            </span>
          )}
          <Avatar name={issue.assignee?.display_name} size={20} />
        </div>
      </div>
    </div>
  )
}

export function SortableIssueCard({
  issue,
  projectKey,
  onOpen,
  disabled,
}: {
  issue: IssueWithPeople
  projectKey: string
  onOpen: (issue: IssueWithPeople) => void
  disabled: boolean
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: issue.id,
    disabled,
  })

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn('list-none', isDragging && 'opacity-40')}
      data-testid="issue-card"
      data-issue-key={`${projectKey}-${issue.key_num}`}
      data-status={issue.status}
    >
      {/* The whole card is the drag handle; a click that never became a drag
          opens the detail panel, which is what people expect from a board.

          When dragging is disabled the dnd props are left off entirely rather
          than passed with disabled:true — dnd-kit would mark the card
          aria-disabled, and a viewer who cannot reorder must still be able to
          open and read an issue. */}
      <div
        {...(disabled ? {} : attributes)}
        {...(disabled ? {} : listeners)}
        role="button"
        tabIndex={0}
        onClick={() => onOpen(issue)}
        onKeyDown={(e) => {
          // Space picks the card up (dnd-kit's keyboard sensor is configured to
          // Space only), Enter opens it. Spreading `listeners` would otherwise
          // have its onKeyDown silently replaced by this one, so unhandled keys
          // are delegated back to it explicitly.
          if (e.key === 'Enter') {
            e.preventDefault()
            onOpen(issue)
            return
          }
          if (!disabled) listeners?.onKeyDown?.(e)
        }}
        className={cn(
          'rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          disabled ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing',
        )}
      >
        <IssueCardBody issue={issue} projectKey={projectKey} />
      </div>
    </li>
  )
}
