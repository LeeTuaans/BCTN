import { useRouter } from 'expo-router'
import React from 'react'
import { Image, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native'
import Button from '../components/Button'
import ScreenWrapper from '../components/ScreenWrapper'
import { theme } from '../constants/theme'
import { hp, wp } from '../helpers/common'

const Welcome = () => {
  const router = useRouter();
  return (
    <ScreenWrapper bg="white">
      <StatusBar style="dark"/>
      <View style={styles.container}>
        {/* welcome image */}
        <Image style={styles.welcomeImage} resizeMode='contain' source={require('../assets/images/welcome.jpg')} />

        {/* title */}
        <View>
          <Text style={styles.title}>EduLink</Text>
          <Text style={styles.punchline}>Cùng học, cùng chơi, cùng phát triển.</Text>
        </View>

        {/* footer */}
        <View style={styles.footer}>
          <Button 
            title="Đăng nhập"
            buttonStyle = {{ marginHorizontal: wp(3) }}
            onPress={() => router.push('login')}
          />
          <View style={styles.bottomTextContainer}>
            <Text style={styles.signupText}>Chưa có tài khoản</Text>
            <Pressable onPress={() => router.push('signUp')}>
              <Text style={[styles.signupText,{color: theme.colors.primaryDark, fontWeight: theme.fonts.semibold}]}>
                Đăng ký
              </Text>
            </Pressable>
          </View>

        </View>
      </View>
    </ScreenWrapper>
  )
}

export default Welcome

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: 'white',
    paddingHorizontal: wp(4)
  },
  welcomeImage: {
    height: hp(30),
    width: wp(100),
    alignSelf: 'center',
  },
  title: {
    color: theme.colors.text,
    fontSize: hp(4),
    textAlign: 'center',
    fontWeight: theme.fonts.extraBold,
  },
  punchline:{
    textAlign: 'center',
    paddingHorizontal: wp(10),
    fontSize: hp(2),
    color: theme.colors.text
  },
  footer:{
    gap: 30,
    width: '100%',
  } ,
  bottomTextContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
  }, 
  signupText:{
    textAlign: 'center',
    color: theme.colors.text,
    fontSize: hp(1.6)
  }

})