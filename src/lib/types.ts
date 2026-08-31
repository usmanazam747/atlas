import type { Database } from './database.types'

type Tables = Database['public']['Tables']
type Enums = Database['public']['Enums']

export type OrgRole = Enums['org_role']
export type IssueType = Enums['issue_type']
export type IssueStatus = Enums['issue_status']
export type IssuePriority = Enums['issue_priority']
export type SprintState = Enums['sprint_state']

export type Profile = Tables['profiles']['Row']
export type Project = Tables['projects']['Row']
export type Sprint = Tables['sprints']['Row']
export type Issue = Tables['issues']['Row']
export type Comment = Tables['comments']['Row']
export type Activity = Tables['activity']['Row']

export type IssueWithPeople = Issue & {
  assignee: Pick<Profile, 'id' | 'display_name'> | null
  reporter: Pick<Profile, 'id' | 'display_name'> | null
}

export type CommentWithAuthor = Comment & {
  author: Pick<Profile, 'id' | 'display_name'> | null
}

export type ActivityWithActor = Activity & {
  actor: Pick<Profile, 'id' | 'display_name'> | null
}

export const STATUSES: IssueStatus[] = ['todo', 'in_progress', 'in_review', 'done']

export const STATUS_LABEL: Record<IssueStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  in_review: 'In Review',
  done: 'Done',
}

export const TYPE_LABEL: Record<IssueType, string> = {
  task: 'Task',
  bug: 'Bug',
  story: 'Story',
  epic: 'Epic',
}

export const PRIORITY_LABEL: Record<IssuePriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
}

export const TYPE_STYLE: Record<IssueType, string> = {
  task: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  bug: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  story: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  epic: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
}

export const PRIORITY_STYLE: Record<IssuePriority, string> = {
  low: 'text-muted-foreground',
  medium: 'text-sky-600 dark:text-sky-400',
  high: 'text-amber-600 dark:text-amber-400',
  urgent: 'text-rose-600 dark:text-rose-400',
}

export function canWrite(role: OrgRole | null): boolean {
  return role === 'admin' || role === 'member'
}

export function issueKey(project: Pick<Project, 'key'>, issue: Pick<Issue, 'key_num'>): string {
  return `${project.key}-${issue.key_num}`
}
