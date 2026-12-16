import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { Database } from './database.types'
import { supabase } from './supabase'
import type {
  ActivityWithActor,
  CommentWithAuthor,
  IssueStatus,
  IssueWithPeople,
  OrgRole,
  Profile,
  Project,
  Sprint,
} from './types'

export type IssueUpdate = Database['public']['Tables']['issues']['Update']

const PEOPLE = 'assignee:profiles!issues_assignee_id_fkey(id,display_name),reporter:profiles!issues_reporter_id_fkey(id,display_name)'

function unwrap<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message)
  return data as T
}

export const keys = {
  workspace: (userId: string | null) => ['workspace', userId] as const,
  members: (orgId: string) => ['members', orgId] as const,
  issues: (projectId: string) => ['issues', projectId] as const,
  sprints: (projectId: string) => ['sprints', projectId] as const,
  comments: (issueId: string) => ['comments', issueId] as const,
  activity: (issueId: string) => ['activity', issueId] as const,
}

export type Workspace = {
  orgId: string
  orgName: string
  role: OrgRole
  project: Project
}

/**
 * Resolves the signed-in user's first org + project. Multi-org switching is Stage 2.
 *
 * The user_id filter is load-bearing: members are allowed to see every
 * org_members row (the assignee picker needs them), so an unfiltered limit(1)
 * returns whichever member was created first and reports their role as yours.
 */
export function useWorkspace(userId: string | null) {
  return useQuery({
    queryKey: keys.workspace(userId),
    enabled: Boolean(userId),
    queryFn: async (): Promise<Workspace | null> => {
      const memberships = unwrap(
        await supabase
          .from('org_members')
          .select('org_id,role,orgs(id,name)')
          .eq('user_id', userId!)
          .order('created_at')
          .limit(1),
      )
      const membership = memberships[0]
      if (!membership?.orgs) return null

      const projects = unwrap(
        await supabase
          .from('projects')
          .select('*')
          .eq('org_id', membership.org_id)
          .order('created_at')
          .limit(1),
      )
      const project = projects[0]
      if (!project) return null

      return {
        orgId: membership.org_id,
        orgName: membership.orgs.name,
        role: membership.role,
        project,
      }
    },
  })
}

export function useMembers(orgId: string | undefined) {
  return useQuery({
    queryKey: keys.members(orgId ?? ''),
    enabled: Boolean(orgId),
    queryFn: async (): Promise<Profile[]> => {
      const rows = unwrap(
        await supabase.from('org_members').select('profiles(*)').eq('org_id', orgId!),
      )
      return rows.flatMap((r) => (r.profiles ? [r.profiles] : []))
    },
  })
}

export function useIssues(projectId: string | undefined) {
  return useQuery({
    queryKey: keys.issues(projectId ?? ''),
    enabled: Boolean(projectId),
    queryFn: async (): Promise<IssueWithPeople[]> =>
      unwrap(
        await supabase
          .from('issues')
          .select(`*,${PEOPLE}`)
          .eq('project_id', projectId!)
          .order('rank'),
      ) as IssueWithPeople[],
  })
}

export function useSprints(projectId: string | undefined) {
  return useQuery({
    queryKey: keys.sprints(projectId ?? ''),
    enabled: Boolean(projectId),
    queryFn: async (): Promise<Sprint[]> =>
      unwrap(
        await supabase.from('sprints').select('*').eq('project_id', projectId!).order('created_at'),
      ),
  })
}

export function useComments(issueId: string | undefined) {
  return useQuery({
    queryKey: keys.comments(issueId ?? ''),
    enabled: Boolean(issueId),
    queryFn: async (): Promise<CommentWithAuthor[]> =>
      unwrap(
        await supabase
          .from('comments')
          .select('*,author:profiles(id,display_name)')
          .eq('issue_id', issueId!)
          .order('created_at'),
      ) as CommentWithAuthor[],
  })
}

export function useActivity(issueId: string | undefined) {
  return useQuery({
    queryKey: keys.activity(issueId ?? ''),
    enabled: Boolean(issueId),
    queryFn: async (): Promise<ActivityWithActor[]> =>
      unwrap(
        await supabase
          .from('activity')
          .select('*,actor:profiles(id,display_name)')
          .eq('issue_id', issueId!)
          .order('created_at', { ascending: false }),
      ) as ActivityWithActor[],
  })
}

// ------------------------------------------------------------------ mutations

export type IssueDraft = {
  title: string
  description: string | null
  type: IssueWithPeople['type']
  priority: IssueWithPeople['priority']
  assignee_id: string | null
  points: number | null
  sprint_id: string | null
}

