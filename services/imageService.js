import { decode } from 'base64-arraybuffer';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from '../lib/supabase';

// FIX: Get URL từ multiple sources
const getSupabaseUrl = () => {
  if (Constants.expoConfig?.extra?.supabaseUrl) {
    return Constants.expoConfig.extra.supabaseUrl;
  }
  if (Constants.manifest2?.extra?.expoClient?.extra?.supabaseUrl) {
    return Constants.manifest2.extra.expoClient.extra.supabaseUrl;
  }
  if (Constants.manifest?.extra?.supabaseUrl) {
    return Constants.manifest.extra.supabaseUrl;
  }
  return 'https://gnizagjzwsrtvaksomkt.supabase.co';
};

const supabaseUrl = getSupabaseUrl();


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
  let imageData = null; // Track for cleanup
  try{
    let fileName = getFilePath(folderName, isImage); // tạo ra đường dẫn lưu trên supabase

    // đọc file và chuyển sang base64
    const fileBase64 = await FileSystem.readAsStringAsync(fileUri, {
      encoding: 'base64'
    });
    imageData = decode(fileBase64); // chuyển base64 sang array buffer (dạng dữ liệu nhị phân) vì supabase chỉ nhận dữ liệu dạng này
    
    let {data, error} = await supabase
    .storage
    .from('uploads')
    .upload(fileName, imageData, {
      cacheControl: '3600',
      upsert: false, // không ghi đè file nếu đã tồn tại
      contentType: isImage? 'image/*': 'video/*'
    });
    
    //  Clear imageData from memory immediately after upload
    imageData = null;
    
    if (error) {
      console.log('upload file error: ', error);
      return {success: false, msg: 'Could not upload file'};
    }

    // console.log('data: ', data);

    return {success: true, data: data.path}
  }
  catch (error) {
    console.log('upload file error: ', error);
    // Cleanup on error
    imageData = null;
    return {success: false, msg: 'Could not upload file'};
  }
}

export const getFilePath = (folderName, isImage) => {
  return `/${folderName}/${(new Date()).getTime()}${isImage? '.png': '.mp4'}`;
}

/**
 * Delete a file from Supabase storage
 */
export const deleteFile = async (filePath) => {
  try {
    if (!filePath) {
      return { success: false, msg: 'No file path provided' };
    }

    // Extract path from full URL if needed (trích xuất đường dẫn)
    let cleanPath = filePath;
    
    // Handle full URL
    if (cleanPath.includes('/uploads/')) {
      cleanPath = cleanPath.split('/uploads/')[1];
    }
    
    // Remove leading slash if exists
    if (cleanPath.startsWith('/')) {
      cleanPath = cleanPath.substring(1);
    }

    console.log('deleteFile - Original:', filePath);
    console.log('deleteFile - Clean path:', cleanPath);

    const { data, error } = await supabase
      .storage
      .from('uploads')
      .remove([cleanPath]);

    console.log('deleteFile - Supabase response:', { data, error });

    if (error) {
      console.log('delete file error: ', error);
      return { success: false, msg: 'Could not delete file' };
    }

    return { success: true };
  } catch (error) {
    console.log('delete file error: ', error);
    return { success: false, msg: 'Could not delete file' };
  }
}