import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import {
    Alert,
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import Icon from '../../assets/icons';
import Button from '../../components/Button';
import Header from '../../components/Header';
import Input from '../../components/Input';
import ScreenWrapper from '../../components/ScreenWrapper';
import { theme } from '../../constants/theme';
import { hp, wp } from '../../helpers/common';
import { changePassword } from '../../services/userService';

/**
 * Change Password Screen
 * 
 * Allows logged-in users to change their password
 * Requires current password for verification (no OTP needed)
 */
const ChangePassword = () => {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  
  const currentPasswordRef = useRef('');
  const newPasswordRef = useRef('');
  const confirmPasswordRef = useRef('');

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleChangePassword = async () => {
    const currentPassword = currentPasswordRef.current.trim();
    const newPassword = newPasswordRef.current.trim();
    const confirmPassword = confirmPasswordRef.current.trim();

    // Validation
    if (!currentPassword) {
      Alert.alert('Lỗi', 'Vui lòng nhập mật khẩu hiện tại');
      return;
    }

    if (!newPassword) {
      Alert.alert('Lỗi', 'Vui lòng nhập mật khẩu mới');
      return;
    }

    if (newPassword.length < 6) {
      Alert.alert('Lỗi', 'Mật khẩu mới phải có ít nhất 6 ký tự');
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert('Lỗi', 'Mật khẩu xác nhận không khớp');
      return;
    }

    if (currentPassword === newPassword) {
      Alert.alert('Lỗi', 'Mật khẩu mới phải khác mật khẩu hiện tại');
      return;
    }

    setLoading(true);

    const result = await changePassword(currentPassword, newPassword);

    setLoading(false);

    if (result.success) {
      Alert.alert(
        'Thành công 🎉',
        'Mật khẩu của bạn đã được cập nhật.',
        [
          {
            text: 'OK',
            onPress: () => router.back(),
          },
        ]
      );
    } else {
      Alert.alert('Lỗi', result.msg);
    }
  };

  const PasswordToggle = ({ show, onToggle }) => (
    <Pressable onPress={onToggle} style={styles.eyeIcon}>
      <Icon 
        name={show ? 'eyeOff' : 'eye'} 
        size={22} 
        color={theme.colors.textLight}
        strokeWidth={1.6}
      />
    </Pressable>
  );

  return (
    <ScreenWrapper bg="white">
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.container}>
              <Header title="Đổi mật khẩu" />

              {/* Header Icon */}
              <View style={styles.header}>
                <View style={styles.iconContainer}>
                  <Icon name="lock" size={50} color={theme.colors.primary} />
                </View>
                <Text style={styles.subtitle}>
                  Để bảo mật tài khoản, vui lòng nhập mật khẩu hiện tại trước khi đổi mật khẩu mới.
                </Text>
              </View>

              {/* Form */}
              <View style={styles.form}>
                {/* Current Password */}
                <View style={styles.inputWrapper}>
                  <Input
                    icon={<Icon name="lock" size={26} strokeWidth={1.6} />}
                    placeholder="Mật khẩu hiện tại"
                    secureTextEntry={!showCurrentPassword}
                    onChangeText={(value) => (currentPasswordRef.current = value)}
                  />
                  <PasswordToggle 
                    show={showCurrentPassword} 
                    onToggle={() => setShowCurrentPassword(!showCurrentPassword)} 
                  />
                </View>

                {/* Divider */}
                <View style={styles.divider} />

                {/* New Password */}
                <View style={styles.inputWrapper}>
                  <Input
                    icon={<Icon name="lock" size={26} strokeWidth={1.6} />}
                    placeholder="Mật khẩu mới (ít nhất 6 ký tự)"
                    secureTextEntry={!showNewPassword}
                    onChangeText={(value) => (newPasswordRef.current = value)}
                  />
                  <PasswordToggle 
                    show={showNewPassword} 
                    onToggle={() => setShowNewPassword(!showNewPassword)} 
                  />
                </View>

                {/* Confirm Password */}
                <View style={styles.inputWrapper}>
                  <Input
                    icon={<Icon name="lock" size={26} strokeWidth={1.6} />}
                    placeholder="Xác nhận mật khẩu mới"
                    secureTextEntry={!showConfirmPassword}
                    onChangeText={(value) => (confirmPasswordRef.current = value)}
                  />
                  <PasswordToggle 
                    show={showConfirmPassword} 
                    onToggle={() => setShowConfirmPassword(!showConfirmPassword)} 
                  />
                </View>

                {/* Submit Button */}
                <Button
                  title="Đổi mật khẩu"
                  loading={loading}
                  onPress={handleChangePassword}
                />
              </View>

              {/* Tips */}
              <View style={styles.tipContainer}>
                <Icon name="info" size={20} color={theme.colors.textLight} />
                <Text style={styles.tipText}>
                  Mật khẩu nên có ít nhất 6 ký tự, bao gồm chữ và số để bảo mật tốt hơn. Sau khi đổi mật khẩu, bạn vẫn được giữ đăng nhập trên thiết bị này.
                </Text>
              </View>

              {/* Forgot Password Link */}
              <View style={styles.forgotContainer}>
                <Text style={styles.forgotText}>Quên mật khẩu hiện tại? </Text>
                <Pressable onPress={() => router.push('/forgotPassword')}>
                  <Text style={styles.forgotLink}>Đặt lại qua email</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </ScreenWrapper>
  );
};

export default ChangePassword;

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingBottom: hp(5),
  },
  container: {
    flex: 1,
    paddingHorizontal: wp(4),
    gap: 20,
  },
  header: {
    alignItems: 'center',
    marginTop: hp(2),
  },
  iconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: theme.colors.primaryLight || '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  subtitle: {
    fontSize: hp(1.7),
    color: theme.colors.textLight,
    textAlign: 'center',
    lineHeight: 24,
    paddingHorizontal: wp(4),
  },
  form: {
    gap: 16,
    marginTop: hp(2),
  },
  inputWrapper: {
    position: 'relative',
  },
  eyeIcon: {
    position: 'absolute',
    right: 16,
    top: '50%',
    transform: [{ translateY: -11 }],
    padding: 4,
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.gray,
    marginVertical: hp(1),
  },
  tipContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#f8f9fa',
    padding: 15,
    borderRadius: theme.radius.lg,
    marginTop: hp(2),
  },
  tipText: {
    flex: 1,
    fontSize: hp(1.5),
    color: theme.colors.textLight,
    lineHeight: 20,
  },
  forgotContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: hp(1),
  },
  forgotText: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
  },
  forgotLink: {
    fontSize: hp(1.6),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.primary,
  },
});
