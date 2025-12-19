import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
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
import ScreenWrapper from '../components/ScreenWrapper';
import { theme } from '../constants/theme';
import { hp, wp } from '../helpers/common';
import { supabase } from '../lib/supabase';

const OTP_LENGTH = 6;

const VerifyEmail = () => {
  const router = useRouter();
  const { email } = useLocalSearchParams();
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const inputRefs = useRef([]);

  const handleOtpChange = (value, index) => {
    // Chỉ cho phép số
    if (value && !/^\d$/.test(value)) return;

    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    // Tự động focus vào ô tiếp theo
    if (value && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (e, index) => {
    // Xử lý nút Backspace
    if (e.nativeEvent.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    const otpCode = otp.join('');
    
    if (otpCode.length !== OTP_LENGTH) {
      Alert.alert('Lỗi', 'Vui lòng nhập đủ 6 số mã xác thực');
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token: otpCode,
        type: 'signup',
      });

      setLoading(false);

      if (error) {
        Alert.alert('Xác thực thất bại', 'Mã xác thực không đúng hoặc đã hết hạn. Vui lòng thử lại.');
        return;
      }

      Alert.alert(
        'Xác thực thành công! 🎉',
        'Tài khoản của bạn đã được kích hoạt. Bạn có thể đăng nhập ngay bây giờ.',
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
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
      });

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
          <View style={styles.container}>
            <BackButton router={router} />

            {/* Header */}
            <View style={styles.header}>
              <View style={styles.iconContainer}>
                <Icon name="mail" size={50} color={theme.colors.primary} />
              </View>
              <Text style={styles.title}>Xác thực Email</Text>
              <Text style={styles.subtitle}>
                Chúng tôi đã gửi mã xác thực 6 số đến email:
              </Text>
              <Text style={styles.email}>{email}</Text>
            </View>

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
              onPress={handleVerify}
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

            {/* Tip */}
            <View style={styles.tipContainer}>
              <Icon name="info" size={20} color={theme.colors.textLight} />
              <Text style={styles.tipText}>
                Mã xác thực có hiệu lực trong 1 giờ. Nếu không thấy email, vui lòng kiểm tra thư mục Spam.
              </Text>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </ScreenWrapper>
  );
};

export default VerifyEmail;

const styles = StyleSheet.create({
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
  },
  email: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.primary,
    marginTop: 5,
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