export function useCreateIssue(projectId: string, reporterId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (draft: IssueDraft) => {
      const rank = await nextRank(projectId, draft.sprint_id)
      return unwrap(
        await supabase
          .from('issues')
          .insert({ ...draft, project_id: projectId, reporter_id: reporterId, rank })
          .select(`*,${PEOPLE}`)
          .single(),
      )
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.issues(projectId) }),
  })
}

export function useUpdateIssue(projectId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: IssueUpdate }) =>
      unwrap(await supabase.from('issues').update(patch).eq('id', id).select(`*,${PEOPLE}`).single()),
    onSuccess: (_data, { id }) => {
      void qc.invalidateQueries({ queryKey: keys.issues(projectId) })
      void qc.invalidateQueries({ queryKey: keys.activity(id) })
    },
  })
}

export function useDeleteIssue(projectId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('issues').delete().eq('id', id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.issues(projectId) }),
  })
}

/**
 * Board/backlog move. Applies the new column and rank optimistically and rolls
 * the whole list back if the write fails — a card must never sit in a column
 * the database rejected.
 */
export function useMoveIssue(projectId: string) {
  const qc = useQueryClient()
  const key = keys.issues(projectId)
  return useMutation({
    mutationFn: async ({
      id,
      status,
      rank,
      sprintId,
    }: {
      id: string
      status: IssueStatus
      rank: number
      sprintId?: string | null
    }) => {
      const patch: IssueUpdate = { status, rank }
      if (sprintId !== undefined) patch.sprint_id = sprintId
      const { error } = await supabase.from('issues').update(patch).eq('id', id)
      if (error) throw new Error(error.message)
    },
    onMutate: async ({ id, status, rank, sprintId }) => {
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<IssueWithPeople[]>(key)
      qc.setQueryData<IssueWithPeople[]>(key, (old) =>
        (old ?? []).map((i) =>
          i.id === id
            ? { ...i, status, rank, sprint_id: sprintId === undefined ? i.sprint_id : sprintId }
            : i,
        ),
      )
      return { previous }
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) qc.setQueryData(key, context.previous)
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: key }),
  })
}

export function useCreateComment(issueId: string, authorId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: string) =>
      unwrap(
        await supabase
          .from('comments')
          .insert({ issue_id: issueId, author_id: authorId, body })
          .select('*,author:profiles(id,display_name)')
          .single(),
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.comments(issueId) }),
  })
}

export function useCreateSprint(projectId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ name, goal }: { name: string; goal: string | null }) =>
      unwrap(
        await supabase.from('sprints').insert({ project_id: projectId, name, goal }).select().single(),
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.sprints(projectId) }),
  })
}

export function useStartSprint(projectId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (sprintId: string) => {
      const { error } = await supabase
        .from('sprints')
        .update({ state: 'active', start_at: new Date().toISOString() })
        .eq('id', sprintId)
      // The partial unique index allows only one active sprint per project, so
      // this is the database refusing a second one rather than a UI guard.
      if (error) throw new Error(error.message)
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.sprints(projectId) }),
  })
}

/**
 * Completes a sprint and carries unfinished work back to the backlog.
 * Done issues stay attached to the sprint so its history survives; everything
 * else has its sprint cleared.
 */
export function useCompleteSprint(projectId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (sprintId: string) => {
      const carried = unwrap(
        await supabase
          .from('issues')
          .update({ sprint_id: null })
          .eq('sprint_id', sprintId)
          .neq('status', 'done')
          .select('id'),
      )
      const { error } = await supabase
        .from('sprints')
        .update({ state: 'completed', end_at: new Date().toISOString() })
        .eq('id', sprintId)
      if (error) throw new Error(error.message)
      return carried.length
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.sprints(projectId) })
      void qc.invalidateQueries({ queryKey: keys.issues(projectId) })
    },
  })
}

/** Appends after the last card in the target list. */
async function nextRank(projectId: string, sprintId: string | null): Promise<number> {
  const query = supabase
    .from('issues')
    .select('rank')
    .eq('project_id', projectId)
    .order('rank', { ascending: false })
    .limit(1)
  const rows = unwrap(sprintId ? await query.eq('sprint_id', sprintId) : await query.is('sprint_id', null))
  return (rows[0]?.rank ?? 0) + 1000
}

export function invalidateAll(qc: QueryClient, projectId: string): void {
  void qc.invalidateQueries({ queryKey: keys.issues(projectId) })
  void qc.invalidateQueries({ queryKey: keys.sprints(projectId) })
}
