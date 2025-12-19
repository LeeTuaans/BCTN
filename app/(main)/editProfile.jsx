import DateTimePicker from '@react-native-community/datetimepicker'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActionSheetIOS, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import Icon from '../../assets/icons'
import Button from '../../components/Button'
import Header from '../../components/Header'
import Input from '../../components/Input'
import ScreenWrapper from '../../components/ScreenWrapper'
import { theme } from '../../constants/theme'
import { useAuth } from '../../contexts/AuthContext'
import { hp, wp } from '../../helpers/common'
import { getUserImageSrc, uploadFile } from '../../services/imageService'
import { createOrUpdatePost } from '../../services/postService'
import { updateUser } from '../../services/userService'

const EditProfile = () => {

  const { user: currentUser, setUserData } = useAuth();
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const [user, setUser] = useState({
    name: '',
    phoneNumber: '',
    image: null,
    coverImage: null,
    bio: '',
    address: '',
    gender: '',
    dateOfBirth: null,
  })

  const [showDatePicker, setShowDatePicker] = useState(false);

  useEffect(() => {
    if(currentUser){
      setUser({
        name: currentUser.name || '',
        phoneNumber: currentUser.phoneNumber || '',
        image: currentUser.image || null,
        coverImage: currentUser.coverImage || null,
        address: currentUser.address || '',
        bio: currentUser.bio || '',
        gender: currentUser.gender || '',
        dateOfBirth: currentUser.dateOfBirth ? new Date(currentUser.dateOfBirth) : null,
      });
    }
  },[currentUser]);
  
  const onPickImage = async () => {
    // Hiển thị menu chọn nguồn ảnh
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Hủy', 'Chụp ảnh', 'Chọn từ thư viện'],
          cancelButtonIndex: 0,
        },
        async (buttonIndex) => {
          if (buttonIndex === 1) {
            await openCamera();
          } else if (buttonIndex === 2) {
            await openGallery();
          }
        }
      );
    } else {
      // Android - dùng Alert
      Alert.alert(
        'Chọn ảnh đại diện',
        'Bạn muốn lấy ảnh từ đâu?',
        [
          { text: 'Hủy', style: 'cancel' },
          { text: 'Chụp ảnh', onPress: openCamera },
          { text: 'Thư viện', onPress: openGallery },
        ]
      );
    }
  };

  const openCamera = async () => {
    // Xin quyền camera
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Thông báo', 'Cần cấp quyền truy cập camera để chụp ảnh');
      return;
    }

    let result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });

    if (!result.canceled) {
      setUser({...user, image: result.assets[0]});
    }
  };

  const openGallery = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });

    if (!result.canceled) {
      setUser({...user, image: result.assets[0]});
    }
  };

  // Cover Image Picker
  const onPickCoverImage = async () => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Hủy', 'Chụp ảnh', 'Chọn từ thư viện'],
          cancelButtonIndex: 0,
        },
        async (buttonIndex) => {
          if (buttonIndex === 1) {
            await openCameraForCover();
          } else if (buttonIndex === 2) {
            await openGalleryForCover();
          }
        }
      );
    } else {
      Alert.alert(
        'Chọn ảnh bìa',
        'Bạn muốn lấy ảnh từ đâu?',
        [
          { text: 'Hủy', style: 'cancel' },
          { text: 'Chụp ảnh', onPress: openCameraForCover },
          { text: 'Thư viện', onPress: openGalleryForCover },
        ]
      );
    }
  };

  const openCameraForCover = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Thông báo', 'Cần cấp quyền truy cập camera để chụp ảnh');
      return;
    }

    let result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.7,
    });

    if (!result.canceled) {
      setUser({...user, coverImage: result.assets[0]});
    }
  };

  const openGalleryForCover = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.7,
    });

    if (!result.canceled) {
      setUser({...user, coverImage: result.assets[0]});
    }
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
      setUser({...user, dateOfBirth: selectedDate});
    }
  };

  const onSubmit = async () => {
    // update profile
    let userData = {...user}; 
    let avatarChanged = false;
    let coverChanged = false;
    let newAvatarPath = null;
    let newCoverPath = null;
    
    setLoading(true);
    console.log('[EditProfile] Starting update with data:', userData);

    try {
      // Upload avatar nếu có chọn ảnh mới
      if(userData.image && typeof userData.image == 'object'){
        console.log('[EditProfile] Uploading avatar...');
        // Upload vào postImages để tạo post
        let imageRes = await uploadFile('postImages', userData.image?.uri, true);
        console.log('[EditProfile] Avatar upload result:', imageRes);
        if(imageRes.success) {
          newAvatarPath = imageRes.data;
          userData.image = imageRes.data;
          avatarChanged = true;
        }
        else userData.image = currentUser?.image || null;
      }

      // Upload cover image nếu có chọn ảnh mới
      if(userData.coverImage && typeof userData.coverImage == 'object'){
        console.log('[EditProfile] Uploading cover image...');
        // Upload vào postImages để tạo post
        let coverRes = await uploadFile('postImages', userData.coverImage?.uri, true);
        console.log('[EditProfile] Cover upload result:', coverRes);
        if(coverRes.success) {
          newCoverPath = coverRes.data;
          userData.coverImage = coverRes.data;
          coverChanged = true;
        }
        else userData.coverImage = currentUser?.coverImage || null;
      }

      // Format dateOfBirth to string for database
      if(userData.dateOfBirth instanceof Date){
        userData.dateOfBirth = userData.dateOfBirth.toISOString().split('T')[0];
      }

      console.log('[EditProfile] Final userData to update:', userData);

      // update user
      const res = await updateUser(currentUser?.id, userData);
      console.log('[EditProfile] Update result:', res);

      if(res.success){
        // Tạo post cho avatar mới
        if(avatarChanged && newAvatarPath){
          console.log('[EditProfile] Creating avatar update post...');
          const avatarPost = {
            userId: currentUser?.id,
            file: newAvatarPath,
            post_type: 'avatar_update'
          };
          const postRes = await createOrUpdatePost(avatarPost);
          console.log('[EditProfile] Avatar post result:', postRes);
        }

        // Tạo post cho cover mới
        if(coverChanged && newCoverPath){
          console.log('[EditProfile] Creating cover update post...');
          const coverPost = {
            userId: currentUser?.id,
            file: newCoverPath,
            post_type: 'cover_update'
          };
          const postRes = await createOrUpdatePost(coverPost);
          console.log('[EditProfile] Cover post result:', postRes);
        }

        setUserData({...currentUser,...userData});
        setLoading(false);
        Alert.alert('Thành công', 'Cập nhật hồ sơ thành công!', [
          { text: 'OK', onPress: () => router.back() }
        ]);
      } else {
        setLoading(false);
        Alert.alert('Lỗi', res.msg || 'Không thể cập nhật hồ sơ');
      }
    } catch (error) {
      console.log('[EditProfile] Error:', error);
      setLoading(false);
      Alert.alert('Lỗi', 'Đã xảy ra lỗi khi cập nhật hồ sơ');
    }
  }

  let imageSource = user.image && typeof user.image == 'object'? user.image.uri : getUserImageSrc(user.image);
  let coverSource = user.coverImage && typeof user.coverImage == 'object' 
    ? user.coverImage.uri 
    : user.coverImage ? getUserImageSrc(user.coverImage) : null;
    
  return (
    <ScreenWrapper bg="white">
      <KeyboardAvoidingView 
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <ScrollView 
          style={{flex:1}} 
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{paddingBottom: hp(10)}}
        >
          <Header title="Chỉnh sửa hồ sơ" />

          {/* Cover Image */}
          <View style={styles.coverContainer}>
            {coverSource ? (
              <Image source={coverSource} style={styles.coverImage} contentFit="cover" />
            ) : (
              <View style={styles.coverPlaceholder} />
            )}
            <Pressable style={styles.editCoverIcon} onPress={onPickCoverImage}>
              <Icon name="camera" size={20} strokeWidth={2.5} color={theme.colors.textDark}/>
              <Text style={styles.editCoverText}>Đổi ảnh bìa</Text>
            </Pressable>
          </View>

          {/* form */}
          <View style={styles.form}>
            {/* Avatar */}
            <View style={styles.avatarContainer}>
              <Image source={imageSource} style={styles.avatar}/>
              <Pressable style={styles.cameraIcon} onPress={onPickImage}>
                <Icon name="camera" size={20} strokeWidth={2.5}/>
              </Pressable>
            </View>
            <Text style={{fontSize: hp(1.5), color: theme.colors.text}}>
              Vui lòng điền thông tin hồ sơ của bạn
            </Text>
            <Input
              icon={<Icon name="user"/>}
              placeholder="Nhập họ và tên"
              value={user.name}
              onChangeText={value => setUser({...user, name: value})}
            />
            <Input
              icon={<Icon name="call"/>}
              placeholder="Nhập số điện thoại"
              value={user.phoneNumber}
              keyboardType="phone-pad"
              maxLength={10}
              onChangeText={value => setUser({...user, phoneNumber: value})}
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
                    user.gender === 'Nam' && styles.genderOptionSelected,
                  ]}
                  onPress={() => setUser({...user, gender: 'Nam'})}
                >
                  <Text
                    style={[
                      styles.genderOptionText,
                      user.gender === 'Nam' && styles.genderOptionTextSelected,
                    ]}
                  >
                    Nam
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.genderOption,
                    user.gender === 'Nữ' && styles.genderOptionSelected,
                  ]}
                  onPress={() => setUser({...user, gender: 'Nữ'})}
                >
                  <Text
                    style={[
                      styles.genderOptionText,
                      user.gender === 'Nữ' && styles.genderOptionTextSelected,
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
                  !user.dateOfBirth && styles.datePickerPlaceholder,
                ]}
              >
                {user.dateOfBirth ? formatDate(user.dateOfBirth) : 'Chọn ngày sinh'}
              </Text>
            </TouchableOpacity>

            {showDatePicker && (
              <DateTimePicker
                value={user.dateOfBirth || new Date(2000, 0, 1)}
                mode="date"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={onDateChange}
                maximumDate={new Date()}
                minimumDate={new Date(1950, 0, 1)}
              />
            )}

            <Input
              icon={<Icon name="location"/>}
              placeholder="Nhập địa chỉ"
              value={user.address}
              onChangeText={value => setUser({...user, address: value})}
            />
            <Input
              placeholder="Nhập tiểu sử (không bắt buộc)"
              value={user.bio}
              multiline={true}
              containerStyle={styles.bio}
              onChangeText={value => setUser({...user, bio: value})}
            />

            <Button title="Cập nhật" loading={loading} onPress={onSubmit}/>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenWrapper>
  )
}

export default EditProfile

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  coverContainer: {
    height: hp(18),
    marginHorizontal: wp(4),
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
    marginBottom: hp(2),
    position: 'relative',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  coverPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#E0E0E0',
  },
  editCoverIcon: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'white',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: theme.radius.lg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 5,
  },
  editCoverText: {
    fontSize: hp(1.5),
    fontWeight: theme.fonts.medium,
    color: theme.colors.textDark,
  },
  avatarContainer: {
    height: hp(14),
    width: hp(14),
    alignSelf: 'center',
    marginTop: -hp(7),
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
    paddingHorizontal: wp(4),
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

})