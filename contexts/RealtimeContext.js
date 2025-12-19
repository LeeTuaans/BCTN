import { createContext, useCallback, useContext, useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import { supabase } from "../lib/supabase";
import { setupNetworkListener } from "../utils/networkHelper";

const RealtimeContext = createContext();

export const RealtimeProvider = ({ children }) => {
  // ============================================================================
  // REFS - Lưu trữ state không trigger re-render
  // ============================================================================
  const channelsRef = useRef({}); // Lưu các channel đang active: { channelName: channel }
  const channelConfigsRef = useRef({}); // LƯU CONFIG để recreate channels: { channelName: config }
  const reconnectTimeoutsRef = useRef({}); // Lưu timeout IDs để cleanup
  const recreateDebounceRef = useRef({}); // ✅ Debounce recreate để tránh spam

  // ============================================================================
  // CLEANUP FUNCTIONS
  // ============================================================================
  
  /**
   * Dọn dẹp 1 channel cụ thể
   * - Xóa channel khỏi Supabase
   * - Xóa khỏi channelsRef
   * - Clear timeout (nếu có)
   * - GIỮ NGUYÊN config trong channelConfigsRef để có thể recreate
   */
  const cleanupChannel = useCallback((channelName) => {
    // Xóa channel khỏi Supabase
    if (channelsRef.current[channelName]) {
      try {
        supabase.removeChannel(channelsRef.current[channelName]);
      } catch (error) {
        console.error(`[Realtime] Error removing channel ${channelName}:`, error);
      }
      delete channelsRef.current[channelName];
    }
    
    // Clear timeout reconnect (nếu có)
    if (reconnectTimeoutsRef.current[channelName]) {
      clearTimeout(reconnectTimeoutsRef.current[channelName]);
      delete reconnectTimeoutsRef.current[channelName];
    }
    
    //  KHÔNG xóa config để có thể recreate channel sau này
  }, []); // Empty deps - function stable

  /**
   * Dọn dẹp TẤT CẢ channels
   * - Dùng khi app vào background (iOS)
   * - Dùng khi unmount component
   */
  const cleanupAllChannels = useCallback(() => {
    console.log(`Cleaning up all channels (${Object.keys(channelsRef.current).length} total)`);
    Object.keys(channelsRef.current).forEach(channelName => {
      cleanupChannel(channelName);
    });
  }, [cleanupChannel]);

  // ============================================================================
  // SETUP CHANNEL - Core function để tạo realtime channel
  // ============================================================================
  
  /**
   * Internal function để setup channel - không dùng useCallback để tránh circular dependency
   */
  const setupChannelInternal = (config) => {
    const {
      name,
      table,
      filter,
      event = "*",
      schema = "public",
      onInsert,
      onUpdate,
      onDelete,
      onChange,
    } = config;

    // Validate input
    if (!name || !table) {
      console.error("setupChannel: Missing required fields (name, table)");
      return null;
    }

    //  Debounce: Nếu đang có request recreate cho channel này, skip
    if (recreateDebounceRef.current[name]) {
      console.log(` Skipping setup for ${name}, debounce active`);
      return channelsRef.current[name];
    }

    

    //  LƯU CONFIG VỚI HANDLERS để có thể recreate sau này
    channelConfigsRef.current[name] = config;

    // Cleanup channel cũ nếu đã tồn tại (tránh duplicate)
    if (channelsRef.current[name]) {
      try {
        supabase.removeChannel(channelsRef.current[name]);
      } catch (error) {
        console.error(`Error in cleanup: ${error.message}`);
      }
      delete channelsRef.current[name];
    }
    
    // Clear timeout nếu có
    if (reconnectTimeoutsRef.current[name]) {
      clearTimeout(reconnectTimeoutsRef.current[name]);
      delete reconnectTimeoutsRef.current[name];
    }

    //  Set debounce flag
    recreateDebounceRef.current[name] = true;
    setTimeout(() => {
      delete recreateDebounceRef.current[name];
      
    }, 500); //  Giảm xuống 500ms để nhanh hơn

    // ✅ Giới hạn số lượng channels (max 8 để tránh OOM)
    const MAX_CHANNELS = 8;
    const currentChannelCount = Object.keys(channelsRef.current).length;
    if (currentChannelCount >= MAX_CHANNELS) {
      console.warn(`⚠️ Max channels reached (${MAX_CHANNELS}), cleaning oldest`);
      const oldestChannel = Object.keys(channelsRef.current)[0];
      cleanupChannel(oldestChannel);
      // ✅ Force garbage collection hint
      if (global.gc) {
        global.gc();
      }
    }

    console.log(`Setting up channel: ${name}`);

    // Tạo unique channel name với timestamp (fix iOS issue #1725)
    const uniqueChannelName = `${name}_${Date.now()}`;

    // Tạo channel mới
    const channel = supabase
      .channel(uniqueChannelName)
      .on(
        "postgres_changes",
        {
          event,
          schema,
          table,
          ...(filter && { filter }),
        },
        async (payload) => {
          console.log(`[${name}] Event received:`, {
            eventType: payload.eventType,
            table: table,
            filter: filter,
            newId: payload.new?.id,
            oldId: payload.old?.id
          });

          // ✅ LẤY HANDLERS TỪ CONFIG MỚI NHẤT (tránh stale closure)
          const currentConfig = channelConfigsRef.current[name];
          if (!currentConfig) {
            console.warn(`[${name}] No config found for channel`);
            return;
          }

          const {
            onChange: currentOnChange,
            onInsert: currentOnInsert,
            onUpdate: currentOnUpdate,
            onDelete: currentOnDelete,
          } = currentConfig;

          // iOS: Ưu tiên dùng onChange nếu có
          if (Platform.OS === "ios" && currentOnChange) {
            await currentOnChange(payload);
            return;
          }

          // Android hoặc iOS không có onChange: Xử lý từng event type
          switch (payload.eventType) {
            case "INSERT":
              if (currentOnInsert) await currentOnInsert(payload);
              else if (currentOnChange) await currentOnChange(payload);
              break;
            case "UPDATE":
              if (currentOnUpdate) await currentOnUpdate(payload);
              else if (currentOnChange) await currentOnChange(payload);
              break;
            case "DELETE":
              if (currentOnDelete) await currentOnDelete(payload);
              else if (currentOnChange) await currentOnChange(payload);
              break;
            default:
              if (currentOnChange) await currentOnChange(payload);
          }
        }
      )
      .subscribe((status, error) => {
        console.log(`[${name}] Subscription status: ${status}`);
        if (error) console.error(`[${name}] Subscription error:`, error);

        // XỬ LÝ LỖI: Auto reconnect khi CHANNEL_ERROR
        if (status === "CHANNEL_ERROR") {
          console.log(`[${name}] CHANNEL_ERROR detected, will reconnect in 2s...`);

          // Cleanup channel bị lỗi
          if (channelsRef.current[name]) {
            supabase.removeChannel(channelsRef.current[name]);
            delete channelsRef.current[name];
          }

          // Đặt timeout để reconnect
          reconnectTimeoutsRef.current[name] = setTimeout(() => {
            console.log(`[${name}] Attempting reconnect...`);
            // Lấy config từ ref và recreate
            const savedConfig = channelConfigsRef.current[name];
            if (savedConfig) {
              setupChannelInternal(savedConfig);
            }
          }, 2000);
        } 
        // SUBSCRIBED: Lưu channel vào ref
        else if (status === "SUBSCRIBED") {
          console.log(`[${name}] Successfully subscribed`);
          channelsRef.current[name] = channel;
        }
        // CLOSED: Channel bị đóng (không tự động reconnect để tránh loop)
        else if (status === "CLOSED") {
          console.log(`[${name}] Channel closed`);
          delete channelsRef.current[name];
        }
      });

    return channel;
  };

  /**
   * Setup một realtime channel với config (wrapper với useCallback)
   */
  const setupChannel = useCallback((config) => {
    const { name } = config;
    
    // ✅ Nếu channel đã tồn tại VÀ đang SUBSCRIBED, chỉ UPDATE CONFIG
    if (channelsRef.current[name]) {
      const currentChannel = channelsRef.current[name];
      // Check if channel is still connected
      if (currentChannel.state === 'joined') {
        console.log(`✏️ [${name}] Channel already active, updating config only`);
        channelConfigsRef.current[name] = config;
        return currentChannel;
      } else {
        console.log(`⚠️ [${name}] Channel exists but not joined (state: ${currentChannel.state}), recreating...`);
      }
    }
    
    // ✅ Nếu chưa có hoặc đã disconnect, setup mới
    return setupChannelInternal(config);
  }, []);

  /**
   * Setup nhiều channels cùng lúc
   * @param {Array<Object>} configs - Array of channel configs
   */
  const setupChannels = useCallback((configs) => {
    if (!Array.isArray(configs)) {
      console.error("setupChannels: configs must be an array");
      return;
    }
    
    console.log(`Setting up ${configs.length} channels...`);
    configs.forEach(config => setupChannelInternal(config));
  }, []);

  // ============================================================================
  // RECREATE FUNCTIONS - Tự động tạo lại channels
  // ============================================================================
  
  /**
   * TẠO LẠI TẤT CẢ CHANNELS
   * - Dùng khi app active lại (background → foreground)
   * - Dùng khi network reconnect
   * - Lấy config từ channelConfigsRef và gọi setupChannel
   * 
   * NOTE: Không dùng useCallback để tránh stale closure
   */
  const recreateAllChannels = () => {
    const configsToRecreate = Object.values(channelConfigsRef.current);
    
    if (configsToRecreate.length === 0) {
      console.log("No channels to recreate");
      return;
    }

    console.log(` Recreating ${configsToRecreate.length} channels...`);
    console.log(` Configs:`, Object.keys(channelConfigsRef.current));
    
    configsToRecreate.forEach((config, index) => {
      // Stagger recreate để tránh race condition
      setTimeout(() => {
        console.log(` Recreating channel ${index + 1}/${configsToRecreate.length}: ${config.name}`);
        setupChannelInternal(config);
      }, index * 100);
    });
  };

  // ============================================================================
  // AppState Listener - Cho cả iOS và Android
  // ============================================================================
  
  useEffect(() => {
    console.log(`[${Platform.OS}] Setting up AppState listener for realtime`);

    const subscription = AppState.addEventListener("change", (nextAppState) => {
      console.log(`App state changed to: ${nextAppState}`);

      if (nextAppState === "active") {
        // App vừa active (background → foreground)
        console.log("✅ App active");
        
        // ✅ CHỈ RECREATE NẾU CẦN (iOS hoặc channels bị disconnect)
        const hasDisconnectedChannels = Object.keys(channelsRef.current).length === 0 && 
                                        Object.keys(channelConfigsRef.current).length > 0;
        
        if (hasDisconnectedChannels) {
          console.log("🔄 Recreating disconnected channels...");
          setTimeout(() => {
            recreateAllChannels();
          }, 500);
        } else {
          console.log("✅ Channels still active, no need to recreate");
        }
      } 
      else if (nextAppState === "background") {
        // ✅ CHỈ CLEANUP TRÊN iOS - Android cần giữ để nhận realtime
        if (Platform.OS === 'ios') {
          console.log("🍎 [iOS] App backgrounded, cleaning up channels...");
          cleanupAllChannels();
        } else {
          console.log("🤖 [Android] App backgrounded, KEEPING channels for realtime...");
          // Android: GIỮ NGUYÊN channels để nhận notifications/realtime
        }
      }
    });

    return () => {
      console.log("🧹 Removing AppState listener");
      subscription?.remove();
    };
  }, [cleanupAllChannels]); // Chỉ depend vào cleanupAllChannels, recreate dùng function mới

  // ============================================================================
  // Network Reconnect Listener - Cho cả iOS và Android
  // ============================================================================
  
  useEffect(() => {
    console.log(`📡 [${Platform.OS}] Setting up network listener for realtime`);
    
    let reconnectTimeout = null;
    let isReconnecting = false;

    const unsubscribe = setupNetworkListener(() => {
      if (isReconnecting) {
        console.log("📡 Network reconnect already in progress, skip");
        return;
      }
      
      console.log("📡 Network reconnected, reestablishing channels...");
      isReconnecting = true;
      
      // Clear previous timeout
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      
      // Đợi 1s để đảm bảo network đã stable
      reconnectTimeout = setTimeout(() => {
        recreateAllChannels();
        isReconnecting = false;
      }, 1000);
    });

    return () => {
      console.log("🧹 Removing network listener");
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      isReconnecting = false;
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, []); // Empty deps - recreateAllChannels không cần dependency vì dùng ref

  // ============================================================================
  // CLEANUP ON UNMOUNT
  // ============================================================================
  
  useEffect(() => {
    return () => {
      console.log("🧹 RealtimeProvider unmounting, cleaning up all channels");
      cleanupAllChannels();
      // Clear configs khi unmount
      channelConfigsRef.current = {};
      // ✅ Clear timeouts
      Object.values(reconnectTimeoutsRef.current).forEach(timeout => {
        if (timeout) clearTimeout(timeout);
      });
      reconnectTimeoutsRef.current = {};
      recreateDebounceRef.current = {};
      // ✅ Force garbage collection hint
      if (global.gc) {
        global.gc();
      }
    };
  }, [cleanupAllChannels]);

  // ============================================================================
  // CONTEXT VALUE
  // ============================================================================
  
  const value = {
    setupChannel,
    setupChannels,
    cleanupChannel,
    cleanupAllChannels,
    recreateAllChannels,
  };

  return (
    <RealtimeContext.Provider value={value}>
      {children}
    </RealtimeContext.Provider>
  );
};

// ============================================================================
// HOOK
// ============================================================================

export const useRealtime = () => {
  const context = useContext(RealtimeContext);
  if (!context) {
    throw new Error("useRealtime must be used within RealtimeProvider");
  }
  return context;
};
