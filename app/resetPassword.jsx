import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import {
    Alert,
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import Icon from '../assets/icons';
import BackButton from '../components/BackButton';
import Button from '../components/Button';
import Input from '../components/Input';
import ScreenWrapper from '../components/ScreenWrapper';
import { theme } from '../constants/theme';
import { hp, wp } from '../helpers/common';
import { supabase } from '../lib/supabase';

const OTP_LENGTH = 6;

const ResetPassword = () => {
  const router = useRouter();
  const { email } = useLocalSearchParams();
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [step, setStep] = useState(1); // 1: Nhập OTP, 2: Nhập mật khẩu mới
  const inputRefs = useRef([]);
  const newPasswordRef = useRef('');
  const confirmPasswordRef = useRef('');

  const handleOtpChange = (value, index) => {
    if (value && !/^\d$/.test(value)) return;

    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    if (value && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (e, index) => {
    if (e.nativeEvent.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOtp = async () => {
    const otpCode = otp.join('');
    
    if (otpCode.length !== OTP_LENGTH) {
      Alert.alert('Lỗi', 'Vui lòng nhập đủ 6 số mã xác thực');
      return;
    }

    setLoading(true);

    try {
      // Verify OTP cho recovery
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token: otpCode,
        type: 'recovery',
      });

      setLoading(false);

      if (error) {
        Alert.alert('Xác thực thất bại', 'Mã xác thực không đúng hoặc đã hết hạn.');
        return;
      }

      // Chuyển sang bước nhập mật khẩu mới
      setStep(2);

    } catch (error) {
      setLoading(false);
      Alert.alert('Lỗi', 'Đã xảy ra lỗi. Vui lòng thử lại.');
    }
  };

  const handleResetPassword = async () => {
    const newPassword = newPasswordRef.current.trim();
    const confirmPassword = confirmPasswordRef.current.trim();

    if (!newPassword) {
      Alert.alert('Lỗi', 'Vui lòng nhập mật khẩu mới');
      return;
    }

    if (newPassword.length < 6) {
      Alert.alert('Lỗi', 'Mật khẩu phải có ít nhất 6 ký tự');
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert('Lỗi', 'Mật khẩu xác nhận không khớp');
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      setLoading(false);

      if (error) {
        Alert.alert('Lỗi', error.message);
        return;
      }

      // Đăng xuất sau khi đổi mật khẩu
      await supabase.auth.signOut();

      Alert.alert(
        'Đổi mật khẩu thành công! 🎉',
        'Mật khẩu của bạn đã được cập nhật. Vui lòng đăng nhập lại.',
        [
          {
            text: 'Đăng nhập',
            onPress: () => router.replace('/login'),
          },
        ]
      );

    } catch (error) {
      setLoading(false);
      Alert.alert('Lỗi', 'Đã xảy ra lỗi. Vui lòng thử lại.');
    }
  };

  const handleResendOtp = async () => {
    setResending(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email);

      setResending(false);

      if (error) {
        Alert.alert('Lỗi', error.message);
        return;
      }

      Alert.alert('Đã gửi lại mã', 'Vui lòng kiểm tra email của bạn để lấy mã xác thực mới.');
      setOtp(['', '', '', '', '', '']);
    } catch (error) {
      setResending(false);
      Alert.alert('Lỗi', 'Không thể gửi lại mã. Vui lòng thử lại sau.');
    }
  };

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
              <BackButton router={router} />

              {/* Header */}
              <View style={styles.header}>
                <View style={styles.iconContainer}>
                  <Icon 
                    name={step === 1 ? 'mail' : 'lock'} 
                    size={50} 
                    color={theme.colors.primary} 
                  />
                </View>
                <Text style={styles.title}>
                  {step === 1 ? 'Nhập mã xác thực' : 'Tạo mật khẩu mới'}
                </Text>
                <Text style={styles.subtitle}>
                  {step === 1 
                    ? `Chúng tôi đã gửi mã xác thực đến email: ${email}`
                    : 'Nhập mật khẩu mới cho tài khoản của bạn'
                  }
                </Text>
              </View>

              {step === 1 ? (
                <>
                  {/* OTP Input */}
                  <View style={styles.otpContainer}>
                    {otp.map((digit, index) => (
                      <TextInput
                        key={index}
                        ref={(ref) => (inputRefs.current[index] = ref)}
                        style={[
                          styles.otpInput,
                          digit && styles.otpInputFilled,
                        ]}
                        value={digit}
                        onChangeText={(value) => handleOtpChange(value, index)}
                        onKeyPress={(e) => handleKeyPress(e, index)}
                        keyboardType="number-pad"
                        maxLength={1}
                        selectTextOnFocus
                      />
                    ))}
                  </View>

                  {/* Verify Button */}
                  <Button
                    title="Xác thực"
                    loading={loading}
                    onPress={handleVerifyOtp}
                  />

                  {/* Resend */}
                  <View style={styles.resendContainer}>
                    <Text style={styles.resendText}>Không nhận được mã? </Text>
                    <TouchableOpacity onPress={handleResendOtp} disabled={resending}>
                      <Text style={[styles.resendLink, resending && styles.resendLinkDisabled]}>
                        {resending ? 'Đang gửi...' : 'Gửi lại mã'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <>
                  {/* New Password Form */}
                  <View style={styles.form}>
                    <Input
                      icon={<Icon name="lock" size={26} strokeWidth={1.6} />}
                      placeholder="Nhập mật khẩu mới (ít nhất 6 ký tự)"
                      secureTextEntry
                      onChangeText={(value) => (newPasswordRef.current = value)}
                    />

                    <Input
                      icon={<Icon name="lock" size={26} strokeWidth={1.6} />}
                      placeholder="Xác nhận mật khẩu mới"
                      secureTextEntry
                      onChangeText={(value) => (confirmPasswordRef.current = value)}
                    />

                    <Button
                      title="Đặt lại mật khẩu"
                      loading={loading}
                      onPress={handleResetPassword}
                    />
                  </View>
                </>
              )}

              {/* Tip */}
              <View style={styles.tipContainer}>
                <Icon name="info" size={20} color={theme.colors.textLight} />
                <Text style={styles.tipText}>
                  {step === 1 
                    ? 'Mã xác thực có hiệu lực trong 1 giờ. Nếu không thấy email, vui lòng kiểm tra thư mục Spam.'
                    : 'Mật khẩu nên có ít nhất 6 ký tự, bao gồm chữ và số để bảo mật tốt hơn.'
                  }
                </Text>
              </View>
            </View>
          </ScrollView>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </ScreenWrapper>
  );
};

export default ResetPassword;

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingBottom: hp(5),
  },
  container: {
    flex: 1,
    paddingHorizontal: wp(5),
    gap: 25,
  },
  header: {
    alignItems: 'center',
    marginTop: hp(3),
  },
  iconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: theme.colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: hp(3),
    fontWeight: theme.fonts.bold,
    color: theme.colors.text,
    marginBottom: 10,
  },
  subtitle: {
    fontSize: hp(1.8),
    color: theme.colors.textLight,
    textAlign: 'center',
    lineHeight: 24,
    paddingHorizontal: wp(2),
  },
  otpContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginVertical: 20,
  },
  otpInput: {
    width: 50,
    height: 60,
    borderWidth: 1.5,
    borderColor: theme.colors.textLight,
    borderRadius: theme.radius.lg,
    fontSize: hp(3),
    fontWeight: theme.fonts.bold,
    textAlign: 'center',
    color: theme.colors.text,
  },
  otpInputFilled: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primaryLight,
  },
  form: {
    gap: 20,
    marginTop: 10,
  },
  resendContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  resendText: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
  },
  resendLink: {
    fontSize: hp(1.6),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.primary,
  },
  resendLinkDisabled: {
    color: theme.colors.textLight,
  },
  tipContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#f8f9fa',
    padding: 15,
    borderRadius: theme.radius.lg,
    marginTop: 20,
  },
  tipText: {
    flex: 1,
    fontSize: hp(1.5),
    color: theme.colors.textLight,
    lineHeight: 20,
  },
});
