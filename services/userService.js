import { supabase } from "../lib/supabase";

/**
 * Change password (requires current password)
 * @param {string} currentPassword - Current password
 * @param {string} newPassword - New password
 * @returns {Object} - Success status and message
 */
export const changePassword = async (currentPassword, newPassword) => {
  try {
    // Get current user email
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user || !user.email) {
      return { success: false, msg: 'Không tìm thấy thông tin người dùng' };
    }

    // Verify current password by attempting to sign in
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });

    if (signInError) {
      return { success: false, msg: 'Mật khẩu hiện tại không đúng' };
    }

    // Update to new password
    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (updateError) {
      return { success: false, msg: updateError.message };
    }

    return { success: true, msg: 'Đổi mật khẩu thành công' };

  } catch (error) {
    console.log('changePassword error:', error);
    return { success: false, msg: error.message };
  }
};

export const getUserData = async (userId) => {
  try{
    const {data, error} = await supabase
    .from('users')
    .select()
    .eq('id', userId)
    .single();

    if (error) {
      return {success: false, msg: error.message};
    }
    return {success: true, data};
  }
  catch (error) {
    console.log('got error: ',error);
    return {success: false, msg: error.message};
  }
}

export const updateUser = async (userId, data) => {
  try{
    const {error} = await supabase
    .from('users')
    .update(data)
    .eq('id', userId);
    

    if (error) {
      return {success: false, msg: error.message};
    }
    return {success: true, data};
  }
  catch (error) {
    console.log('got error: ',error);
    return {success: false, msg: error.message};
  }
}

// check ban status
export const checkUserBanStatus = async (userId) => {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('is_banned, ban_reason, ban_expires_at, warning_count')
      .eq('id', userId)
      .single();

    if (error) {
      return { success: false, msg: error.message };
    }

    // Kiểm tra nếu bị ban
    if (data.is_banned) {
      // Kiểm tra ban có thời hạn
      if (data.ban_expires_at) {
        const expiryDate = new Date(data.ban_expires_at);
        const now = new Date();
        
        if (now > expiryDate) {
          // Ban đã hết hạn, tự động unban
          await supabase
            .from('users')
            .update({
              is_banned: false,
              banned_at: null,
              banned_by: null,
              ban_reason: null,
              ban_expires_at: null,
              warning_count: 0,
              last_warning_at: null
            })
            .eq('id', userId);

          return { success: true, isBanned: false };
        } else {
          // Vẫn còn bị ban
          const hoursLeft = Math.ceil((expiryDate - now) / (1000 * 60 * 60));
          return {
            success: false,
            isBanned: true,
            msg: `${data.ban_reason || 'Tài khoản bị khóa'}\n\nThời gian còn lại: ${hoursLeft} giờ`,
            reason: data.ban_reason || null,
            expiresAt: data.ban_expires_at,
            warningCount: typeof data.warning_count === 'number' ? data.warning_count : null,
          };
        }
      } else {
        // Ban vĩnh viễn
        return {
          success: false,
          isBanned: true,
          msg: data.ban_reason || 'Tài khoản đã bị khóa vĩnh viễn bởi quản trị viên',
          reason: data.ban_reason || null,
          expiresAt: null,
          warningCount: typeof data.warning_count === 'number' ? data.warning_count : null,
        };
      }
    }

    // Không bị ban
    return { success: true, isBanned: false };

  } catch (error) {
    console.log('checkUserBanStatus error:', error);
    return { success: false, msg: error.message };
  }
};