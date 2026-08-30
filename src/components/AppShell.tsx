import { LogOut } from 'lucide-react'
import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { signOut, useAuth } from '@/lib/auth'
import { useMembers, useWorkspace } from '@/lib/queries'
import { cn } from '@/lib/utils'

const TABS = [
  { to: '/board', label: 'Board' },
  { to: '/backlog', label: 'Backlog' },
]

export function AppShell({ children }: { children: ReactNode }) {
  const { userId } = useAuth()
  const { data: workspace, isPending } = useWorkspace(userId)
  const { data: members } = useMembers(workspace?.orgId)
  const me = members?.find((m) => m.id === userId)

  return (
    <div className="flex min-h-dvh flex-col bg-muted/30">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="flex h-14 items-center gap-6 px-6">
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold tracking-tight">Atlas</span>
            {workspace && (
              <span className="text-sm text-muted-foreground">
                {workspace.orgName} / {workspace.project.name}
              </span>
            )}
          </div>

          <nav className="flex items-center gap-1">
            {TABS.map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-secondary text-secondary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )
                }
              >
                {tab.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            {workspace && (
              <span className="rounded-md bg-secondary px-2 py-1 text-xs font-medium capitalize text-secondary-foreground">
                {workspace.role}
              </span>
            )}
            <Avatar name={me?.display_name} size={28} />
            <Button variant="ghost" size="icon" onClick={() => void signOut()} title="Sign out">
              <LogOut />
              <span className="sr-only">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {isPending ? (
          <p className="p-6 text-sm text-muted-foreground">Loading workspace…</p>
        ) : !workspace ? (
          <div className="mx-auto mt-24 max-w-md rounded-xl border bg-card p-8 text-center">
            <h2 className="font-semibold">No workspace yet</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              This account is not a member of any organisation. Ask an admin to invite you, or sign
              in as one of the seeded users.
            </p>
          </div>
        ) : (
          children
        )}
      </main>
    </div>
  )
}
