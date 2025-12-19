import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from '../assets/icons';
import BackButton from '../components/BackButton';
import Button from '../components/Button';
import Input from '../components/Input';
import ScreenWrapper from '../components/ScreenWrapper';
import { theme } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { hp, wp } from '../helpers/common';
import { supabase } from '../lib/supabase';
import { checkUserBanStatus, getUserData } from '../services/userService';

const Login = () => {
  const router = useRouter();
  const emailRef = useRef("");
  const passwordRef = useRef("");
  const [loading, setLoading] = useState(false);
  const { setAuth, showBanDialog } = useAuth();

  const onsubmit = async () => {
    if(!emailRef.current || !passwordRef.current) {
      Alert.alert('Đăng nhập','Vui lòng điền đầy đủ thông tin');
      return;
    }
    
    const email = emailRef.current.trim();
    const password = passwordRef.current.trim();
    setLoading(true);
    
    try {
      // 1. Đăng nhập
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if(authError) {
        // Kiểm tra nếu email chưa xác thực
        if (authError.message.includes('Email not confirmed')) {
          Alert.alert(
            'Email chưa xác thực',
            'Vui lòng xác thực email trước khi đăng nhập.',
            [
              { text: 'Đóng', style: 'cancel' },
              { 
                text: 'Xác thực ngay', 
                onPress: () => router.push({ pathname: '/verifyEmail', params: { email } })
              },
            ]
          );
          setLoading(false);
          return;
        }
        Alert.alert('Đăng nhập thất bại', authError.message);
        setLoading(false);
        return;
      }

      // 2. Kiểm tra ban status
      const banCheck = await checkUserBanStatus(authData.user.id);

      if (!banCheck.success && banCheck.isBanned) {
        showBanDialog({
          reason: banCheck.reason || banCheck.msg,
          expiresAt: banCheck.expiresAt || null,
          warningCount: typeof banCheck.warningCount === 'number' ? banCheck.warningCount : null,
          type: 'db_state',
        });

        await supabase.auth.signOut();
        setLoading(false);
        return;
      }

      // 3. Lấy full user data từ database
      const userDataResult = await getUserData(authData.user.id);

      if (!userDataResult.success) {
        Alert.alert('Lỗi', 'Không thể lấy thông tin người dùng');
        await supabase.auth.signOut();
        setLoading(false);
        return;
      }

      // 4. Set user vào AuthContext
      setAuth(userDataResult.data);

      console.log('Login success:', userDataResult.data);
      setLoading(false);
      
      // 5. Navigate to home
      router.replace('/(main)/home');

    } catch (error) {
      console.error(' Login error:', error);
      console.error(' Error details:', {
        message: error.message,
        stack: error.stack,
        name: error.name,
      });
      Alert.alert('Đăng nhập thất bại', error.message || 'Network request failed');
      setLoading(false);
    }
  }

  return (
    <ScreenWrapper bg={"white"}>
      <StatusBar style="dark" />
      <View style={styles.container}>
        <BackButton router={router}/>

        {/* welcome */}
        <View>
          <Text style={styles.welcomeText}>Xin chào,</Text>
          <Text style={styles.welcomeText}>Chào mừng trở lại</Text>
        </View>

        {/* form */}
        <View style={styles.form}>
          <Text style={{fontSize:hp(1.5), color: theme.colors.text}}>
            Vui lòng đăng nhập để tiếp tục
          </Text>
          <Input
            icon={<Icon name="mail" size={26} strokeWidth={1.6}/>}
            placeholder="Nhập email của bạn"
            onChangeText={value => emailRef.current = value}
          />
          <Input
            icon={<Icon name="lock" size={26} strokeWidth={1.6}/>}
            placeholder="Nhập mật khẩu"
            secureTextEntry
            onChangeText={value => passwordRef.current = value}
          />
          <Pressable onPress={() => router.push('forgotPassword')}>
            <Text style={styles.forgotPassword}>
              Quên mật khẩu?
            </Text>
          </Pressable>
          {/* button */}
          <Button title={'Đăng nhập'} loading={loading} onPress={onsubmit}/>
        </View>

        {/* footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Chưa có tài khoản?
          </Text>
          <Pressable onPress={() => router.push('signUp')} >
            <Text style={[styles.footerText,{color:theme.colors.primaryDark, fontWeight: theme.fonts.semibold}]}>
              Đăng ký
            </Text>
          </Pressable>
        </View>
      </View>
    </ScreenWrapper>
  ) 
}

export default Login

const styles = StyleSheet.create({
  container: {
    flex:1,
    gap: 45,
    paddingHorizontal: wp(5), 
  },
  welcomeText: {
    fontSize: hp(4),
    fontWeight: theme.fonts.bold,
    color: theme.colors.text,
  },
  form: {
    gap: 25,
  },
  forgotPassword: {
    textAlign: 'right',
    fontWeight: theme.fonts.semibold,
    color: theme.colors.text,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap : 5,
  },
  footerText: {
    fontSize: hp(1.6),
    color: theme.colors.text,
    textAlign: 'center',
  },  
})