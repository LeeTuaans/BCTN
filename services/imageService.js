import { decode } from 'base64-arraybuffer';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from '../lib/supabase';

const supabaseUrl = Constants.expoConfig.extra.supabaseUrl;


export const getUserImageSrc = imagePath => {
  if(imagePath)
  {
    return getSupabaseFileUrl(imagePath);
  }
  else{
    return require('../assets/images/defaultUser.png');
  }
}

export const getSupabaseFileUrl = filePath => {
  if(filePath){
    return {uri: `${supabaseUrl}/storage/v1/object/public/uploads/${filePath}`}
  }
  return null; // nếu không có filePath thì trả về null để tránh lỗi
}

export const uploadFile = async (folderName, fileUri, isImage=true) => {
  try{
    let fileName = getFilePath(folderName, isImage); // tạo ra đường dẫn lưu trên supabase

    // đọc file và chuyển sang base64
    const fileBase64 = await FileSystem.readAsStringAsync(fileUri, {
      encoding: 'base64'
    });
    let imageData = decode(fileBase64); // chuyển base64 sang array buffer (dạng dữ liệu nhị phân) vì supabase chỉ nhận dữ liệu dạng này
    let {data, error} = await supabase
    .storage
    .from('uploads')
    .upload(fileName, imageData, {
      cacheControl: '3600',
      upsert: false, // không ghi đè file nếu đã tồn tại
      contentType: isImage? 'image/*': 'video/*'
    });
    if (error) {
      console.log('upload file error: ', error);
      return {success: false, msg: 'Could not upload file'};
    }

    // console.log('data: ', data);

    return {success: true, data: data.path}
  }
  catch (error) {
    console.log('upload file error: ', error);
    return {success: false, msg: 'Could not upload file'};
  }
}

export const getFilePath = (folderName, isImage) => {
  return `/${folderName}/${(new Date()).getTime()}${isImage? '.png': '.mp4'}`;
}