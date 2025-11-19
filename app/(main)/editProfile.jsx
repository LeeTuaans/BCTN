import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { useRouter } from 'expo-router'
import React, { useEffect, useState } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Icon from '../../assets/icons'
import Button from '../../components/Button'
import Header from '../../components/Header'
import Input from '../../components/Input'
import ScreenWrapper from '../../components/ScreenWrapper'
import { theme } from '../../constants/theme'
import { useAuth } from '../../contexts/AuthContext'
import { hp, wp } from '../../helpers/common'
import { getUserImageSrc, uploadFile } from '../../services/imageService'
import { updateUser } from '../../services/userService'

const EditProfile = () => {

  const { user: currentUser, setUserData } = useAuth();
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const [user, setUser] = useState({
    name: '',
    phoneNumber: '',
    image: null,
    bio: '',
    address: '',
  })

  useEffect(() => {
    if(currentUser){
      setUser({
        name: currentUser.name || '',
        phoneNumber: currentUser.phoneNumber || '',
        image: currentUser.image || null,
        address: currentUser.address || '',
        bio: currentUser.bio || '',
      });
    }
  },[currentUser]);
  
  const onPickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.7,
    });

    if (!result.canceled) {
      setUser({...user, image: result.assets[0]});
    }
  }

  const onSubmit = async () => {
    // update profile
    let userData = {...user}; // giải thích ... là gì 
    // ...user có nghĩa là ta đang sao chép tất cả thuộc tính của user vào userData
    // nếu không có ... thì userData sẽ là một tham chiếu đến user, khi ta thay đổi userData thì user cũng bị thay đổi theo

    let {name, phoneNumber, address, bio, image} = userData; // destructuring (Lấy nhanh các thuộc tính từ userData thành biến riêng)
    if(!name || !phoneNumber || !address || !bio || !image){
      Alert.alert('Profile', 'Please fill all the fields');
      return;
    }
    setLoading(true);

    if(typeof image == 'object'){
      // upload image
      let imageRes = await uploadFile('profiles', image?.uri, true);
      if(imageRes.success) userData.image = imageRes.data;
      else userData.image = null;
      
    }

    // update user
    const res = await updateUser(currentUser?.id, userData);
    setLoading(false);

    if(res.success){
      setUserData({...currentUser,...userData});
      router.back();
    }
  }

  let imageSource = user.image && typeof user.image == 'object'? user.image.uri : getUserImageSrc(user.image);
  return (
    <ScreenWrapper bg="white">
      <View style={styles.container}>
        <ScrollView style={{flex:1}}>
          <Header title="Edit Profile" />

          {/* form */}
          <View style={styles.form}>
            <View style={styles.avatarContainer}>
              <Image source={imageSource} style={styles.avatar}/>
              <Pressable style={styles.cameraIcon} onPress={onPickImage}>
                <Icon name="camera" size={20} strokeWidth={2.5}/>
              </Pressable>
            </View>
            <Text style={{fontSize: hp(1.5), color: theme.colors.text}}>
              Plese fill your profile details
            </Text>
            <Input
              icon={<Icon name="user"/>}
              placeholder="Enter your name"
              value={user.name}
              onChangeText={value => setUser({...user, name: value})}
            />
            <Input
              icon={<Icon name="call"/>}
              placeholder="Enter your phone"
              value={user.phoneNumber}
              onChangeText={value => setUser({...user, phoneNumber: value})}
            />
            <Input
              icon={<Icon name="location"/>}
              placeholder="Enter your address"
              value={user.address}
              onChangeText={value => setUser({...user, address: value})}
            />
            <Input
              placeholder="Enter your bio"
              value={user.bio}
              multiline={true}
              containerStyle={styles.bio}
              onChangeText={value => setUser({...user, bio: value})}
            />

            <Button title="Update" loading={loading} onPress={onSubmit}/>
          </View>
        </ScrollView>
      </View>
    </ScreenWrapper>
  )
}

export default EditProfile

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: wp(4),
  },
  avatarContainer: {
    height: hp(14),
    width: hp(14),
    alignSelf: 'center',
  },
  avatar:{
    width: '100%',
    height: '100%',
    borderRadius: theme.radius.xxl*1.8,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: theme.colors.darkLight,
  },
  cameraIcon: {
    position: 'absolute',
    bottom: 0,
    right: -10,
    padding: 8,
    borderRadius: 50,
    backgroundColor: 'white',
    shadowColor: theme.colors.textLight,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 5,
    elevation: 7,
  },
  form: {
    gap: 18,
    marginTop: 20,
  },
  input: {
    flexDirection: 'row',
    borderWidth: 0.4,
    borderColor: theme.colors.text,
    borderRadius: theme.radius.xxl,
    borderCurve: 'continuous',
    padding: 17,
    paddingHorizontal: 20,
    gap: 15,
  },
  bio: {
    flexDirection: 'row',
    height: hp(15),
    alignItems: 'flex-start',
    paddingVertical: 15,
  }

})