import { useCallback, useEffect, useRef, useState } from 'react'
import { DEFAULT_ROLE, getRoleConfig } from '../config/routes'
import { supabase } from '../lib/supabase'
import { AuthContext } from './AuthContext'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const loadProfileAbortController = useRef(null)
  const lastLoadedUserId = useRef(null) // Track last loaded user

  const buildUserState = useCallback((authUser) => {
    if (!authUser) return null
    
    const userRole = authUser.user_metadata?.role || DEFAULT_ROLE
    const roleConfig = getRoleConfig(userRole)

    return {
      id: authUser.id,
      email: authUser.email,
      name: authUser.user_metadata?.name || authUser.email?.split('@')[0] || 'User',
      role: userRole,
      image: authUser.user_metadata?.avatar_url || null,
      roleConfig,
    }
  }, [])

  const loadProfile = useCallback(async (authUser) => {
    const userId = authUser?.id

    // Skip if same user already loaded
    if (userId && userId === lastLoadedUserId.current && user !== null) {
      setLoading(false)
      return
    }

    // Cancel any in-flight request
    if (loadProfileAbortController.current) {
      loadProfileAbortController.current.abort()
    }
    loadProfileAbortController.current = new AbortController()
    const signal = loadProfileAbortController.current.signal

    setLoading(true)

    try {
      if (!authUser) {
        setUser(null)
        lastLoadedUserId.current = null
        return
      }

      if (signal.aborted) return

      // Try to sync with database
      const syncWithDatabase = async () => {
        try {
          const timeoutPromise = new Promise((_, reject) => 
            setTimeout(() => reject(new Error('timeout')), 5000)
          )

          const queryPromise = supabase
            .from('users')
            .select('role, name, image')
            .eq('id', authUser.id)
            .abortSignal(signal)
            .single()

          const { data, error } = await Promise.race([
            queryPromise,
            timeoutPromise
          ])

          if (!error && data) {
            // Update auth metadata if role changed
            if (data.role !== authUser.user_metadata?.role) {
              await supabase.auth.updateUser({
                data: { 
                  role: data.role,
                  name: data.name,
                  avatar_url: data.image,
                }
              })
            }
            return data
          }
        } catch (err) {
          if (err.name === 'AbortError') {
            return null
          }
          console.warn('Database sync failed:', err.message)
        }
        return null
      }

      const dbData = await syncWithDatabase()

      if (signal.aborted) return

      // Build and set user state
      const newUser = dbData ? {
        id: authUser.id,
        email: authUser.email,
        name: dbData.name || authUser.user_metadata?.name || authUser.email?.split('@')[0],
        role: dbData.role || DEFAULT_ROLE,
        image: dbData.image || authUser.user_metadata?.avatar_url,
        roleConfig: getRoleConfig(dbData.role || DEFAULT_ROLE),
      } : buildUserState(authUser)

      setUser(newUser)
      lastLoadedUserId.current = userId //  Mark as loaded
      
    } catch (err) {
      if (err.name === 'AbortError') {
        return
      }
      console.error(' loadProfile error:', err)
      setUser(buildUserState(authUser))
      lastLoadedUserId.current = userId
    } finally {
      if (!signal.aborted) {
        setLoading(false)
      }
    }
  }, [buildUserState, user]) // Add user to deps

  useEffect(() => {
    let mounted = true
    let subscription = null

    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      
      if (mounted) {
        await loadProfile(session?.user ?? null)
      }
    }

    init()

    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        //  Only reload on significant events
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
          if (mounted) {
            await loadProfile(session?.user ?? null)
          }
        } else if (event === 'TOKEN_REFRESHED') {
          //  Don't reload on token refresh
        }
      }
    )
    
    subscription = authListener.subscription

    return () => {
      mounted = false
      subscription?.unsubscribe()
      if (loadProfileAbortController.current) {
        loadProfileAbortController.current.abort()
      }
    }
  }, [loadProfile])

  const signIn = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (!error && data?.user) {
      await loadProfile(data.user)
    }

    return { data, error }
  }

  const signOut = async () => {
    lastLoadedUserId.current = null //  Reset tracking
    setUser(null)
    await supabase.auth.signOut()
    localStorage.clear()
  }

  const refreshUser = useCallback(async () => {
    lastLoadedUserId.current = null //  Force reload
    const { data: { user: authUser } } = await supabase.auth.getUser()
    await loadProfile(authUser || null)
  }, [loadProfile])

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signOut, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}