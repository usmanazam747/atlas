import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/field'
import { signIn, signUp } from '@/lib/auth'

const schema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(8, 'At least 8 characters'),
  displayName: z.string().trim().max(80).optional(),
})

type FormData = z.infer<typeof schema>

export function LoginPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) })

  const onSubmit = handleSubmit(async ({ email, password, displayName }) => {
    setServerError(null)
    try {
      if (mode === 'signin') await signIn(email, password)
      else await signUp(email, password, displayName?.trim() || email.split('@')[0]!)
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong')
    }
  })

  return (
    <div className="flex min-h-dvh items-center justify-center bg-muted/40 p-6">
      <div className="w-full max-w-sm rounded-xl border bg-card p-8 shadow-sm">
        <h1 className="text-xl font-semibold tracking-tight">Atlas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === 'signin' ? 'Sign in to your workspace' : 'Create an account'}
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          {mode === 'signup' && (
            <div className="space-y-1.5">
              <Label htmlFor="displayName">Name</Label>
              <Input id="displayName" autoComplete="name" {...register('displayName')} />
              <FieldError>{errors.displayName?.message}</FieldError>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" {...register('email')} />
            <FieldError>{errors.email?.message}</FieldError>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              {...register('password')}
            />
            <FieldError>{errors.password?.message}</FieldError>
          </div>

          {serverError && (
            <p role="alert" className="text-sm text-destructive">
              {serverError}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Working…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </Button>
        </form>

        <button
          type="button"
          className="mt-4 w-full text-center text-sm text-muted-foreground hover:text-foreground"
          onClick={() => {
            setMode(mode === 'signin' ? 'signup' : 'signin')
            setServerError(null)
          }}
        >
          {mode === 'signin' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
        </button>

        <p className="mt-6 border-t pt-4 text-xs text-muted-foreground">
          Local seed users — password <code className="font-mono">password123</code>
          <br />
          alice@atlas.test (admin) · bob@atlas.test (member) · carol@atlas.test (viewer)
        </p>
      </div>
    </div>
  )
}
