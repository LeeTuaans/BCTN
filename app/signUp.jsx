import DateTimePicker from '@react-native-community/datetimepicker';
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

// Email domain cho sinh viên
const ALLOWED_EMAIL_DOMAIN = '@student.tdmu.edu.vn';

const SignUp = () => {
  const router = useRouter();
  const emailRef = useRef('');
  const passwordRef = useRef('');
  const confirmPasswordRef = useRef('');
  const nameRef = useRef('');
  const phoneRef = useRef('');
  const addressRef = useRef('');
  
  const [loading, setLoading] = useState(false);
  const [gender, setGender] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState(null);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const validateEmail = (email) => {
    // Kiểm tra email có đuôi @student.tdmu.edu.vn không
    return email.toLowerCase().endsWith(ALLOWED_EMAIL_DOMAIN);
  };

  const validatePhone = (phone) => {
    // Số điện thoại Việt Nam: bắt đầu bằng 0, có 10 số
    const phoneRegex = /^0\d{9}$/;
    return phoneRegex.test(phone);
  };

  const formatDate = (date) => {
    if (!date) return '';
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const onDateChange = (event, selectedDate) => {
    setShowDatePicker(Platform.OS === 'ios');
    if (selectedDate) {
      setDateOfBirth(selectedDate);
    }
  };

  const onSubmit = async () => {
    const name = nameRef.current.trim();
    const email = emailRef.current.trim().toLowerCase();
    const password = passwordRef.current.trim();
    const confirmPassword = confirmPasswordRef.current.trim();
    const phone = phoneRef.current.trim();
    const address = addressRef.current.trim();

    // Validation cơ bản
    if (!name || !email || !password) {
      Alert.alert('Đăng ký', 'Vui lòng điền họ tên, email và mật khẩu');
      return;
    }

    // Validate email sinh viên
    if (!validateEmail(email)) {
      Alert.alert(
        'Email không hợp lệ', 
        `Vui lòng sử dụng email sinh viên có đuôi ${ALLOWED_EMAIL_DOMAIN}`
      );
      return;
    }

    // Validate password
    if (password.length < 6) {
      Alert.alert('Đăng ký', 'Mật khẩu phải có ít nhất 6 ký tự');
      return;
    }

    // Validate confirm password
    if (password !== confirmPassword) {
      Alert.alert('Đăng ký', 'Mật khẩu xác nhận không khớp');
      return;
    }

    if (!phone) {
      Alert.alert('Đăng ký', 'Vui lòng nhập số điện thoại');
      return;
    }

    if (!validatePhone(phone)) {
      Alert.alert('Đăng ký', 'Số điện thoại không hợp lệ (phải bắt đầu bằng 0 và có 10 số)');
      return;
    }

    if (!gender) {
      Alert.alert('Đăng ký', 'Vui lòng chọn giới tính');
      return;
    }

    if (!dateOfBirth) {
      Alert.alert('Đăng ký', 'Vui lòng chọn ngày sinh');
      return;
    }

    if (!address) {
      Alert.alert('Đăng ký', 'Vui lòng nhập địa chỉ');
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name,
            phoneNumber: phone,
            gender,
            dateOfBirth: dateOfBirth.toISOString().split('T')[0],
            address,
          },
        },
      });
      
      setLoading(false);

      if (error) {
        Alert.alert('Đăng ký thất bại', error.message);
        return;
      }

      // Chuyển đến màn hình xác thực OTP
      router.push({
        pathname: '/verifyEmail',
        params: { email }
      });

    } catch (error) {
      setLoading(false);
      Alert.alert('Lỗi', 'Đã xảy ra lỗi khi đăng ký. Vui lòng thử lại.');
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

              {/* Welcome */}
              <View>
                <Text style={styles.welcomeText}>Tạo tài khoản</Text>
                <Text style={styles.welcomeText}>mới</Text>
              </View>

              {/* Form */}
              <View style={styles.form}>
                <Text style={{ fontSize: hp(1.5), color: theme.colors.text }}>
                  Vui lòng điền đầy đủ thông tin để tạo tài khoản
                </Text>

                {/* Họ tên */}
                <Input
                  icon={<Icon name="user" size={26} strokeWidth={1.6} />}
                  placeholder="Nhập họ và tên"
                  onChangeText={(value) => (nameRef.current = value)}
                />

                {/* Email */}
                <Input
                  icon={<Icon name="mail" size={26} strokeWidth={1.6} />}
                  placeholder={`Email sinh viên (${ALLOWED_EMAIL_DOMAIN})`}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  onChangeText={(value) => (emailRef.current = value)}
                />

                {/* Mật khẩu */}
                <Input
                  icon={<Icon name="lock" size={26} strokeWidth={1.6} />}
                  placeholder="Nhập mật khẩu (ít nhất 6 ký tự)"
                  secureTextEntry
                  onChangeText={(value) => (passwordRef.current = value)}
                />

                {/* Xác nhận mật khẩu */}
                <Input
                  icon={<Icon name="lock" size={26} strokeWidth={1.6} />}
                  placeholder="Xác nhận mật khẩu"
                  secureTextEntry
                  onChangeText={(value) => (confirmPasswordRef.current = value)}
                />

                {/* Số điện thoại */}
                <Input
                  icon={<Icon name="phone" size={26} strokeWidth={1.6} />}
                  placeholder="Nhập số điện thoại (VD: 0912345678)"
                  keyboardType="phone-pad"
                  maxLength={10}
                  onChangeText={(value) => (phoneRef.current = value)}
                />

                {/* Giới tính */}
                <View style={styles.genderContainer}>
                  <View style={styles.genderLabel}>
                    <Icon name="user" size={26} strokeWidth={1.6} color={theme.colors.textLight} />
                    <Text style={styles.genderLabelText}>Giới tính:</Text>
                  </View>
                  <View style={styles.genderOptions}>
                    <TouchableOpacity
                      style={[
                        styles.genderOption,
                        gender === 'Nam' && styles.genderOptionSelected,
                      ]}
                      onPress={() => setGender('Nam')}
                    >
                      <Text
                        style={[
                          styles.genderOptionText,
                          gender === 'Nam' && styles.genderOptionTextSelected,
                        ]}
                      >
                        Nam
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.genderOption,
                        gender === 'Nữ' && styles.genderOptionSelected,
                      ]}
                      onPress={() => setGender('Nữ')}
                    >
                      <Text
                        style={[
                          styles.genderOptionText,
                          gender === 'Nữ' && styles.genderOptionTextSelected,
                        ]}
                      >
                        Nữ
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Ngày sinh */}
                <TouchableOpacity
                  style={styles.datePickerButton}
                  onPress={() => setShowDatePicker(true)}
                >
                  <Icon name="calendar" size={26} strokeWidth={1.6} color={theme.colors.textLight} />
                  <Text
                    style={[
                      styles.datePickerText,
                      !dateOfBirth && styles.datePickerPlaceholder,
                    ]}
                  >
                    {dateOfBirth ? formatDate(dateOfBirth) : 'Chọn ngày sinh'}
                  </Text>
                </TouchableOpacity>

                {showDatePicker && (
                  <DateTimePicker
                    value={dateOfBirth || new Date(2000, 0, 1)}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    onChange={onDateChange}
                    maximumDate={new Date()}
                    minimumDate={new Date(1950, 0, 1)}
                  />
                )}

                {/* Địa chỉ */}
                <Input
                  icon={<Icon name="location" size={26} strokeWidth={1.6} />}
                  placeholder="Nhập địa chỉ"
                  onChangeText={(value) => (addressRef.current = value)}
                />

                {/* Button đăng ký */}
                <Button title="Đăng ký" loading={loading} onPress={onSubmit} />
              </View>

              {/* Footer */}
              <View style={styles.footer}>
                <Text style={styles.footerText}>Đã có tài khoản?</Text>
                <Pressable onPress={() => router.push('login')}>
                  <Text
                    style={[
                      styles.footerText,
                      { color: theme.colors.primaryDark, fontWeight: theme.fonts.semibold },
                    ]}
                  >
                    Đăng nhập
                  </Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </ScreenWrapper>
  );
};

