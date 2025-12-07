import { supabase } from '../lib/supabase'

const slugify = (value = '') => {
  return value
    .toString()
    .normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    || `category-${Date.now()}`
}

const ensureUniqueSlug = async (tableName, baseSlug, excludeId) => {
  const safeSlug = baseSlug || slugify('')
  try {
    let query = supabase
      .from(tableName)
      .select('slug')
      .ilike('slug', `${safeSlug}%`)

    if (excludeId) {
      query = query.neq('id', excludeId)
    }

    const { data, error } = await query

    if (error || !data || data.length === 0) {
      return safeSlug
    }

    const existingSlugs = new Set(data.map((row) => row.slug))
    if (!existingSlugs.has(safeSlug)) {
      return safeSlug
    }

    let counter = 2
    let nextSlug = `${safeSlug}-${counter}`
    while (existingSlugs.has(nextSlug)) {
      counter += 1
      nextSlug = `${safeSlug}-${counter}`
    }

    return nextSlug
  } catch (error) {
    console.error('ensureUniqueSlug error:', error)
    return safeSlug
  }
}

/**
 * Get all categories
 */
export async function getAllCategories() {
  try {
    const { data, error } = await supabase
      .from('categories')
      .select(`
        *,
        faculty:faculties!categories_faculty_id_fkey(id, name)
      `)
      .order('name', { ascending: true })

    if (error) throw error
    return data || []
  } catch (error) {
    console.error('Get categories error:', error)
    return []
  }
}

/**
 * Create category
 */
