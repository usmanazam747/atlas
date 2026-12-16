import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { FieldError, Input, Label, Textarea } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { useCreateIssue, useMembers, useUpdateIssue, type Workspace } from '@/lib/queries'
import {
  PRIORITY_LABEL,
  TYPE_LABEL,
  type IssuePriority,
  type IssueType,
  type IssueWithPeople,
} from '@/lib/types'

const UNASSIGNED = '__unassigned__'
const NO_SPRINT = '__backlog__'

const schema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().max(20000),
  type: z.enum(['task', 'bug', 'story', 'epic']),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  assignee: z.string(),
  points: z
    .string()
    .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) <= 100), 'Whole number, 0–100'),
})

type FormData = z.infer<typeof schema>

const TYPE_OPTIONS = Object.entries(TYPE_LABEL) as ReadonlyArray<readonly [IssueType, string]>
const PRIORITY_OPTIONS = Object.entries(PRIORITY_LABEL) as ReadonlyArray<
  readonly [IssuePriority, string]
>

export function IssueDialog({
  workspace,
  userId,
  issue,
  defaultSprintId = null,
  onClose,
}: {
  workspace: Workspace
  userId: string
  issue?: IssueWithPeople
  defaultSprintId?: string | null
  onClose: () => void
}) {
  const { data: members = [] } = useMembers(workspace.orgId)
  const create = useCreateIssue(workspace.project.id, userId)
  const update = useUpdateIssue(workspace.project.id)
  const editing = Boolean(issue)

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: issue?.title ?? '',
      description: issue?.description ?? '',
      type: issue?.type ?? 'task',
      priority: issue?.priority ?? 'medium',
      assignee: issue?.assignee_id ?? UNASSIGNED,
      points: issue?.points?.toString() ?? '',
    },
  })

  const assigneeOptions: ReadonlyArray<readonly [string, string]> = [
    [UNASSIGNED, 'Unassigned'],
    ...members.map((m) => [m.id, m.display_name] as const),
  ]

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      title: values.title.trim(),
      description: values.description.trim() || null,
      type: values.type,
      priority: values.priority,
      assignee_id: values.assignee === UNASSIGNED ? null : values.assignee,
      points: values.points === '' ? null : Number(values.points),
    }
    if (issue) await update.mutateAsync({ id: issue.id, patch: payload })
    else await create.mutateAsync({ ...payload, sprint_id: defaultSprintId })
    onClose()
  })

  const error = create.error ?? update.error

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogTitle className="text-base font-semibold">
          {editing ? `Edit ${workspace.project.key}-${issue!.key_num}` : 'New issue'}
        </DialogTitle>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="title">Title</Label>
            <Input id="title" autoFocus {...register('title')} />
            <FieldError>{errors.title?.message}</FieldError>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" rows={4} {...register('description')} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="type">Type</Label>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select
                    id="type"
                    value={field.value}
                    onValueChange={field.onChange}
                    options={TYPE_OPTIONS}
                  />
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="priority">Priority</Label>
              <Controller
                control={control}
                name="priority"
                render={({ field }) => (
                  <Select
                    id="priority"
                    value={field.value}
                    onValueChange={field.onChange}
                    options={PRIORITY_OPTIONS}
                  />
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="assignee">Assignee</Label>
              <Controller
                control={control}
                name="assignee"
                render={({ field }) => (
                  <Select
                    id="assignee"
                    value={field.value}
                    onValueChange={field.onChange}
                    options={assigneeOptions}
                  />
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="points">Story points</Label>
              <Input id="points" inputMode="numeric" placeholder="—" {...register('points')} />
              <FieldError>{errors.points?.message}</FieldError>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error.message}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : editing ? 'Save' : 'Create issue'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export { NO_SPRINT, UNASSIGNED }
