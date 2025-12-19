import { supabase } from '../lib/supabase';

// Clean a storage path or full URL down to the relative uploads path
const normalizePath = (filePath) => {
  if (!filePath) return null;
  let cleanPath = filePath;
  if (cleanPath.includes('/uploads/')) {
    cleanPath = cleanPath.split('/uploads/')[1];
  }
  if (cleanPath.startsWith('/')) cleanPath = cleanPath.substring(1);
  return cleanPath;
};

/**
 * Delete a file from the default "uploads" bucket.
 */
export async function deleteStorageFile(filePath) {
  try {
    const cleanPath = normalizePath(filePath);
    if (!cleanPath) return { success: false, msg: 'No file path provided' };

    const { error } = await supabase.storage.from('uploads').remove([cleanPath]);
    if (error) {
      console.error('Storage delete error:', error);
      return { success: false, msg: error.message };
    }
    return { success: true };
  } catch (err) {
    console.error('Storage delete exception:', err);
    return { success: false, msg: err.message };
  }
}

export { normalizePath };