export async function createCategory(categoryData) {
  try {
    if (!categoryData?.faculty_id) {
      throw new Error('Vui lòng chọn khoa/ngành cho category.')
    }

    const payload = {
      ...categoryData,
      slug: await ensureUniqueSlug('categories', categoryData.slug || slugify(categoryData.name || '')),
    }

    const { data, error } = await supabase
      .from('categories')
      .insert(payload)
      .select()
      .single()

    if (error) throw error

    // Log activity
    await logActivity('create_category', 'category', data.id, { name: categoryData.name })

    return { success: true, data }
  } catch (error) {
    console.error('Create category error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Update category
 */
export async function updateCategory(categoryId, updates) {
  try {
    const payload = {
      ...updates,
    }

    if (payload.name && !payload.slug) {
      payload.slug = slugify(payload.name)
    }

    if (payload.slug) {
      payload.slug = await ensureUniqueSlug('categories', payload.slug, categoryId)
    }

    const { data, error } = await supabase
      .from('categories')
      .update(payload)
      .eq('id', categoryId)
      .select()
      .maybeSingle()

    if (error) throw error
    if (!data) {
      throw new Error('Không tìm thấy category hoặc bạn không có quyền cập nhật mục này.')
    }

    // Log activity
    await logActivity('update_category', 'category', categoryId, updates)

    return { success: true, data }
  } catch (error) {
    console.error('Update category error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Delete category
 */
export async function deleteCategory(categoryId) {
  try {
    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', categoryId)

    if (error) throw error

    // Log activity
    await logActivity('delete_category', 'category', categoryId, {})

    return { success: true }
  } catch (error) {
    console.error('Delete category error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Get all tags
 */
export async function getAllTags() {
  try {
    const { data, error } = await supabase
      .from('forum_tags')
      .select(`
        *,
        faculty:faculties!forum_tags_faculty_id_fkey(id, name)
      `)
      .order('name', { ascending: true })

    if (error) throw error
    return data || []
  } catch (error) {
    console.error('Get tags error:', error)
    return []
  }
}

/**
 * Create tag
 */
export async function createTag(tagData) {
  try {
    const payload = {
      ...tagData,
      slug: await ensureUniqueSlug('forum_tags', tagData.slug || slugify(tagData.name || ''))
    }

    if (payload.faculty_id === '' || payload.faculty_id === undefined) {
      payload.faculty_id = null
    } else if (payload.faculty_id !== null) {
      payload.faculty_id = Number(payload.faculty_id)
    }

    const { data, error } = await supabase
      .from('forum_tags')
      .insert(payload)
      .select()
      .single()

    if (error) throw error

    // Log activity
    await logActivity('create_tag', 'tag', data.id, { name: tagData.name })

    return { success: true, data }
  } catch (error) {
    console.error('Create tag error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Update tag
 */
export async function updateTag(tagId, updates) {
  try {
    const payload = {
      ...updates
    }

    if (payload.name && !payload.slug) {
      payload.slug = slugify(payload.name)
    }

    if (payload.slug) {
      payload.slug = await ensureUniqueSlug('forum_tags', payload.slug, tagId)
    }

    if (payload.faculty_id === '' || payload.faculty_id === undefined) {
      payload.faculty_id = null
    } else if (payload.faculty_id !== null) {
      payload.faculty_id = Number(payload.faculty_id)
    }

    const { data, error } = await supabase
      .from('forum_tags')
      .update(payload)
      .eq('id', tagId)
      .select()
      .single()

    if (error) throw error

    // Log activity
    await logActivity('update_tag', 'tag', tagId, updates)

    return { success: true, data }
  } catch (error) {
    console.error('Update tag error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Delete tag
 */
export async function deleteTag(tagId) {
  try {
    const { error } = await supabase
      .from('forum_tags')
      .delete()
      .eq('id', tagId)

    if (error) throw error

    // Log activity
    await logActivity('delete_tag', 'tag', tagId, {})

    return { success: true }
  } catch (error) {
    console.error('Delete tag error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Get all faculties
 */
export async function getAllFaculties() {
  try {
    const { data, error } = await supabase
      .from('faculties')
      .select('*')
      .order('name', { ascending: true })

    if (error) throw error
    return data || []
  } catch (error) {
    console.error('Get faculties error:', error)
    return []
  }
}

/**
 * Create faculty
 */
export async function createFaculty(facultyData) {
  try {
    const name = facultyData?.name?.trim()
    if (!name) {
      throw new Error('Tên khoa / ngành không được để trống.')
    }

    const payload = {
      name,
      description: facultyData.description || null,
      color: facultyData.color || '#3B82F6',
      slug: await ensureUniqueSlug('faculties', facultyData.slug || slugify(name))
    }

    const { data, error } = await supabase
      .from('faculties')
      .insert(payload)
      .select()
      .single()

    if (error) throw error

    // Log activity
    await logActivity('create_faculty', 'faculty', data.id, { name: facultyData.name })

    return { success: true, data }
  } catch (error) {
    console.error('Create faculty error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Update faculty
 */
export async function updateFaculty(facultyId, updates) {
  try {
    const payload = {
      name: updates.name?.trim(),
      description: updates.description || null,
      color: updates.color || '#3B82F6'
    }

    if (payload.name) {
      payload.slug = await ensureUniqueSlug('faculties', updates.slug || slugify(payload.name), facultyId)
    } else if (updates.slug) {
      payload.slug = await ensureUniqueSlug('faculties', updates.slug, facultyId)
    }

    Object.keys(payload).forEach((key) => {
      if (payload[key] === undefined) {
        delete payload[key]
      }
    })

    const { data, error } = await supabase
      .from('faculties')
      .update(payload)
      .eq('id', facultyId)
      .select()
      .single()

    if (error) throw error

    // Log activity
    await logActivity('update_faculty', 'faculty', facultyId, updates)

    return { success: true, data }
  } catch (error) {
    console.error('Update faculty error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Delete faculty
 */
export async function deleteFaculty(facultyId) {
  try {
    const { error } = await supabase
      .from('faculties')
      .delete()
      .eq('id', facultyId)

    if (error) throw error

    // Log activity
    await logActivity('delete_faculty', 'faculty', facultyId, {})

    return { success: true }
  } catch (error) {
    console.error('Delete faculty error:', error)
    return { success: false, error: error.message }
  }
}

// Helper: Log activity
async function logActivity(action, targetType, targetId, details) {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    
    await supabase
      .from('activity_logs')
      .insert({
        moderator_id: user.id,
        action,
        target_type: targetType,
        target_id: String(targetId),
        details
      })
  } catch (error) {
    console.error('Log activity error:', error)
  }
}