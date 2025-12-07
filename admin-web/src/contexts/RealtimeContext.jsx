import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { RealtimeContext } from './RealtimeContextValue'

export function RealtimeProvider({ children }) {
  const channelsRef = useRef({})
  const channelConfigsRef = useRef({})
  const reconnectTimeoutsRef = useRef({})
  const [isConnected, setIsConnected] = useState(false)

  /**
   * Cleanup một channel cụ thể
   */
  const cleanupChannel = useCallback((channelName) => {
    if (channelsRef.current[channelName]) {
      supabase.removeChannel(channelsRef.current[channelName])
      delete channelsRef.current[channelName]
    }
    // Clear any pending reconnect timeout
    if (reconnectTimeoutsRef.current[channelName]) {
      clearTimeout(reconnectTimeoutsRef.current[channelName])
      delete reconnectTimeoutsRef.current[channelName]
    }
  }, [])

  /**
   * Cleanup tất cả channels
   */
  const cleanupAllChannels = useCallback(() => {
    Object.keys(channelsRef.current).forEach((channelName) => {
      cleanupChannel(channelName)
    })
  }, [cleanupChannel])

  /**
   * Internal function to create and subscribe to a channel
   */
  const subscribeToChannel = (config, channelName) => {
    const { name, table, filter, event = '*', schema = 'public', onInsert, onUpdate, onDelete, onChange } = config

    // Tạo channel mới
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event,
          schema,
          table,
          ...(filter && { filter }),
        },
        async (payload) => {
          console.log(` [${name}] Event received:`, {
            eventType: payload.eventType,
            table: table,
            new: payload.new,
            old: payload.old,
          })

          // Gọi callback tương ứng
          switch (payload.eventType) {
            case 'INSERT':
              if (onInsert) await onInsert(payload)
              else if (onChange) await onChange(payload)
              break
            case 'UPDATE':
              if (onUpdate) await onUpdate(payload)
              else if (onChange) await onChange(payload)
              break
            case 'DELETE':
              if (onDelete) await onDelete(payload)
              else if (onChange) await onChange(payload)
              break
            default:
              if (onChange) await onChange(payload)
          }
        }
      )
      .subscribe((status, error) => {
        if (error) {
          console.error(`[${name}] Subscription error:`, error)
        }

        if (status === 'SUBSCRIBED') {
          channelsRef.current[name] = channel
          setIsConnected(true)
        } else if (status === 'CHANNEL_ERROR') {
          // Retry sau 3 giây
          reconnectTimeoutsRef.current[name] = setTimeout(() => {
            // Re-create channel
            const newChannelName = `${name}_${Date.now()}`
            subscribeToChannel(config, newChannelName)
          }, 3000)
        } else if (status === 'CLOSED') {
          delete channelsRef.current[name]
        }
      })

    return channel
  }

  /**
   * Setup một realtime channel
   */
  const setupChannel = useCallback(
    (config) => {
      const { name, table } = config

      if (!name || !table) {
        console.error('setupChannel: Missing required fields (name, table)')
        return null
      }

      // Lưu config để có thể recreate
      channelConfigsRef.current[name] = config

      // Cleanup channel cũ nếu tồn tại
      cleanupChannel(name)

      // Tạo unique channel name
      const uniqueChannelName = `${name}_${Date.now()}`

      return subscribeToChannel(config, uniqueChannelName)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cleanupChannel]
  )

  /**
   * Setup nhiều channels
   */
  const setupChannels = useCallback(
    (configs) => {
      if (!Array.isArray(configs)) {
        console.error('setupChannels: configs must be an array')
        return
      }
      configs.forEach((config) => setupChannel(config))
    },
    [setupChannel]
  )

  /**
   * Recreate tất cả channels
   */
  const recreateAllChannels = useCallback(() => {
    const configs = Object.values(channelConfigsRef.current)
    if (configs.length === 0) return

    configs.forEach((config) => {
      setTimeout(() => setupChannel(config), 100)
    })
  }, [setupChannel])

  // Xử lý visibility change (tab bị ẩn/hiện)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setTimeout(() => recreateAllChannels(), 500)
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [recreateAllChannels])

  // Xử lý online/offline
  useEffect(() => {
    const handleOnline = () => {
      console.log('🌐 Browser is online, recreating channels...')
      setTimeout(() => recreateAllChannels(), 1000)
    }

    const handleOffline = () => {
      console.log('📴 Browser is offline')
      setIsConnected(false)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [recreateAllChannels])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupAllChannels()
      channelConfigsRef.current = {}
    }
  }, [cleanupAllChannels])

  const value = {
    setupChannel,
    setupChannels,
    cleanupChannel,
    cleanupAllChannels,
    recreateAllChannels,
    isConnected,
  }

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>
}
