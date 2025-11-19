import React, { createContext, useCallback, useContext, useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import { supabase } from "../lib/supabase";
import { setupNetworkListener } from "../utils/networkHelper";
import { useAuth } from "./AuthContext";

const RealtimeContext = createContext();

export const RealtimeProvider = ({ children }) => {
  const { user } = useAuth();
  
  // ============================================================================
  // REFS - Lưu trữ state không trigger re-render
  // ============================================================================
  const channelsRef = useRef({}); // Lưu các channel đang active: { channelName: channel }
  const channelConfigsRef = useRef({}); // ✅ LƯU CONFIG để recreate channels: { channelName: config }
  const reconnectTimeoutsRef = useRef({}); // Lưu timeout IDs để cleanup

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
      console.log(`🧹 Cleaning up channel: ${channelName}`);
      supabase.removeChannel(channelsRef.current[channelName]);
      delete channelsRef.current[channelName];
    }
    
    // Clear timeout reconnect (nếu có)
    if (reconnectTimeoutsRef.current[channelName]) {
      clearTimeout(reconnectTimeoutsRef.current[channelName]);
      delete reconnectTimeoutsRef.current[channelName];
    }
    
    // ⚠️ KHÔNG xóa config để có thể recreate channel sau này
  }, []); // ✅ Empty deps - function stable

  /**
   * Dọn dẹp TẤT CẢ channels
   * - Dùng khi app vào background (iOS)
   * - Dùng khi unmount component
   */
  const cleanupAllChannels = useCallback(() => {
    console.log(`🧹 Cleaning up all channels (${Object.keys(channelsRef.current).length} total)`);
    Object.keys(channelsRef.current).forEach(channelName => {
      cleanupChannel(channelName);
    });
  }, [cleanupChannel]); // ✅ Depends on cleanupChannel

  // ============================================================================
  // RECREATE FUNCTIONS - Tự động tạo lại channels
  // ============================================================================
  
  /**
   * ✅ TẠO LẠI TẤT CẢ CHANNELS
   * - Dùng khi app active lại (background → foreground)
   * - Dùng khi network reconnect
   * - Lấy config từ channelConfigsRef và gọi setupChannel
   */
  const recreateAllChannels = () => {
    const configsToRecreate = Object.values(channelConfigsRef.current);
    
    if (configsToRecreate.length === 0) {
      console.log("📡 No channels to recreate");
      return;
    }

    console.log(`📡 Recreating ${configsToRecreate.length} channels...`);
    
    configsToRecreate.forEach(config => {
      // Đợi một chút trước khi recreate để tránh race condition
      setTimeout(() => {
        setupChannel(config);
      }, 100);
    });
  };

  // ============================================================================
  // SETUP CHANNEL - Function chính để tạo realtime channel
  // ============================================================================
  
  /**
   * Setup một realtime channel với config
   * @param {Object} config - Channel configuration
   * @param {string} config.name - Tên unique cho channel (dùng để quản lý)
   * @param {string} config.table - Tên bảng trong DB
   * @param {string} [config.filter] - Filter cho channel (vd: "postId=eq.123")
   * @param {string} [config.event="*"] - Event type: "INSERT", "UPDATE", "DELETE", "*"
   * @param {string} [config.schema="public"] - Schema name
   * @param {Function} [config.onInsert] - Callback khi có INSERT event
   * @param {Function} [config.onUpdate] - Callback khi có UPDATE event
   * @param {Function} [config.onDelete] - Callback khi có DELETE event
   * @param {Function} [config.onChange] - Callback cho mọi event (fallback)
   */
  const setupChannel = (config) => {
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

    // LƯU CONFIG để có thể recreate sau này
    channelConfigsRef.current[name] = config;

    // Cleanup channel cũ nếu đã tồn tại (tránh duplicate)
    cleanupChannel(name);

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
          console.log(`${name} - Event: ${payload.eventType}`);

          // iOS: Ưu tiên dùng onChange nếu có
          if (Platform.OS === "ios" && onChange) {
            await onChange(payload);
            return;
          }

          // Android hoặc iOS không có onChange: Xử lý từng event type
          switch (payload.eventType) {
            case "INSERT":
              if (onInsert) await onInsert(payload);
              else if (onChange) await onChange(payload);
              break;
            case "UPDATE":
              if (onUpdate) await onUpdate(payload);
              else if (onChange) await onChange(payload);
              break;
            case "DELETE":
              if (onDelete) await onDelete(payload);
              else if (onChange) await onChange(payload);
              break;
            default:
              if (onChange) await onChange(payload);
          }
        }
      )
      .subscribe((status, error) => {
        console.log(` ${name} - Status: ${status}`);
        if (error) console.error(`${name} - Error:`, error);

        //  XỬ LÝ LỖI: Auto reconnect khi CHANNEL_ERROR
        if (status === "CHANNEL_ERROR") {
          console.log(` ${name} - Error detected, will reconnect in 2s...`);

          // Cleanup channel bị lỗi
          if (channelsRef.current[name]) {
            supabase.removeChannel(channelsRef.current[name]);
            delete channelsRef.current[name];
          }

          // Đặt timeout để reconnect
          reconnectTimeoutsRef.current[name] = setTimeout(() => {
            console.log(` ${name} - Attempting reconnect...`);
            setupChannel(config); // Dùng config đã lưu
          }, 2000);
        } 
        //  SUBSCRIBED: Lưu channel vào ref
        else if (status === "SUBSCRIBED") {
          console.log(`${name} - Successfully subscribed`);
          channelsRef.current[name] = channel;
        }
        //  CLOSED: Channel bị đóng
        else if (status === "CLOSED") {
          console.log(`${name} - Channel closed`);
        }
      });

    return channel;
  };

  /**
   * Setup nhiều channels cùng lúc
   * @param {Array<Object>} configs - Array of channel configs
   */
  const setupChannels = (configs) => {
    if (!Array.isArray(configs)) {
      console.error("setupChannels: configs must be an array");
      return;
    }
    
    console.log(` Setting up ${configs.length} channels...`);
    configs.forEach(config => setupChannel(config));
  };

  // ============================================================================
  // iOS SPECIFIC: AppState Listener
  // ============================================================================
  
  useEffect(() => {
    if (Platform.OS !== "ios") return;

    console.log("iOS: Setting up AppState listener for realtime");

    const subscription = AppState.addEventListener("change", (nextAppState) => {
      console.log(`iOS: App state changed to: ${nextAppState}`);

      if (nextAppState === "active") {
        //  App vừa active (background → foreground)
        console.log("iOS: App active, recreating all channels...");
        
        // Đợi 500ms để đảm bảo network đã stable
        setTimeout(() => {
          recreateAllChannels();
        }, 500);
      } 
      else if (nextAppState === "background") {
        // ⚠️ App vào background
        console.log(" iOS: App backgrounded, cleaning up channels...");
        cleanupAllChannels();
      }
    });

    return () => {
      console.log(" iOS: Removing AppState listener");
      subscription?.remove();
    };
  }, []); // Empty deps - chỉ setup 1 lần

  // ============================================================================
  // iOS SPECIFIC: Network Reconnect Listener
  // ============================================================================
  
  useEffect(() => {
    if (Platform.OS !== "ios") return;

    console.log(" iOS: Setting up network listener for realtime");

    const unsubscribe = setupNetworkListener(() => {
      console.log(" iOS: Network reconnected, reestablishing channels...");
      
      // Đợi 1s để đảm bảo network đã stable
      setTimeout(() => {
        recreateAllChannels();
      }, 1000);
    });

    return () => {
      console.log(" iOS: Removing network listener");
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, []); // Empty deps - chỉ setup 1 lần

  // ============================================================================
  // CLEANUP ON UNMOUNT
  // ============================================================================
  
  useEffect(() => {
    return () => {
      console.log(" RealtimeProvider unmounting, cleaning up all channels");
      cleanupAllChannels();
      // Clear configs khi unmount
      channelConfigsRef.current = {};
    };
  }, []);

  // ============================================================================
  // CONTEXT VALUE
  // ============================================================================
  
  const value = {
    setupChannel,
    setupChannels,
    cleanupChannel,
    cleanupAllChannels,
    recreateAllChannels, // Export để có thể gọi manually nếu cần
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