export default SignUp;

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingBottom: hp(5),
  },
  container: {
    flex: 1,
    gap: 30,
    paddingHorizontal: wp(5),
    paddingTop: hp(2),
  },
  welcomeText: {
    fontSize: hp(4),
    fontWeight: theme.fonts.bold,
    color: theme.colors.text,
  },
  form: {
    gap: 18,
  },
  genderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: hp(7.2),
    borderWidth: 0.4,
    borderColor: theme.colors.text,
    borderRadius: theme.radius.xxl,
    paddingHorizontal: 18,
    gap: 12,
  },
  genderLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  genderLabelText: {
    fontSize: hp(1.8),
    color: theme.colors.textLight,
  },
  genderOptions: {
    flexDirection: 'row',
    flex: 1,
    justifyContent: 'flex-end',
    gap: 10,
  },
  genderOption: {
    paddingVertical: 8,
    paddingHorizontal: 20,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.textLight,
  },
  genderOptionSelected: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  genderOptionText: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
  },
  genderOptionTextSelected: {
    color: 'white',
    fontWeight: theme.fonts.semibold,
  },
  datePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    height: hp(7.2),
    borderWidth: 0.4,
    borderColor: theme.colors.text,
    borderRadius: theme.radius.xxl,
    paddingHorizontal: 18,
    gap: 12,
  },
  datePickerText: {
    fontSize: hp(1.8),
    color: theme.colors.text,
  },
  datePickerPlaceholder: {
    color: theme.colors.textLight,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
    marginTop: hp(2),
  },
  footerText: {
    fontSize: hp(1.6),
    color: theme.colors.text,
    textAlign: 'center',
  },
});
